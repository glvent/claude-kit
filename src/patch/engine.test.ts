import { describe, expect, it } from "vitest";
import { pathToFileURL } from "node:url";
import type { Feature, Finish, ModuleSet, SyntaxGate } from "../types.ts";
import { StrictError, patchNames, resolveFeatures, rewriteAll, runPass, splitGroups } from "./engine.ts";

const patchModule = pathToFileURL(new URL("./fixtures/patches.mjs", import.meta.url).pathname).href;
const set = (...sources: string[]): ModuleSet => ({ names: sources.map((_, i) => `m${i}.js`), sources });

describe("splitGroups", () => {
  it("puts the largest module first and each next one in the smallest group", () => {
    // sizes: 0:1 1:5 2:3 3:3 4:2
    const sources = ["a", "bbbbb", "ccc", "ddd", "ee"];
    expect(splitGroups(sources, 2)).toEqual([
      [1, 4],
      [2, 3, 0],
    ]);
  });
  it("breaks ties toward the first group and keeps empty groups", () => {
    expect(splitGroups(["a", "b"], 3)).toEqual([[0], [1], []]);
  });
});

describe("patchNames", () => {
  it("lists patch function names in apply order", async () => {
    expect(await patchNames([patchModule])).toEqual(["addA", "addB", "addC", "missing", "boom", "useImports"]);
  });
});

describe("runPass", () => {
  const enabled = [true, true, true, false, false, false];
  it("merges outcomes across worker threads", async () => {
    const s = set("A_TODO", "A_DONE", "B_TODO", "C_TODO");
    const out = await runPass(s, [patchModule], enabled, { workers: 3 });
    expect([...out.changed].sort()).toEqual([
      [0, "A_DONE"],
      [2, "B_DONE"],
      [3, "C_DONE"],
    ]);
    expect(out.outcomes[0]).toEqual({ found: true, already: true, touched: [0] });
  });
  it("matches the inline run", async () => {
    const s = set("A_TODO", "B_TODO");
    const a = await runPass(s, [patchModule], enabled, { workers: 1 });
    const b = await runPass(s, [patchModule], enabled, { workers: 2 });
    expect(b).toEqual(a);
  });
});

describe("resolveFeatures", () => {
  const names = ["p1", "p2", "p3", "p4"];
  it("keeps order, drops unknown patches and empty features, appends unlisted patches", () => {
    const { features, unknown } = resolveFeatures(names, [
      { name: "x", patches: ["p3", "ghost", "p1"] },
      { name: "empty", patches: ["nope"] },
      { name: "y", patches: ["p2"], requires: ["x"] },
    ]);
    expect(unknown).toEqual(["ghost", "nope"]);
    expect(features).toEqual([
      { name: "x", patches: ["p3", "p1"] },
      { name: "y", patches: ["p2"], requires: ["x"] },
      { name: "p4", patches: ["p4"] },
    ]);
  });
});

describe("rewriteAll", () => {
  const url = (n: string) => pathToFileURL(new URL(`./fixtures/${n}.mjs`, import.meta.url).pathname).href;
  const f = (name: string, patches: string[], requires?: string[]): Feature => ({ name, patches, ...(requires && { requires }) });
  const run = (
    s: ModuleSet,
    module: "basic" | "missing" | "boom",
    features: Feature[],
    extra: { strict?: boolean; gate?: SyntaxGate; finish?: Finish } = {},
  ) => rewriteAll(s, { patchModules: [url(module)], features, workers: 1, ...extra });
  const byName = (r: { features: { name: string }[] }) => Object.fromEntries(r.features.map((x) => [x.name, x])) as Record<string, any>;

  it("applies everything when every anchor is found", async () => {
    const r = await run(set("A_TODO B_TODO", "C_TODO"), "basic", [f("ab", ["addA", "addB"]), f("c", ["addC"])]);
    expect(r.features.map((x) => x.status)).toEqual(["applied", "applied"]);
    expect([...r.changed]).toEqual([
      ["m0.js", "A_DONE B_DONE"],
      ["m1.js", "C_DONE"],
    ]);
    expect(r.passes).toBe(1);
    expect(r.contaminated).toEqual([]);
  });

  it("skips only the feature whose anchor is missing, leaving no trace of its other patch", async () => {
    const r = await run(set("A_TODO", "C_TODO"), "basic", [f("ab", ["addA", "addB"]), f("c", ["addC"])]);
    expect(byName(r).ab).toMatchObject({ status: "skipped", reason: "addB: target not found in any module" });
    expect(byName(r).c.status).toBe("applied");
    expect(r.changed.has("m0.js")).toBe(false);
    expect(r.changed.get("m1.js")).toBe("C_DONE");
    expect(r.passes).toBe(2);
  });

  it("skips a feature whose patch throws, reporting the first line", async () => {
    const r = await run(set("BOOM A_TODO", "C_TODO"), "boom", [f("a", ["addA"]), f("b", ["boom"]), f("c", ["addC"])]);
    expect(r.features.map((x) => x.status)).toEqual(["applied", "skipped", "applied"]);
    expect(r.features[1]?.reason).toBe("boom: Error: kaboom");
    expect(r.changed.get("m0.js")).toBe("BOOM A_DONE");
  });

  it("cascades a skip to features that require it, transitively", async () => {
    const r = await run(set("A_TODO B_TODO"), "missing", [
      f("one", ["missing"]),
      f("two", ["addA"], ["one"]),
      f("three", ["addB"], ["two"]),
    ]);
    expect(byName(r).two).toMatchObject({ status: "skipped", reason: "requires one" });
    expect(byName(r).three).toMatchObject({ status: "skipped", reason: "requires two" });
    expect(r.changed.size).toBe(0);
  });

  it("throws StrictError with the feature results", async () => {
    const err = await run(set("A_TODO B_TODO"), "missing", [f("a", ["addA", "addB"]), f("m", ["missing"])], { strict: true }).catch((e) => e);
    expect(err).toBeInstanceOf(StrictError);
    expect(err.features.map((x: { name: string; status: string }) => [x.name, x.status])).toEqual([
      ["a", "applied"],
      ["m", "skipped"],
    ]);
  });

  it("skips the features that touched a module the gate rejects", async () => {
    const seen: string[][] = [];
    const gate: SyntaxGate = async (mods) => {
      seen.push([...mods.keys()]);
      return mods.get("m1.js")?.includes("B_DONE") ? new Map([["m1.js", "bad token"]]) : new Map();
    };
    const r = await run(set("A_TODO", "B_TODO C_TODO"), "basic", [f("a", ["addA"]), f("bc", ["addB", "addC"])], { gate });
    expect(byName(r).bc).toMatchObject({ status: "skipped", reason: "syntax error in m1.js: bad token" });
    expect(byName(r).a.status).toBe("applied");
    expect([...r.changed.keys()]).toEqual(["m0.js"]);
    expect(r.passes).toBe(2);
    expect(seen[0]).toEqual(["m0.js", "m1.js"]);
  });

  it("blames one feature when several touched the module the gate rejects", async () => {
    const gate: SyntaxGate = async (mods) =>
      new Map([...mods].filter(([, src]) => src.includes("B_DONE")).map(([name]) => [name, "bad token"]));
    const r = await run(set("A_TODO B_TODO C_TODO"), "basic", [f("a", ["addA"]), f("b", ["addB"]), f("c", ["addC"])], { gate });
    expect(r.features.map((x) => x.status)).toEqual(["applied", "skipped", "applied"]);
    expect(r.changed.get("m0.js")).toBe("A_DONE B_TODO C_DONE");
    expect(r.passes).toBe(2);
  });

  it("skips every feature that touched the module when no single one is to blame", async () => {
    const gate: SyntaxGate = async (mods) =>
      new Map([...mods].filter(([, src]) => /[AB]_DONE/.test(src)).map(([name]) => [name, "bad token"]));
    const r = await run(set("A_TODO B_TODO", "C_TODO"), "basic", [f("a", ["addA"]), f("b", ["addB"]), f("c", ["addC"])], { gate });
    expect(r.features.map((x) => x.status)).toEqual(["skipped", "skipped", "applied"]);
    expect([...r.changed.keys()]).toEqual(["m1.js"]);
  });

  it("skips a unique feature whose patch changes more than one module", async () => {
    const r = await run(set("A_TODO", "A_TODO", "C_TODO"), "basic", [{ ...f("a", ["addA"]), unique: true }, f("c", ["addC"])]);
    expect(byName(r).a).toMatchObject({ status: "skipped", reason: "addA: target found in 2 modules, expected one" });
    expect([...r.changed.keys()]).toEqual(["m2.js"]);
  });

  it("runs a fallback only when the feature it stands in for is skipped", async () => {
    const fallback: Feature = { ...f("new (legacy)", ["addA"]), unless: "new" };
    const works = await run(set("A_TODO B_TODO"), "missing", [f("new", ["addB"]), fallback, f("m", ["missing"])]);
    expect(works.features.map((x) => [x.name, x.status])).toEqual([
      ["new", "applied"],
      ["m", "skipped"],
    ]);
    expect(works.changed.get("m0.js")).toBe("A_TODO B_DONE");

    const broken = await run(set("A_TODO B_TODO"), "missing", [f("new", ["missing"]), fallback, f("b", ["addB"])]);
    expect(broken.features.map((x) => [x.name, x.status])).toEqual([
      ["new", "skipped"],
      ["new (legacy)", "applied"],
      ["b", "applied"],
    ]);
    expect(broken.changed.get("m0.js")).toBe("A_DONE B_DONE");
  });

  it("hands the rewritten modules and the applied features to finish, and gates its result", async () => {
    const seen: string[][] = [];
    const finish: Finish = (changed, applied) => {
      seen.push(applied.map((x) => x.name));
      return new Map([...changed].map(([name, src]) => [name, `${src};${applied.map((x) => x.name).join("+")}`]));
    };
    const gated: string[] = [];
    const gate: SyntaxGate = async (mods) => {
      gated.push(...mods.values());
      return new Map();
    };
    const r = await run(set("A_TODO", "C_TODO"), "basic", [f("ab", ["addA", "addB"]), f("c", ["addC"])], { finish, gate });
    // The first pass has a failed feature, so finish waits for the pass that stands.
    expect(seen).toEqual([["c"]]);
    expect([...r.changed]).toEqual([["m1.js", "C_DONE;c"]]);
    expect(gated).toEqual(["C_DONE;c"]);
  });

  it("blames the feature whose part of finish breaks a module", async () => {
    const finish: Finish = (changed, applied) =>
      new Map([...changed].map(([name, src]) => [name, applied.some((x) => x.name === "b") ? `${src} BAD` : src]));
    const gate: SyntaxGate = async (mods) =>
      new Map([...mods].filter(([, src]) => src.includes("BAD")).map(([name]) => [name, "bad token"]));
    const r = await run(set("A_TODO B_TODO"), "basic", [f("a", ["addA"]), f("b", ["addB"])], { finish, gate });
    expect(r.features.map((x) => [x.name, x.status])).toEqual([
      ["a", "applied"],
      ["b", "skipped"],
      ["addC", "skipped"],
    ]);
    expect(r.changed.get("m0.js")).toBe("A_DONE B_TODO");
  });

  it("refuses two patches of the same name", async () => {
    const twice = [url("basic"), url("missing")];
    await expect(rewriteAll(set("A_TODO"), { patchModules: twice, features: [], workers: 1 })).rejects.toThrow("two patches are named addA");
  });

  it("lists patches that found their change already present as contaminated", async () => {
    const r = await run(set("A_DONE B_TODO C_TODO"), "basic", [f("ab", ["addA", "addB"]), f("c", ["addC"])]);
    expect(r.contaminated).toEqual(["addA"]);
    expect(r.changed.get("m0.js")).toBe("A_DONE B_DONE C_DONE");
  });
});
