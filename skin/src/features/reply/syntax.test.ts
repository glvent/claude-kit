import { describe, expect, it } from "vitest";
import { color, parseColor } from "../../tokens/color.ts";
import { codeKinds, codeTheme, kindOf, paint } from "./syntax.ts";

const open = (hex: string) => `\x1b[38;2;${parseColor(hex)?.join(";")}m`;
const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("paint", () => {
  it("colors text and opens its color again after a nested style ends", () => {
    const outer = paint(color.codeString);
    const inner = paint(color.codePlain);
    const out = outer(`a${inner("b")}c`);
    expect(out).toBe(`${open(color.codeString)}a${open(color.codePlain)}b\x1b[39m${open(color.codeString)}c\x1b[39m`);
  });

  it("draws a comment italic", () => {
    expect(paint(color.codeComment, { italic: true })("x")).toBe(`\x1b[3m${open(color.codeComment)}x\x1b[39m\x1b[23m`);
  });

  it("leaves empty text empty", () => {
    expect(paint(color.codeKeyword)("")).toBe("");
  });
});

describe("codeTheme", () => {
  const theme = codeTheme().value?.["code.theme"];
  const stock = new Map();

  it("gives a fenced block on a dark theme its own scope map", () => {
    const map = theme?.(stock, { language: "typescript", fence: true, light: false }) as Map<string, (s: string) => string>;
    expect(map).not.toBe(stock);
    expect(map.get("keyword")?.("let")).toBe(`${open(color.codeKeyword)}let\x1b[39m`);
    expect(map.get("title.function")?.("f")).toContain(open(color.codeFunction));
    expect(theme?.(stock, { language: "bash", fence: true, light: false })).toBe(map);
  });

  it("leaves tool output and light themes to stock", () => {
    expect(theme?.(stock, { language: "typescript", fence: false, light: false })).toBe(stock);
    expect(theme?.(stock, { language: "typescript", fence: true, light: true })).toBe(stock);
  });
});

describe("kindOf", () => {
  it.each([
    ["pnpm exec vitest run", "command"],
    ["$ git status", "command"],
    ["--cols", "flag"],
    ["-x", "flag"],
    ["--out=dist", "flag"],
    ["hangingIndent()", "function"],
    ["foo.bar(1, 2)", "function"],
    ["HANG", "constant"],
    ["MAX_FOLDED_LINES", "constant"],
    ["42", "constant"],
    ["CodePanel", "type"],
    ["BundleFeature", "type"],
  ])("%s is a %s", (text, kind) => {
    expect(kindOf(text)).toBe(kind);
  });

  it.each(["src/tokens/color.ts", "value", "a", "x = 1", "count => count + 1", " padded", "", "I"])("%j has no kind", (text) => {
    expect(kindOf(text)).toBeUndefined();
  });
});

describe("codeKinds", () => {
  const span = codeKinds().value?.["markdown.codespan"];
  const stockOf = (text: string) => `\x1b[38;2;177;185;249m${text}\x1b[39m`;

  it("colors a stock span by kind", () => {
    expect(span?.(stockOf("--cols"), { text: "--cols", inLink: false })).toBe(`${open(color.inlineFlag)}--cols\x1b[39m`);
    const cmd = span?.(stockOf("git log -n 3"), { text: "git log -n 3", inLink: false }) as string;
    expect(strip(cmd)).toBe("git log -n 3");
    expect(cmd).toContain(`${open(color.inlineFlag)}-n`);
    expect(cmd).toContain(`${open(color.inlineCommand)}git`);
  });

  it("keeps stock for a span with no kind", () => {
    const stock = stockOf("value");
    expect(span?.(stock, { text: "value", inLink: false })).toBe(stock);
  });

  it("keeps a span another feature drew, and spans in links", () => {
    const icon = stockOf("\u{f15b} HANG");
    expect(span?.(icon, { text: "HANG", inLink: false })).toBe(icon);
    const swatch = `\x1b[48;2;255;0;0mHANG\x1b[49m`;
    expect(span?.(swatch, { text: "HANG", inLink: false })).toBe(swatch);
    const link = `\x1b]8;;file:///x\x07HANG\x1b]8;;\x07`;
    expect(span?.(link, { text: "HANG", inLink: false })).toBe(link);
    expect(span?.(stockOf("HANG"), { text: "HANG", inLink: true })).toBe(stockOf("HANG"));
  });
});
