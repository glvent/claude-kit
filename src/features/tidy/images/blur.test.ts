import { describe, expect, it } from "vitest";
import { color } from "../../../tokens/color.ts";
import { backdropOf, blur, pictureSize, snapshot, type Snapshot } from "./blur.ts";

const hex = (h: string) => {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

// A frame of `rows` lines of text, each cell's style id its column's parity.
const frame = (lines: string[]) => {
  const width = Math.max(...lines.map((l) => l.length));
  const height = lines.length;
  const cells = new Int32Array(width * height * 2);
  const chars = [" "];
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++) {
      const ch = lines[r]?.[c] ?? " ";
      let id = chars.indexOf(ch);
      if (id < 0) id = chars.push(ch) - 1;
      const i = r * width + c;
      cells[i << 1] = id;
      cells[(i << 1) | 1] = (c % 2) << 17;
    }
  return { width, height, cells, charPool: { get: (id: number) => chars[id] } };
};
const red = { type: "ansi", code: "\x1b[38;2;255;0;0m", endCode: "\x1b[39m" };
const pool = { get: (id: number) => (id === 1 ? [red] : []) };

const pixels = (b: { rgba: string }) => Buffer.from(b.rgba, "base64");

describe("the blurred backdrop", () => {
  it("copies each cell's character, style and width", () => {
    const snap = snapshot(frame(["ab", "c "]), pool, null);
    expect(snap).toMatchObject({ cols: 2, rows: 2, chars: ["a", "b", "c", " "], hole: null });
    expect(snap.codes[1]).toEqual([red]);
    expect(snap.codes[0]).toEqual([]);
    // One array a style, shared by its cells.
    expect(snap.codes[0]).toBe(snap.codes[2]);
  });

  it("keeps within the engine's size limits", () => {
    for (const [cols, rows, aspect] of [
      [80, 24, 2],
      [400, 120, 2.2],
      [3000, 10, 2],
      [1, 1, 2],
    ] as const) {
      const { cell, width, height } = pictureSize(cols, rows, aspect);
      expect(cell).toBeGreaterThanOrEqual(1);
      expect(width).toBeLessThanOrEqual(2048);
      expect(height).toBeLessThanOrEqual(2048);
      expect(width * height * 4).toBeLessThanOrEqual(2 * 1024 * 1024);
    }
    // A small screen gets the most pixels a cell.
    expect(pictureSize(80, 24, 2).cell).toBe(4);
  });

  it("draws RGBA of the picture's size, opaque, no brighter than the text", () => {
    const snap = snapshot(frame(["hello world", "-----------", "           "]), pool, null);
    const b = backdropOf(snap, 2);
    const px = pixels(b);
    expect(px.length).toBe(b.width * b.height * 4);
    const [tr, tg, tb] = hex(color.viewerBlurText);
    for (let p = 0; p < b.width * b.height; p++) {
      expect(px[p * 4 + 3]).toBe(255);
      expect(px[p * 4]).toBeLessThanOrEqual(tr as number);
      expect(px[p * 4 + 1]).toBeLessThanOrEqual(tg as number);
      expect(px[p * 4 + 2]).toBeLessThanOrEqual(tb as number);
    }
  });

  it("is the scrim alone where the screen is blank or under the dialog", () => {
    const blank = backdropOf(snapshot(frame(["    ", "    "]), pool, null), 2);
    const [sr, sg, sb] = hex(color.viewerScrim);
    const px = pixels(blank);
    for (let p = 0; p < blank.width * blank.height; p++) expect([px[p * 4], px[p * 4 + 1], px[p * 4 + 2]]).toEqual([sr, sg, sb]);
    const hidden = backdropOf(snapshot(frame(["####", "####"]), pool, { x0: 0, y0: 0, x1: 4, y1: 2 }), 2);
    expect(pixels(hidden)).toEqual(px);
  });

  it("spreads ink into the blank cells beside it", () => {
    const snap: Snapshot = snapshot(frame(["      #      "]), pool, null);
    const b = backdropOf(snap, 2);
    const px = pixels(b);
    const mid = Math.floor(b.height / 2) * b.width;
    const red = (x: number) => px[(mid + x) * 4] as number;
    const [sr] = hex(color.viewerScrim);
    const cell = b.width / 13;
    // The ink fades from the middle outward, and reaches the next cell.
    expect(red(Math.floor(6.5 * cell))).toBeGreaterThan(red(Math.floor(5.5 * cell)));
    expect(red(Math.floor(5.5 * cell))).toBeGreaterThan(sr as number);
    expect(red(0)).toBe(sr);
  });

  it("blurs without changing a flat picture", () => {
    const rgb = new Float32Array(5 * 4 * 3).fill(7);
    blur(rgb, 5, 4, 2);
    for (const v of rgb) expect(v).toBeCloseTo(7);
  });
});
