// Bullets: a smaller, dimmer dot before a reply, and a dim "-" before each
// unordered list item in it. Numbered markers and sent prompts keep the stock look.
import { color, parseColor, type Rgb } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import type { BundleFeature } from "../feature.ts";

type Row = { label?: string };
type Marker = { ordered: boolean; depth: number; promptMode: boolean };

const ESC = "\x1b";
const fg = (rgb: Rgb): string => `${ESC}[38;2;${rgb.join(";")}m`;
const FG_END = `${ESC}[39m`;

const isReply = (ctx: unknown): boolean => (ctx as Row).label === "claude:";

export const replyBullet = (): BundleFeature => ({
  name: "replyBullet",
  host: [],
  value: {
    "row.glyph": (stock, ctx) => (isReply(ctx) ? glyph.replyBullet : stock),
    "row.color": (stock, ctx) => (isReply(ctx) ? color.replyBullet : stock),
  },
});

/** Wraps a "-" marker in the token's color; the marker's width is unchanged. */
export const tintMarker = (marker: string, ctx: Marker, rgb: Rgb): string =>
  ctx.ordered || ctx.promptMode ? marker : `${fg(rgb)}${marker}${FG_END}`;

export const listMarker = (): BundleFeature => {
  const rgb = parseColor(color.listMarker) as Rgb;
  return {
    name: "listMarker",
    host: [],
    value: { "markdown.listMarker": (stock, ctx) => tintMarker(stock as string, ctx as Marker, rgb) },
  };
};
