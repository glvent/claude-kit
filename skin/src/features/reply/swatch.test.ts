import { describe, expect, it } from "vitest";
import { colorOf, colorSwatch, swatch, swatches } from "./swatch.ts";

const ESC = "\x1b";
const dark: [number, number, number] = [24, 24, 24];
const light: [number, number, number] = [255, 255, 255];
const s = swatches(dark, light);
const chip = (bg: string, ink: string, label: string) => `${ESC}[48;2;${bg}m${ESC}[38;2;${ink}m ${label} ${ESC}[39;49m`;
const onWhite = (label: string) => chip("255;255;255", "24;24;24", label);

describe("colorOf", () => {
  it("reads every hex form, dropping alpha", () => {
    expect(colorOf("#fff")).toEqual([255, 255, 255]);
    expect(colorOf("#f008")).toEqual([255, 0, 0]);
    expect(colorOf("#7aA2f7")).toEqual([122, 162, 247]);
    expect(colorOf("#7aa2f780")).toEqual([122, 162, 247]);
  });

  it("reads rgb and rgba with commas, spaces and percentages", () => {
    expect(colorOf("rgb(255, 0, 10)")).toEqual([255, 0, 10]);
    expect(colorOf("rgba(1,2,3,0.5)")).toEqual([1, 2, 3]);
    expect(colorOf("rgb(255 0 0 / 50%)")).toEqual([255, 0, 0]);
    expect(colorOf("rgb(100%, 0%, 50%)")).toEqual([255, 0, 128]);
    expect(colorOf("rgb(300, 0, 0)")).toBeUndefined();
  });
});

describe("swatch", () => {
  it("draws the label on its color in whichever text reads better", () => {
    expect(swatch([255, 255, 255], "#fff", dark, light)).toBe(onWhite("#fff"));
    expect(swatch([0, 0, 0], "#000", dark, light)).toBe(chip("0;0;0", "255;255;255", "#000"));
    expect(swatch([122, 162, 247], "x", dark, light)).toBe(chip("122;162;247", "24;24;24", "x"));
  });
});

describe("swatches", () => {
  it("draws each color in plain text on its own color", () => {
    expect(s.text("border is #ffffff now")).toBe(`border is ${onWhite("#ffffff")} now`);
    expect(s.text("use rgb(255, 255, 255).")).toBe(`use ${onWhite("rgb(255, 255, 255)")}.`);
    expect(s.text("short #fff, too")).toBe(`short ${onWhite("#fff")}, too`);
  });

  it("leaves issue numbers, anchors and longer words alone", () => {
    for (const t of ["see #123 and #1234", "a#fff", "/page#fff", "#fffff", "#abcdefg", "#fff-bar", "&#fff;"]) expect(s.text(t)).toBe(t);
  });

  it("draws a code span that is one color on that color, and others not at all", () => {
    expect(s.code("#ffffff")).toBe(onWhite("#ffffff"));
    expect(s.code(" #9cf ")).toBe(chip("153;204;255", "24;24;24", "#9cf"));
    expect(s.code("rgba(255,255,255,1)")).toBe(onWhite("rgba(255,255,255,1)"));
    expect(s.code("color: #ffffff")).toBeNull();
    expect(s.code("a.ts")).toBeNull();
  });
});

describe("colorSwatch", () => {
  const f = colorSwatch();
  it("replaces a drawn code span that is one color, and passes other spans through", () => {
    expect(f.value?.["markdown.codespan"]?.("<#ffffff>", { text: "#ffffff", inLink: false })).toBe(onWhite("#ffffff"));
    expect(f.value?.["markdown.codespan"]?.("stock", { text: "foo", inLink: false })).toBe("stock");
  });

  it("draws plain-text colors on their color", () => {
    expect(f.value?.["markdown.text"]?.("#ffffff", undefined)).toBe(onWhite("#ffffff"));
  });
});
