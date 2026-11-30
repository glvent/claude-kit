import { describe, expect, it } from "vitest";
import { boxName, id, rewrite } from "./rewrite.ts";

describe("rewrite", () => {
  it("returns the source unchanged when the marker is present", () => {
    expect(rewrite("/*m*/x", "/*m*/", /x/, () => "y")).toBe("/*m*/x");
  });
  it("returns null when the anchor does not match", () => {
    expect(rewrite("abc", "/*m*/", /zzz/, () => "y")).toBeNull();
  });
  it("prefixes the marker and replaces the match", () => {
    expect(rewrite("a foo b", "/*m*/", new RegExp(`(${id})oo`), (_m, p) => `${p}!`)).toBe("a /*m*/f! b");
  });
});

describe("boxName", () => {
  it("picks the component most often built with flexDirection", () => {
    const src = 'e(g,{flexDirection:"row"});e(g,{flexDirection:"column"});r(s,{flexDirection:"row"});xe(q,{flexDirection:1})';
    expect(boxName(src)).toBe("g");
  });
  it("returns undefined without a match", () => {
    expect(boxName("nothing")).toBeUndefined();
  });
});
