import { describe, expect, it } from "vitest";
import { pathToFileURL } from "node:url";
import { applyPatches } from "./worker.ts";

const patchModule = pathToFileURL(new URL("./fixtures/patches.mjs", import.meta.url).pathname).href;
// addA addB addC missing boom useImports
const all = [true, true, true, true, true, true];

const run = (sources: string[], enabled = all, mine = sources.map((_, i) => i)) =>
  applyPatches({ names: sources.map((_, i) => `m${i}.js`), sources, mine, patchModules: [patchModule], enabled });

describe("applyPatches", () => {
  it("records found and touched, and returns changed sources", async () => {
    const out = await run(["A_TODO", "nothing"]);
    expect(out.changed).toEqual([[0, "A_DONE"]]);
    expect(out.outcomes[0]).toEqual({ found: true, already: false, touched: [0] });
    expect(out.outcomes[1]).toEqual({ found: false, already: false, touched: [] });
  });

  it("sets already when the patch returns the identical string", async () => {
    const out = await run(["A_DONE"]);
    expect(out.changed).toEqual([]);
    expect(out.outcomes[0]).toEqual({ found: true, already: true, touched: [] });
  });

  it("skips disabled patches", async () => {
    const out = await run(["A_TODO B_TODO"], [false, true, false, false, false, false]);
    expect(out.changed).toEqual([[0, "A_TODO B_DONE"]]);
    expect(out.outcomes[0]).toEqual({ found: false, already: false, touched: [] });
  });

  it("records the first throw and leaves that module unchanged, without aborting", async () => {
    const out = await run(["BOOM A_TODO", "A_TODO"]);
    expect(out.outcomes[4]?.error).toContain("kaboom");
    expect(out.outcomes[4]?.found).toBe(false);
    expect(out.changed).toEqual([
      [0, "BOOM A_DONE"],
      [1, "A_DONE"],
    ]);
  });

  it("only patches the modules in mine", async () => {
    const out = await run(["A_TODO", "A_TODO"], all, [1]);
    expect(out.changed).toEqual([[1, "A_DONE"]]);
  });

  it("builds ctx.imported over this worker's sources", async () => {
    const dep = "function f(){}export{f};";
    const importer = 'IMPORTER import{f as L}from"/$bunfs/root/chunk-x.js"';
    const out = await applyPatches({
      names: ["/$bunfs/root/entry.js", "/$bunfs/root/chunk-x.js"],
      sources: [importer, dep],
      mine: [0],
      patchModules: [patchModule],
      enabled: all,
    });
    expect(out.changed[0]?.[1]).toContain("/*L*/");
  });
});
