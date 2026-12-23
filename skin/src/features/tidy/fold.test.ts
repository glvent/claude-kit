import { describe, expect, it } from "vitest";
import { cut, moreLines, unwrap } from "./fold.ts";

const long = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join("\n");

describe("cut", () => {
  it("keeps 5 screen lines, counting wrapped ones", () => {
    expect(cut(long, 80).text.split("\n")).toHaveLength(5);
    expect(cut(long, 80).hidden).toBe(7);
    expect(cut("x".repeat(30), 10).total).toBe(3);
    expect(cut("a\nb\nc", 80).hidden).toBe(0);
  });

  it("does not let blank runs eat the 5 lines", () => {
    const paste = "tag\nfirst\n\n\n\nsecond\n\nthird\nfourth\nfifth\nsixth";
    expect(cut(paste, 80).text).toBe("tag\nfirst\n\nsecond\nthird");
  });
});

describe("unwrap", () => {
  it("drops paste tags and blank edges", () => {
    expect(unwrap('look:\n\n<pasted_content id="0a1b">\nbody\n</pasted_content id="0a1b">\n')).toBe("look:\n\nbody");
    expect(unwrap("plain <pasted_content> words")).toBe("plain <pasted_content> words");
  });
});

describe("moreLines", () => {
  it("counts lines", () => {
    expect(moreLines(1)).toBe("1 more line");
    expect(moreLines(7)).toBe("7 more lines");
  });
});
