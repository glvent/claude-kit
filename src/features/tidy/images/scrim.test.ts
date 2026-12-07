import { describe, expect, it } from "vitest";
import { colorOf, scrim, type Code } from "./scrim.ts";

const code = (c: string, end = "\x1b[0m"): Code => ({ type: "ansi", code: c, endCode: end });
const codes = (cs: Code[]) => cs.map((c) => c.code);

describe("the scrim", () => {
  it("reads truecolor, 256-color and basic colors", () => {
    expect(colorOf("\x1b[38;2;10;20;30m")).toEqual({ bg: false, rgb: [10, 20, 30] });
    expect(colorOf("\x1b[48;5;196m")).toEqual({ bg: true, rgb: [255, 0, 0] });
    expect(colorOf("\x1b[48;5;232m")).toEqual({ bg: true, rgb: [8, 8, 8] });
    expect(colorOf("\x1b[91m")).toEqual({ bg: false, rgb: [255, 0, 0] });
    expect(colorOf("\x1b[44m")).toEqual({ bg: true, rgb: [0, 0, 238] });
    expect(colorOf("\x1b[1m")).toBeNull();
  });

  it("moves each color toward the scrim and keeps the other codes", () => {
    const out = scrim([code("\x1b[1m", "\x1b[22m"), code("\x1b[38;2;250;250;250m", "\x1b[39m"), code("\x1b[48;2;110;110;110m", "\x1b[49m")]);
    // #0a0a0a plus 30% of the way to each color.
    expect(codes(out)).toEqual(["\x1b[1m", "\x1b[38;2;82;82;82m", "\x1b[48;2;40;40;40m"]);
    expect(out.map((c) => c.endCode)).toEqual(["\x1b[22m", "\x1b[39m", "\x1b[49m"]);
  });

  it("gives the default colors the scrim's own, and drops faint", () => {
    expect(codes(scrim([]))).toEqual(["\x1b[38;2;74;74;74m", "\x1b[48;2;10;10;10m"]);
    expect(codes(scrim([code("\x1b[2m", "\x1b[22m")]))).toEqual(["\x1b[38;2;74;74;74m", "\x1b[48;2;10;10;10m"]);
  });
});
