import { describe, expect, it } from "vitest";
import { gutterWidth } from "./CodePanel.tsx";

describe("gutterWidth", () => {
  const lines = (n: number, w = 4) => Array.from({ length: n }, () => "x".repeat(w)).join("\n");

  it("numbers a block of three or more lines that fit", () => {
    expect(gutterWidth(lines(3), 40)).toBe(2);
    expect(gutterWidth(lines(12), 40)).toBe(3);
    expect(gutterWidth(`${lines(3)}\n\n`, 40)).toBe(2);
  });

  it("leaves short blocks and blocks that would wrap unnumbered", () => {
    expect(gutterWidth(lines(2), 40)).toBe(0);
    expect(gutterWidth(lines(3, 39), 40)).toBe(0);
    expect(gutterWidth(lines(3, 38), 40)).toBe(2);
  });
});
