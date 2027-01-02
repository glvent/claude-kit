// Text tiers: three neutral levels for the text of a reply, brightest first.
// Bright: the line that opens a finished reply, bold text and headings. Body: the rest
// of the prose and the list items. Dim: italic text, blockquotes, and asides in
// parentheses, drawn italic too (but not a code span or path inside one). A numbered list's numbers draw as body text.
// Text that already has its own color (code spans, paths, links) keeps it, and
// so do sent prompts and text drawn in a color, dimmed or in monochrome as a whole.
import { color, parseColor, type Rgb } from "../../tokens/color.ts";
import type { BundleFeature } from "../feature.ts";

export type Tier = "bright" | "body" | "dim";
export type Palette = Record<Tier, string>;

type Marker = { ordered: boolean; depth: number; promptMode: boolean };

type Prose = {
  kind: "prose" | "list" | "quote";
  first: boolean;
  promptMode: boolean;
  ansi: boolean;
  color: unknown;
  dimColor: boolean;
  italic: boolean;
  monochrome: boolean;
};

const ESC = "\x1b";
const FG_END = `${ESC}[39m`;
const ITALIC = `${ESC}[3m`;
const ITALIC_END = `${ESC}[23m`;
const fg = (rgb: Rgb): string => `${ESC}[38;2;${rgb.join(";")}m`;

export const palette = (): Palette => ({
  bright: fg(parseColor(color.textBright) as Rgb),
  body: fg(parseColor(color.textBody) as Rgb),
  dim: fg(parseColor(color.textDim) as Rgb),
});

// An SGR sequence, any other CSI sequence, or an OSC sequence such as a hyperlink.
const ESCAPE = /\x1b\[([0-9;]*)m|\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/y;

/** Whether the run is left as stock draws it. */
export const isStock = (ctx: Prose): boolean =>
  ctx.promptMode || ctx.ansi || ctx.color !== undefined || ctx.dimColor || ctx.monochrome || (ctx.italic && ctx.kind !== "quote");

/**
 * Colors each character of an ANSI string that is in the terminal's default
 * color with its tier's color. Escape sequences pass through unchanged. `first`
 * makes the first line bright; `quote` makes all of it dim but its bold text.
 */
export function tone(text: string, opts: { first: boolean; quote: boolean }, colors: Palette): string {
  let out = "";
  let bold = false;
  let italic = false;
  let custom = false; // a foreground color of the text's own is on
  let emitted: Tier | null = null;
  let aside = 0; // depth of parentheses on this line
  let firstLine = opts.first;
  let prev = "\n";
  // Whether this function added italic, for an aside.
  let addedItalic = false;

  const sgr = (params: string): void => {
    const codes = params === "" ? [0] : params.split(";").map(Number);
    for (let i = 0; i < codes.length; i++) {
      const c = codes[i] as number;
      if (c === 0) [bold, italic, custom, emitted, addedItalic] = [false, false, false, null, false];
      else if (c === 1) bold = true;
      else if (c === 22) bold = false;
      else if (c === 3) italic = true;
      else if (c === 23) [italic, addedItalic] = [false, false];
      else if (c === 39) [custom, emitted] = [false, null];
      else if ((c >= 30 && c <= 37) || (c >= 90 && c <= 97)) custom = true;
      else if (c === 38) {
        custom = true;
        i += codes[i + 1] === 2 ? 4 : 2;
      } else if (c === 48) i += codes[i + 1] === 2 ? 4 : 2;
    }
  };

  const tier = (): Tier => {
    if (bold) return "bright";
    if (italic || aside > 0 || opts.quote) return "dim";
    return firstLine ? "bright" : "body";
  };

  for (let at = 0; at < text.length; ) {
    if (text[at] === ESC) {
      ESCAPE.lastIndex = at;
      const m = ESCAPE.exec(text);
      if (m) {
        if (m[1] !== undefined) sgr(m[1]);
        out += m[0];
        at += m[0].length;
        continue;
      }
    }
    const ch = text[at] as string;
    at += 1;
    if (ch === "\n") {
      if (addedItalic) [out, addedItalic] = [out + ITALIC_END, false];
      firstLine = false;
      aside = 0;
      out += ch;
      prev = ch;
      continue;
    }
    if (!custom && ch === "(" && /\s/.test(prev)) aside += 1;
    if (/\S/.test(ch)) {
      const wantItalic = aside > 0 && !italic && !custom;
      if (wantItalic !== addedItalic) [out, addedItalic] = [out + (wantItalic ? ITALIC : ITALIC_END), wantItalic];
    }
    if (!custom && /\S/.test(ch)) {
      const want = tier();
      if (want !== emitted) {
        out += colors[want];
        emitted = want;
      }
    }
    out += ch;
    if (!custom && ch === ")" && aside > 0) aside -= 1;
    prev = ch;
  }
  if (addedItalic) out += ITALIC_END;
  return emitted === null ? out : out + FG_END;
}

export const textTiers = (): BundleFeature => {
  const colors = palette();
  return {
    name: "textTiers",
    host: [],
    value: {
      "markdown.prose": (stock, ctx) => {
        const c = ctx as Prose;
        if (typeof stock !== "string" || isStock(c)) return stock;
        return tone(stock, { first: c.first, quote: c.kind === "quote" }, colors);
      },
      "markdown.listMarker": (stock, ctx) => {
        const m = ctx as Marker;
        return m.ordered && !m.promptMode && typeof stock === "string" ? `${colors.body}${stock}${FG_END}` : stock;
      },
    },
  };
};
