import { describe, expect, it } from "vitest";
import { imageNumbers } from "./Thumbs.tsx";
import { decodeBase64, fitImage, pngSize } from "./png.ts";

describe("imageNumbers", () => {
  it("finds unique image numbers in prompt text", () => {
    expect(imageNumbers("[Image #10] pls fix [Image #11] and [Image #10]")).toEqual([10, 11]);
    expect(imageNumbers("no images")).toEqual([]);
  });

  it("keeps one row's worth", () => {
    expect(imageNumbers(Array.from({ length: 9 }, (_, i) => `[Image #${i + 1}]`).join(" "))).toHaveLength(6);
  });
});

describe("png", () => {
  it("reads PNG size from the IHDR header", () => {
    // 1920x1080 PNG: signature + IHDR length/type + width + height.
    const head = decodeBase64("iVBORw0KGgoAAAANSUhEUgAAB4AAAAQ4");
    expect(pngSize(head)).toEqual({ w: 1920, h: 1080 });
    expect(pngSize(new Uint8Array(24))).toEqual(null);
  });

  it("fits a picture into the cell box, keeping its shape", () => {
    expect(fitImage(1920, 1080, { maxColumns: 32, maxRows: 8 })).toEqual({ columns: 25, rows: 7 });
    expect(fitImage(1000, 100, { maxColumns: 48, maxRows: 14 })).toEqual({ columns: 40, rows: 2 });
  });

  it("sizes the box to the terminal's cell shape", () => {
    expect(fitImage(800, 1200, { maxColumns: 30, maxRows: 8, cellAspect: 2.1 })).toEqual({ columns: 11, rows: 8 });
    expect(fitImage(1920, 1080, { maxColumns: 30, maxRows: 8, cellAspect: 2.2 })).toEqual({ columns: 27, rows: 7 });
  });
});
