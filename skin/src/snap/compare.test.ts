import { describe, expect, it } from "vitest";
import { compare, format, parse, type Screen } from "./compare.ts";

const screen: Screen = [[{ t: "demo", bold: true }], [], [{ t: "  ok", fg: "#8ccf7e" }]];

describe("format", () => {
  it("round trips, with one line a row", () => {
    expect(parse(format(screen))).toEqual(screen);
    expect(format(screen).split("\n")).toHaveLength(screen.length + 3);
  });
});

describe("compare", () => {
  it("finds nothing in equal screens", () => {
    expect(compare(screen, parse(format(screen)))).toEqual([]);
  });
  it("tells a changed style from changed text", () => {
    const after: Screen = [[{ t: "demo", bold: true }], [], [{ t: "  ok", fg: "#f2716a" }]];
    expect(compare(screen, after)).toEqual([{ row: 3, kind: "style", before: '"ok" fg #8ccf7e', after: '"ok" fg #f2716a' }]);
    expect(compare(screen, [[{ t: "demos", bold: true }], [], screen[2]!])).toEqual([
      { row: 1, kind: "text", before: "demo", after: "demos" },
    ]);
  });
  it("reports rows only one screen has", () => {
    expect(compare(screen, screen.slice(0, 2))).toEqual([{ row: 3, kind: "text", before: "ok", after: "" }]);
  });
});
