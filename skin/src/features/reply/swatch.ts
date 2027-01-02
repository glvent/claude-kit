// Color swatches: a hex or rgb color in Claude's replies is drawn on a
// background of that color, padded by a space on each side, in dark or light
// text, whichever reads better on it. The user's own prompts stay as typed.
//
// Inline code: the whole span must be one color, in any form: hex with 3, 4,
// 6 or 8 digits, or the rgb and rgba functions, with commas or spaces. Plain
// text: a three or four digit hex needs a letter, so an issue number gets no
// swatch. Alpha is ignored.
//
// Both slots are value slots that the flow feature also fills; this feature
// runs after it and replaces what flow drew for a color.
import { color, parseColor, type Rgb } from "../../tokens/color.ts";
import type { BundleFeature } from "../feature.ts";

const ESC = "\x1b";
const fg = (rgb: Rgb): string => `${ESC}[38;2;${rgb.join(";")}m`;
const bg = (rgb: Rgb): string => `${ESC}[48;2;${rgb.join(";")}m`;
const END = `${ESC}[39;49m`;

const HEX = "#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})";
const CHANNEL = "(?:\\d{1,3}(?:\\.\\d+)?%?)";
const RGB = `rgba?[(]\\s*${CHANNEL}(?:\\s*,\\s*|\\s+)${CHANNEL}(?:\\s*,\\s*|\\s+)${CHANNEL}(?:\\s*(?:,|/)\\s*${CHANNEL})?\\s*\\)`;
const WHOLE = new RegExp(`^(?:${HEX}|${RGB})$`, "i");
const INLINE = new RegExp(`(?<![\\w&#/])(?:${HEX}(?![\\w-])|${RGB})`, "gi");

/** The color a hex or rgb string names, alpha dropped, or undefined. */
export const colorOf = (s: string): Rgb | undefined => {
  if (s.startsWith("#")) {
    let h = s.slice(1);
    if (h.length <= 4) h = [...h.slice(0, 3)].map((c) => c + c).join("");
    return parseColor(`#${h.slice(0, 6)}`);
  }
  const parts = /\(([^)]*)\)/.exec(s)?.[1]?.split(/[\s,/]+/).filter(Boolean);
  if (!parts || parts.length < 3) return undefined;
  const rgb = parts.slice(0, 3).map((p) => (p.endsWith("%") ? (parseFloat(p) * 255) / 100 : parseFloat(p)));
  return rgb.every((v) => v >= 0 && v <= 255) ? (rgb.map(Math.round) as Rgb) : undefined;
};

/** WCAG relative luminance of `rgb`. */
const luminance = (rgb: Rgb): number => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

export const swatchInk = (rgb: Rgb, dark: Rgb, light: Rgb): Rgb =>
  contrast(rgb, dark) >= contrast(rgb, light) ? dark : light;

/** `label` on a background of `rgb`, padded by a space each side, in whichever of `dark` and `light` reads better. */
export const swatch = (rgb: Rgb, label: string, dark: Rgb, light: Rgb): string => {
  const ink = swatchInk(rgb, dark, light);
  return `${bg(rgb)}${fg(ink)} ${label} ${END}`;
};

/** A plain-text color must not be a bare three or four digit number, such as an issue number. */
const plain = (m: string): boolean => !/^#\d{3,4}$/.test(m);

/** Swatch drawing with `dark` and `light` as the text colors. */
export function swatches(dark: Rgb, light: Rgb) {
  const draw = (rgb: Rgb, label: string) => swatch(rgb, label, dark, light);
  return {
    /** Plain text with each color drawn on its own color. */
    text: (s: string): string =>
      !s || !/#|rgb/i.test(s)
        ? s
        : s.replace(INLINE, (m) => {
            const rgb = plain(m) ? colorOf(m) : undefined;
            return rgb ? draw(rgb, m) : m;
          }),
    /** An inline code span that is one color, drawn on that color, or null. */
    code: (s: string): string | null => {
      const t = s.trim();
      const rgb = WHOLE.test(t) ? colorOf(t) : undefined;
      return rgb ? draw(rgb, t) : null;
    },
  };
}

/** Each hex or rgb color in replies drawn on a background of its own color. */
export const colorSwatch = (): BundleFeature => {
  const s = swatches(parseColor(color.swatchDark) as Rgb, parseColor(color.swatchLight) as Rgb);
  return {
    name: "colorSwatch",
    host: [],
    value: {
      "markdown.text": (stock) => s.text(stock as string),
      "markdown.codespan": (stock, ctx) => {
        const { text } = ctx as { text: string };
        return s.code(text) ?? stock;
      },
    },
  };
};
