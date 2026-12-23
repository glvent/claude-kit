// The screen behind the image dialog, darkened the way a dialog's overlay
// darkens a page: every color moves toward the scrim and keeps a share of
// itself, so the text stays faintly readable. The `screen.dim` slot hands
// this each style the screen uses and paints the result.
import { color } from "../../../tokens/color.ts";

/** An SGR code object as the engine's style pool holds it. */
export type Code = { type: string; code: string; endCode: string };
type Rgb = [number, number, number];

/** The share of its own color a cell keeps. */
const KEEP = 0.3;

const FG_END = "\x1b[39m";
const BG_END = "\x1b[49m";

const hex = (h: string): Rgb => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// The 16 basic colors, as xterm draws them.
const BASIC: Rgb[] = [
  [0, 0, 0], [205, 0, 0], [0, 205, 0], [205, 205, 0], [0, 0, 238], [205, 0, 205], [0, 205, 205], [229, 229, 229],
  [127, 127, 127], [255, 0, 0], [0, 255, 0], [255, 255, 0], [92, 92, 255], [255, 0, 255], [0, 255, 255], [255, 255, 255],
];

const palette = (n: number): Rgb => {
  if (n < 16) return BASIC[n] as Rgb;
  if (n >= 232) {
    const v = 8 + (n - 232) * 10;
    return [v, v, v];
  }
  const i = n - 16;
  const step = (v: number) => (v === 0 ? 0 : 55 + v * 40);
  return [step(Math.floor(i / 36)), step(Math.floor(i / 6) % 6), step(i % 6)];
};

/** The color a code sets, and whether it is the background; null when it sets no color. */
export const colorOf = (code: string): { bg: boolean; rgb: Rgb } | null => {
  const m = /^\x1b\[([0-9;]+)m$/.exec(code);
  if (!m) return null;
  const p = (m[1] as string).split(";").map(Number);
  const [a = -1, b, ...rest] = p;
  if ((a === 38 || a === 48) && b === 2 && rest.length === 3) return { bg: a === 48, rgb: rest as Rgb };
  if ((a === 38 || a === 48) && b === 5 && rest.length === 1) return { bg: a === 48, rgb: palette(rest[0] as number) };
  if (p.length !== 1) return null;
  if (a >= 30 && a <= 37) return { bg: false, rgb: BASIC[a - 30] as Rgb };
  if (a >= 90 && a <= 97) return { bg: false, rgb: BASIC[a - 82] as Rgb };
  if (a >= 40 && a <= 47) return { bg: true, rgb: BASIC[a - 40] as Rgb };
  if (a >= 100 && a <= 107) return { bg: true, rgb: BASIC[a - 92] as Rgb };
  return null;
};

const toward = (rgb: Rgb, base: Rgb): Rgb => rgb.map((v, i) => Math.round(base[i] as number + (v - (base[i] as number)) * KEEP)) as Rgb;

const sgr = (bg: boolean, [r, g, b]: Rgb): Code => ({
  type: "ansi",
  code: `\x1b[${bg ? 48 : 38};2;${r};${g};${b}m`,
  endCode: bg ? BG_END : FG_END,
});

/** A style's codes, darkened: each color moves toward the scrim, and a cell in the default colors takes the scrim's. */
export const scrim = (codes: Code[]): Code[] => {
  const base = hex(color.viewerScrim);
  let fg: Rgb | null = null;
  let bg: Rgb | null = null;
  const rest: Code[] = [];
  for (const c of codes) {
    const set = colorOf(c.code);
    if (set?.bg) bg = set.rgb;
    else if (set) fg = set.rgb;
    // Faint would darken the text twice.
    else if (c.code !== "\x1b[2m") rest.push(c);
  }
  return [...rest, sgr(false, fg ? toward(fg, base) : hex(color.viewerScrimText)), sgr(true, bg ? toward(bg, base) : base)];
};
