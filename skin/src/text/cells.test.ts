import { describe, expect, it } from "vitest";
import { chunk, take, widthOf, wrappedRows } from "./cells.ts";

describe("widthOf", () => {
  it("counts ASCII as one cell each", () => {
    expect(widthOf("hello")).toBe(5);
  });
  it("counts CJK and emoji as two", () => {
    expect(widthOf("中文")).toBe(4);
    expect(widthOf("a\u{1f600}")).toBe(3);
  });
  it("counts combining marks and variation selectors as zero", () => {
    expect(widthOf("é")).toBe(1);
    expect(widthOf("❤️")).toBe(1);
  });
  it("counts empty text as zero", () => {
    expect(widthOf("")).toBe(0);
  });
});

describe("take", () => {
  it("cuts ASCII by width", () => {
    expect(take("hello", 3)).toBe("hel");
    expect(take("hi", 9)).toBe("hi");
  });
  it("stops before a wide character that would cross the boundary", () => {
    expect(take("a中文", 2)).toBe("a");
    expect(take("a中文", 3)).toBe("a中");
  });
  it("keeps a zero-width mark with its character", () => {
    expect(take("éx", 1)).toBe("é");
  });
  it("takes nothing from empty text", () => {
    expect(take("", 4)).toBe("");
  });
});

describe("chunk", () => {
  it("splits into rows of at most the width", () => {
    expect(chunk("abcdefg", 3)).toEqual(["abc", "def", "g"]);
  });
  it("gives a character wider than the width a row of its own", () => {
    expect(chunk("a中b", 1)).toEqual(["a", "中", "b"]);
  });
  it("gives one empty row for empty text", () => {
    expect(chunk("", 5)).toEqual([""]);
  });
});

describe("wrappedRows", () => {
  it("wraps at word breaks", () => {
    expect(wrappedRows("aaa bbb ccc", 7)).toBe(2);
    expect(wrappedRows("aaa bbb", 7)).toBe(1);
  });
  it("breaks a word wider than the row by cells", () => {
    expect(wrappedRows("abcdefghij", 4)).toBe(3);
  });
  it("gives each line at least one row", () => {
    expect(wrappedRows("", 10)).toBe(1);
    expect(wrappedRows("a\n\nb", 10)).toBe(3);
  });
});
