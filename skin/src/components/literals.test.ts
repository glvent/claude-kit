import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { scan, violations } from "../lint/literals.ts";

const repo = fileURLToPath(new URL("../..", import.meta.url));

describe("literals", () => {
  it("keeps components, features and the plugin free of color and glyph literals", () => {
    expect(scan(repo)).toEqual([]);
  });

  it("catches each kind of violation in a sample", () => {
    expect(violations('<Text color="red">x</Text>')).toContain("string literal as color");
    expect(violations('<Text color={"red"}>x</Text>')).toContain("string literal as color");
    expect(violations("const s = { backgroundColor: 'blue' };")).toContain("string literal as color");
    expect(violations('const c = "#ff8800";')).toContain("hex color");
    expect(violations("const c = `rgb(1,2,3)`;")).toContain("rgb( color");
    expect(violations("const g = \"\u203a\";")).toContain("non-ASCII character");
    expect(violations("<Text color={color.title}>x</Text>")).toEqual([]);
  });
});
