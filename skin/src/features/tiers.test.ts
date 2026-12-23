import { describe, expect, it } from "vitest";
import { isStock, textTiers, tone, type Palette } from "./tiers.ts";

// Readable stand-ins for the three colors.
const colors: Palette = { bright: "<B>", body: "<b>", dim: "<d>" };
const END = "\x1b[39m";
const plain = { first: false, quote: false };

describe("tone", () => {
  it("draws plain text as body", () => {
    expect(tone("run it", plain, colors)).toBe(`<b>run it${END}`);
  });

  it("draws the first line bright when the run opens a reply", () => {
    expect(tone("Done.\nRun it.", { first: true, quote: false }, colors)).toBe(`<B>Done.\n<b>Run it.${END}`);
  });

  it("draws bold bright and italic dim", () => {
    expect(tone("a \x1b[1mb\x1b[22m \x1b[3mc\x1b[23m", plain, colors)).toBe(`<b>a \x1b[1m<B>b\x1b[22m \x1b[3m<d>c\x1b[23m${END}`);
  });

  it("draws an aside in parentheses dim and italic, and a call such as f(x) as body", () => {
    expect(tone("a (b) f(x)", plain, colors)).toBe(`<b>a \x1b[3m<d>(b) \x1b[23m<b>f(x)${END}`);
  });

  it("leaves a code span inside an aside upright", () => {
    const span = "\x1b[38;2;1;2;3mx.ts\x1b[39m";
    expect(tone(`a (see ${span})`, plain, colors)).toBe(`<b>a \x1b[3m<d>(see \x1b[38;2;1;2;3m\x1b[23mx.ts\x1b[39m\x1b[3m<d>)\x1b[23m${END}`);
  });

  it("ends an unclosed aside at the end of its line", () => {
    expect(tone("a (b\nc", plain, colors)).toBe(`<b>a \x1b[3m<d>(b\x1b[23m\n<b>c${END}`);
  });

  it("leaves text in its own color alone and resumes the tier after it", () => {
    const path = "\x1b[38;2;1;2;3mx.ts\x1b[39m";
    expect(tone(`see ${path} now`, plain, colors)).toBe(`<b>see ${path} <b>now${END}`);
  });

  it("passes hyperlinks through", () => {
    const link = "\x1b]8;;https://a.b\x07ab\x1b]8;;\x07";
    expect(tone(link, plain, colors)).toBe(`\x1b]8;;https://a.b\x07<b>ab\x1b]8;;\x07${END}`);
  });

  it("draws a blockquote dim but its bold bright", () => {
    expect(tone("a \x1b[1mb\x1b[22m", { first: false, quote: true }, colors)).toBe(`<d>a \x1b[1m<B>b\x1b[22m${END}`);
  });

  it("adds nothing to blank text", () => {
    expect(tone(" \n", plain, colors)).toBe(" \n");
  });
});

describe("isStock", () => {
  const base = { kind: "prose" as const, first: false, promptMode: false, ansi: false, color: undefined, dimColor: false, italic: false, monochrome: false };

  it("tones plain reply text", () => {
    expect(isStock(base)).toBe(false);
    expect(isStock({ ...base, kind: "quote", italic: true })).toBe(false);
  });

  it("leaves sent prompts and colored, dimmed, italic, ANSI or monochrome runs alone", () => {
    for (const change of [{ promptMode: true }, { ansi: true }, { color: "error" }, { dimColor: true }, { italic: true }, { monochrome: true }])
      expect(isStock({ ...base, ...change })).toBe(true);
  });
});

describe("textTiers", () => {
  const { value } = textTiers();
  const prose = value?.["markdown.prose"] as (stock: unknown, ctx: unknown) => unknown;
  const marker = value?.["markdown.listMarker"] as (stock: unknown, ctx: unknown) => unknown;

  it("fills the markdown.prose slot", () => {
    const ctx = { kind: "prose", first: true, promptMode: false, ansi: false, color: undefined, dimColor: false, italic: false, monochrome: false };
    expect(prose("Done.", ctx)).toBe("\x1b[38;2;255;255;255mDone.\x1b[39m");
    expect(prose("Done.", { ...ctx, promptMode: true })).toBe("Done.");
  });

  it("draws a numbered list's numbers as body and leaves other markers alone", () => {
    expect(marker("2.", { ordered: true, depth: 0, promptMode: false })).toBe("\x1b[38;2;189;187;180m2.\x1b[39m");
    expect(marker("-", { ordered: false, depth: 0, promptMode: false })).toBe("-");
    expect(marker("2.", { ordered: true, depth: 0, promptMode: true })).toBe("2.");
  });
});
