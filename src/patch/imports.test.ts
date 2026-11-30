import { describe, expect, it } from "vitest";
import { importResolver, moduleBase } from "./imports.ts";

const helper = 'function Zq(a){return a}function other(){}export{Zq as helperName,other as o};';
const importer = 'import{helperName as H,o}from"/$bunfs/root/chunk-aa.js";H(1)';

describe("importResolver", () => {
  it("returns the local name of a helper whose definition passes the test", () => {
    const imported = importResolver((chunk) => (chunk === "chunk-aa.js" ? helper : undefined));
    const hits = imported(importer, (text, name) => new RegExp(`^.?function ${name}\\(a\\)\\{return a\\}`).test(text));
    expect(hits).toEqual(["H"]);
  });

  it("skips helpers that fail the test and chunks it cannot find", () => {
    const imported = importResolver((chunk) => (chunk === "chunk-aa.js" ? helper : undefined));
    expect(imported(importer, () => false)).toEqual([]);
    expect(importResolver(() => undefined)(importer, () => true)).toEqual([]);
  });

  it("escapes $ in the name it hands to the test", () => {
    const dep = "function $a(){}export{$a as x};";
    const seen: string[] = [];
    importResolver(() => dep)('import{x}from"/$bunfs/root/c.js"', (_t, name) => (seen.push(name), true));
    expect(seen).toEqual(["\\$a"]);
  });
});

describe("moduleBase", () => {
  it("keeps the last path segment", () => {
    expect(moduleBase("/$bunfs/root/chunk-ab.js")).toBe("chunk-ab.js");
    expect(moduleBase("plain.js")).toBe("plain.js");
  });
});
