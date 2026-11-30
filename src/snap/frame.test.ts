import { Terminal } from "@xterm/headless";
import { describe, expect, it } from "vitest";
import { decodeKeys, frameOf } from "./frame.ts";

function feed(term: Terminal, data: string): Promise<void> {
  return new Promise((r) => term.write(data, r));
}

describe("decodeKeys", () => {
  it("decodes the supported escapes", () => {
    expect(decodeKeys("a\\rb\\nc\\td\\ee\\x03f\\\\g")).toBe("a\rb\nc\td\x1be\x03f\\g");
  });
  it("leaves unknown escapes alone", () => {
    expect(decodeKeys("\\q\\x1")).toBe("\\q\\x1");
  });
  it("does not decode twice", () => {
    expect(decodeKeys("\\\\n")).toBe("\\n");
  });
});

describe("frameOf", () => {
  const make = () => new Terminal({ cols: 20, rows: 5, allowProposedApi: true });

  it("reads plain text, right-trimmed, dropping trailing empty rows", async () => {
    const t = make();
    await feed(t, "hello   \r\n\r\nworld");
    const f = frameOf(t);
    expect(f.text).toEqual(["hello", "", "world"]);
    expect(f.runs).toHaveLength(3);
    expect(f.runs[0]).toEqual([{ t: "hello" }]);
    expect(f.runs[1]).toEqual([]);
  });

  it("records rgb and palette colors and attributes, merging equal neighbours", async () => {
    const t = make();
    await feed(t, "\x1b[38;2;255;128;0mab\x1b[1mcd\x1b[0m \x1b[48;5;4;2;3;4;7;9mx\x1b[0my");
    const f = frameOf(t);
    expect(f.runs[0]).toEqual([
      { t: "ab", fg: "#ff8000" },
      { t: "cd", fg: "#ff8000", bold: true },
      { t: " " },
      { t: "x", bg: "p4", dim: true, italic: true, underline: true, inverse: true, strike: true },
      { t: "y" },
    ]);
    expect(f.text[0]).toBe("abcd xy");
  });

  it("skips the second half of a wide character", async () => {
    const t = make();
    await feed(t, "a世b");
    const f = frameOf(t);
    expect(f.text[0]).toBe("a世b");
    expect(f.runs[0]).toEqual([{ t: "a世b" }]);
  });

  it("keeps a styled trailing blank run but drops unstyled ones", async () => {
    const t = make();
    await feed(t, "x\x1b[48;2;1;2;3m  \x1b[0m   ");
    const f = frameOf(t);
    expect(f.runs[0]).toEqual([{ t: "x" }, { t: "  ", bg: "#010203" }]);
    expect(f.text[0]).toBe("x");
  });
});
