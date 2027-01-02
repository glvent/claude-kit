import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { color, isLiteral, parseColor, resolveColor } from "./color.ts";
import { palette } from "./palette.ts";

describe("parseColor", () => {
  it("reads hex in any case", () => {
    expect(parseColor("#f0a84a")).toEqual([240, 168, 74]);
    expect(parseColor("#F0A84A")).toEqual([240, 168, 74]);
  });
  it("reads rgb() with or without spaces", () => {
    expect(parseColor("rgb(1,2,3)")).toEqual([1, 2, 3]);
    expect(parseColor("rgb( 1, 2 , 3 )")).toEqual([1, 2, 3]);
  });
  it("rejects anything else", () => {
    for (const v of ["claude", "#fff", "#12345g", "rgb(1,2)", "rgb(256,0,0)", ""]) expect(parseColor(v)).toBeUndefined();
  });
});

describe("isLiteral", () => {
  it("tells literals from theme keys", () => {
    expect(isLiteral("#181818")).toBe(true);
    expect(isLiteral("rgb(1,2,3)")).toBe(true);
    expect(isLiteral("userMessageBackground")).toBe(false);
  });
});

describe("resolveColor", () => {
  it("returns a literal as is, ignoring the theme", () => {
    expect(resolveColor("#010203", { "#010203": "#ffffff" })).toEqual([1, 2, 3]);
  });
  it("resolves a key through the theme", () => {
    expect(resolveColor("claude", { claude: "#6a9bcc" })).toEqual([106, 155, 204]);
  });
  it("is undefined for a missing key or an unparseable theme value", () => {
    expect(resolveColor("claude", {})).toBeUndefined();
    expect(resolveColor("claude", { claude: "ansi:red" })).toBeUndefined();
    expect(resolveColor("toString", {})).toBeUndefined();
  });
});

describe("color roles", () => {
  it("keeps today's literals", () => {
    expect(color.promptChevron).toBe("#f0a84a");
    expect(color.terminalBackground).toBe(process.env.TERM_PROGRAM === "zed" ? "#202020" : "#161616");
    expect(color.effortXhigh).toBe("pink_FOR_SUBAGENTS_ONLY");
  });
  it("takes every fixed color from the palette", () => {
    const source = readFileSync(new URL("./color.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/["'`]#[0-9a-f]{3,8}["'`]/i);
  });
});

describe("palette", () => {
  it("names each color once", () => {
    const values = Object.values(palette);
    expect(new Set(values).size).toBe(values.length);
  });
});
