import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import type { Feature } from "../types.ts";
import { resolvePaths } from "../paths.ts";
import { features as legacy } from "./legacy/features.ts";
import { features as native } from "./index.ts";
import { injectRuntime, patchPlan } from "./plan.ts";

const feat = (over: Partial<Feature>): Feature => ({ name: "f", patches: [], ...over });
const mod = (body: string) => `${body}\nexport{a};\n`;

describe("injectRuntime", () => {
  it("returns the map unchanged when no applied feature has slots", () => {
    const changed = new Map([["m", mod("__claudeSkin.value('x')")]]);
    expect(injectRuntime(changed, [feat({}), feat({ host: ["H"] })])).toBe(changed);
  });

  it("adds the runtime only to changed modules that call __claudeSkin and lack it", () => {
    const calls = mod("var a=__claudeSkin.value('s');");
    const plain = mod("var a=1;");
    const out = injectRuntime(new Map([["calls", calls], ["plain", plain]]), [feat({ slots: ["s"] })]);
    const got = out.get("calls") as string;
    expect(got).toContain("/*claude-skin:runtime*/globalThis.__claudeSkin??=(");
    expect(got.indexOf("/*claude-skin:runtime*/")).toBeLessThan(got.lastIndexOf("export{a};"));
    expect(got.endsWith("export{a};\n")).toBe(true);
    expect(out.get("plain")).toBe(plain);
  });

  it("lists the slots and host names of the applied features only", () => {
    const out = injectRuntime(new Map([["m", mod("__claudeSkin.value('s')")]]), [
      feat({ slots: ["s2", "s1"], host: ["H2", "H1"] }),
      feat({ name: "g", patches: [] }),
    ]);
    const got = out.get("m") as string;
    expect(got).toContain('["s1","s2"]');
    expect(got).toContain('["H1","H2"]');
    expect(got).not.toContain("other");
  });

  it("adds nothing on a second run over its own output", () => {
    const applied = [feat({ slots: ["s"] })];
    const first = injectRuntime(new Map([["m", mod("__claudeSkin.value('s')")]]), applied);
    const second = injectRuntime(first, applied);
    expect(second.get("m")).toBe(first.get("m"));
  });
});

describe("patchPlan", () => {
  const paths = resolvePaths({ CLAUDE_SKIN_TWEAKCC_DIR: "/nonexistent/tweakcc", CLAUDE_SKIN_BINARY: "/nonexistent/claude", CLAUDE_SKIN_HOME: "/nonexistent/home" });
  const plan = patchPlan(paths);

  it("lists native then legacy patch modules", () => {
    expect(plan.patchModules).toEqual([
      new URL("./index.ts", new URL("./plan.ts", import.meta.url)).href,
      pathToFileURL(paths.legacyIndex).href,
    ]);
  });

  it("puts native features first", () => {
    expect(plan.features.slice(0, native.length)).toEqual(native);
  });

  it("renames the legacy header as a fallback of the native one", () => {
    const old = legacy.find((f) => f.name === "header") as Feature;
    const fb = plan.features.find((f) => f.name === "header (legacy)");
    expect(native.some((f) => f.name === "header")).toBe(true);
    expect(fb).toEqual({ ...old, name: "header (legacy)", unless: "header" });
    expect(fb?.patches).toEqual(old.patches);
  });

  it("leaves other legacy features unchanged", () => {
    const nativeNames = new Set(native.map((f) => f.name));
    for (const f of legacy.filter((l) => !nativeNames.has(l.name))) expect(plan.features).toContainEqual(f);
  });

  it("has no two features with one name", () => {
    const names = plan.features.map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("finishes with injectRuntime", () => {
    expect(plan.finish).toBe(injectRuntime);
  });
});
