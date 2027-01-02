import { describe, expect, it } from "vitest";
import { color, parseColor, type Rgb } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import { listMarker, replyBullet, tintMarker } from "./bullets.ts";

describe("replyBullet", () => {
  const { value } = replyBullet();
  const g = value?.["row.glyph"] as (stock: unknown, ctx: unknown) => unknown;
  const c = value?.["row.color"] as (stock: unknown, ctx: unknown) => unknown;

  it("draws the reply's dot with the token glyph and color", () => {
    expect(g("⏺", { label: "claude:" })).toBe(glyph.replyBullet);
    expect(c("text", { label: "claude:" })).toBe(color.replyBullet);
  });

  it("leaves other rows alone", () => {
    expect(g("⏺", { label: "error:" })).toBe("⏺");
    expect(c("error", { label: "error:" })).toBe("error");
    expect(g("›", {})).toBe("›");
  });
});

describe("listMarker", () => {
  const rgb = parseColor(color.listMarker) as Rgb;

  it("tints an unordered marker and keeps its text", () => {
    const out = tintMarker("-", { ordered: false, depth: 0, promptMode: false }, rgb);
    expect(out).toBe(`\x1b[38;2;${rgb.join(";")}m-\x1b[39m`);
  });

  it("leaves numbered markers and sent prompts alone", () => {
    expect(tintMarker("2.", { ordered: true, depth: 0, promptMode: false }, rgb)).toBe("2.");
    expect(tintMarker("-", { ordered: false, depth: 0, promptMode: true }, rgb)).toBe("-");
  });

  it("fills the markdown.listMarker slot", () => {
    const fill = listMarker().value?.["markdown.listMarker"] as (stock: unknown, ctx: unknown) => unknown;
    expect(fill("-", { ordered: false, depth: 1, promptMode: false })).toContain("-");
  });
});
