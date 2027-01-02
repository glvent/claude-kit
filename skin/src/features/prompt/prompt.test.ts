import { describe, expect, it } from "vitest";
import { color } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import { modeIcon, placeholder, promptBar } from "./prompt.ts";

describe("promptBar", () => {
  const f = promptBar();

  it("hides the pointer", () => {
    expect(f.gate?.["prompt.pointer"]?.(true, undefined)).toBe(false);
  });

  it("keeps the bands when a banner would draw rules", () => {
    expect(f.gate?.["prompt.banner"]?.(true, undefined)).toBe(false);
  });

  it("fills each band, keeping only the stock border color, and leaves it out of a selection", () => {
    const stock = { borderColor: "promptBorder", borderStyle: undefined, borderLeft: false, borderRight: false, borderBottom: true };
    expect(f.props?.["prompt.band"]?.(stock, undefined)).toEqual({
      borderColor: "promptBorder",
      backgroundColor: "userMessageBackground",
      paddingX: 1,
      minHeight: 1,
      noSelect: true,
    });
  });

  it("fills the input row, except in fullscreen", () => {
    expect(f.props?.["prompt.row"]?.({}, { fullscreen: false })).toEqual({ backgroundColor: "userMessageBackground", paddingX: 1, selectionScope: true });
    expect(f.props?.["prompt.row"]?.({}, { fullscreen: true })).toEqual({});
  });

  it("insets the wrap width by the row's padding, and by 1 in fullscreen", () => {
    expect(f.value?.["prompt.inset"]?.(0, { fullscreen: false })).toBe(2);
    expect(f.value?.["prompt.inset"]?.(0, { fullscreen: true })).toBe(1);
  });
});

describe("modeIcon", () => {
  const icon = modeIcon().value?.["mode.icon"];

  it("gives each listed mode its glyph, and any other mode the host's symbol", () => {
    expect(icon?.("", { mode: "plan", symbol: "P" })).toBe(glyph.mode.plan);
    expect(icon?.("", { mode: "someNewMode", symbol: "N" })).toBe("N");
  });

  it("shows the shell glyph in its own color in shell mode, and hides stock's prefix", () => {
    const f = modeIcon();
    expect(icon?.("", { mode: "plan", input: "bash", symbol: "P" })).toBe(glyph.shell);
    expect(f.value?.["mode.iconColor"]?.("planMode", { mode: "plan", input: "bash" })).toBe(color.shellMode);
    expect(f.value?.["mode.iconColor"]?.("planMode", { mode: "plan", input: "prompt" })).toBe("planMode");
    expect(f.gate?.["prompt.shellPrefix"]?.(true, undefined)).toBe(false);
  });
});

describe("placeholder", () => {
  it("is empty", () => {
    expect(placeholder().value?.["prompt.placeholder"]?.('Try "x"', undefined)).toBe("");
  });
});
