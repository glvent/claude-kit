// The screen behind the image dialog, blurred. A terminal cannot blur its own
// text, so the `screen.dim` slot hands over a frame, this draws it as a small
// picture (each cell its background, each character a smudge of its color),
// blurs and darkens that, and the viewer shows it behind the dialog as an
// image that covers the screen.
import { color } from "../../../tokens/color.ts";
import { colorOf, type Code } from "./scrim.ts";

type Rgb = [number, number, number];

/** A frame as the engine holds it: two words a cell, its character id and its packed style, width and link. */
export type Screen = { width: number; height: number; cells: Int32Array; charPool: { get(id: number): string | undefined } };
/** The engine's style pool: a style id's SGR code objects. */
export type StylePool = { get(id: number): Code[] | undefined };
/** A box of cells the picture leaves blank, ends excluded. */
export type Hole = { x0: number; y0: number; x1: number; y1: number };

/** A frame's characters and styles, copied out so the picture can be drawn after the frame is gone. */
export type Snapshot = { cols: number; rows: number; chars: string[]; codes: Code[][]; kinds: Uint8Array; hole: Hole | null };

/** An image source the engine draws from memory: RGBA pixels, base64. */
export type Backdrop = { rgba: string; width: number; height: number };

// Cell width kinds: a wide character's second half, and the cell before a
// wide character that wrapped, draw no character of their own.
const WIDE = 1;
const SPACER_TAIL = 2;
const SPACER_HEAD = 3;

/** An image's placeholder character, whose cells hold another image. */
const PLACEHOLDER = 0x10eeee;

/** Copies `screen` out, with `hole` left blank. */
export const snapshot = (screen: Screen, pool: StylePool, hole: Hole | null): Snapshot => {
  const { width: cols, height: rows, cells, charPool } = screen;
  const n = cols * rows;
  const chars: string[] = new Array(n);
  const codes: Code[][] = new Array(n);
  const kinds = new Uint8Array(n);
  const styles = new Map<number, Code[]>();
  for (let i = 0; i < n; i++) {
    const word = cells[(i << 1) | 1] as number;
    const style = word >>> 17;
    let c = styles.get(style);
    if (!c) styles.set(style, (c = pool.get(style) ?? []));
    chars[i] = charPool.get(cells[i << 1] as number) ?? " ";
    codes[i] = c;
    kinds[i] = word & 3;
  }
  return { cols, rows, chars, codes, kinds, hole };
};

const hex = (h: string): Rgb => {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

/** A style's ink and paper: inverse swaps them, faint fades the ink, and the default colors are the scrim's paper and the assumed text color. */
const colors = (codes: Code[], paper: Rgb, text: Rgb): { fg: Rgb; bg: Rgb; ink: number } => {
  let fg = text;
  let bg = paper;
  let inverse = false;
  let ink = 1;
  for (const c of codes) {
    const set = colorOf(c.code);
    if (set?.bg) bg = set.rgb;
    else if (set) fg = set.rgb;
    else if (c.code === "\x1b[7m") inverse = true;
    else if (c.code === "\x1b[2m") ink = 0.5;
  }
  return inverse ? { fg: bg, bg: fg, ink } : { fg, bg, ink };
};

// How a character covers its cell: a full or shaded block, a rule across or
// down its middle, a speck of punctuation, or a letter's body.
type Shape = "none" | "block" | "shade" | "across" | "down" | "speck" | "body";
const ACROSS = new Set([0x2500, 0x2501, 0x2550, 0x2d, 0x5f, 0x3d, 0x7e]);
const DOWN = new Set([0x2502, 0x2503, 0x2551, 0x7c]);
const SPECK = new Set([0x2e, 0x2c, 0x27, 0x60, 0x3a, 0x3b, 0x22]);
const shapeOf = (ch: string): Shape => {
  const cp = ch.codePointAt(0) ?? 0x20;
  if (cp === 0x20 || cp === PLACEHOLDER || cp === 0) return "none";
  if (cp === 0x2588) return "block";
  if (cp >= 0x2580 && cp <= 0x259f) return "shade";
  if (ACROSS.has(cp)) return "across";
  if (DOWN.has(cp)) return "down";
  if (SPECK.has(cp)) return "speck";
  // Box drawing corners and joints read as rules across.
  if (cp >= 0x2500 && cp <= 0x257f) return "across";
  return "body";
};

/** How much of the ink covers the pixel at (`u`, `v`), each from 0 to 1 across the character's cells. */
const coverage = (shape: Shape, u: number, v: number): number => {
  switch (shape) {
    case "none":
      return 0;
    case "block":
      return 1;
    case "shade":
      return 0.5;
    case "across":
      return v >= 0.4 && v < 0.6 ? 1 : 0;
    case "down":
      return u >= 0.35 && u < 0.65 ? 1 : 0;
    case "speck":
      return v >= 0.55 && v < 0.85 ? 0.3 : 0;
    case "body":
      return v >= 0.3 && v < 0.85 && u >= 0.1 && u < 0.9 ? 0.6 : 0;
  }
};

// The picture's pixels: at most this many, and at most this many a side (the engine's limits are 2 MiB of RGBA and 2048 a side).
const BUDGET = 320_000;
const MAX_SIDE = 2048;
/** The pixels a cell is wide, at most. */
const MAX_CELL = 4;
/** The blur's radius, in cell widths, and its box passes, which together approach a Gaussian. */
const RADIUS = 0.6;
const PASSES = 3;
/** The share of its own color a pixel keeps once blurred; the rest is the scrim. */
const KEEP = 0.7;

/** The picture's size for `cols` by `rows` cells, each `aspect` times as tall as it is wide. */
export const pictureSize = (cols: number, rows: number, aspect: number): { cell: number; width: number; height: number } => {
  let cell = Math.max(1, Math.min(MAX_CELL, Math.floor(Math.sqrt(BUDGET / Math.max(1, cols * rows * aspect)))));
  while (cell > 1 && (cols * cell > MAX_SIDE || Math.round(rows * cell * aspect) > MAX_SIDE)) cell--;
  return { cell, width: Math.min(MAX_SIDE, cols * cell), height: Math.max(1, Math.min(MAX_SIDE, Math.round(rows * cell * aspect))) };
};

/** One pass of a box blur of radius `r` along rows (`step` 1) or columns (`step` the width), edges held. */
const boxPass = (src: Float32Array, dst: Float32Array, lines: number, length: number, stride: number, step: number, r: number): void => {
  const span = 2 * r + 1;
  for (let line = 0; line < lines; line++) {
    const base = line * stride;
    for (let ch = 0; ch < 3; ch++) {
      const at = (k: number) => src[(base + Math.min(length - 1, Math.max(0, k)) * step) * 3 + ch] as number;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < length; k++) {
        dst[(base + k * step) * 3 + ch] = sum / span;
        sum += at(k + r + 1) - at(k - r);
      }
    }
  }
};

/** Blurs `rgb`, `width` by `height` pixels of three floats, in place. */
export const blur = (rgb: Float32Array, width: number, height: number, r: number): void => {
  if (r < 1) return;
  const tmp = new Float32Array(rgb.length);
  for (let i = 0; i < PASSES; i++) {
    boxPass(rgb, tmp, height, width, width, 1, r);
    boxPass(tmp, rgb, width, height, 1, width, r);
  }
};

/** Draws `snap` as a blurred, darkened picture, each cell `aspect` times as tall as it is wide. */
export const backdropOf = (snap: Snapshot, aspect: number): Backdrop => {
  const { cols, rows, chars, codes, kinds, hole } = snap;
  const { cell, width, height } = pictureSize(cols, rows, aspect);
  const paper = hex(color.viewerScrim);
  const text = hex(color.viewerBlurText);
  const rgb = new Float32Array(width * height * 3);
  const top = (r: number) => Math.min(height, Math.round((r * height) / rows));
  for (let r = 0; r < rows; r++) {
    const y0 = top(r);
    const y1 = top(r + 1);
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const blank = hole !== null && r >= hole.y0 && r < hole.y1 && c >= hole.x0 && c < hole.x1;
      const { fg, bg, ink } = blank ? { fg: paper, bg: paper, ink: 0 } : colors(codes[i] as Code[], paper, text);
      const kind = kinds[i] as number;
      const shape = blank || kind === SPACER_TAIL || kind === SPACER_HEAD ? "none" : shapeOf(chars[i] as string);
      // A wide character spreads over its own cell and the next.
      const span = kind === WIDE && c + 1 < cols ? 2 : 1;
      const x0 = c * cell;
      const x1 = Math.min(width, (c + span) * cell);
      for (let y = y0; y < y1; y++) {
        const v = (y - y0 + 0.5) / (y1 - y0);
        for (let x = x0; x < x1; x++) {
          const a = coverage(shape, (x - x0 + 0.5) / (x1 - x0), v) * ink;
          const o = (y * width + x) * 3;
          for (let k = 0; k < 3; k++) rgb[o + k] = (bg[k] as number) + ((fg[k] as number) - (bg[k] as number)) * a;
        }
      }
      c += span - 1;
    }
  }
  blur(rgb, width, height, Math.max(1, Math.round(cell * RADIUS)));
  const out = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    for (let k = 0; k < 3; k++) out[p * 4 + k] = Math.round((paper[k] as number) + ((rgb[p * 3 + k] as number) - (paper[k] as number)) * KEEP);
    out[p * 4 + 3] = 255;
  }
  return { rgba: Buffer.from(out.buffer, out.byteOffset, out.byteLength).toString("base64"), width, height };
};
