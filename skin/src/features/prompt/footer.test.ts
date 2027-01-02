import { describe, expect, it } from "vitest";
import { glyph } from "../../tokens/glyph.ts";
import { agentsHint, footerRow, interruptHint, modeLabel } from "./footer.ts";

describe("the footer bundle features", () => {
  it("drop the mode box and cycle hint, and slim the label", () => {
    const f = modeLabel();
    expect(f.value?.["mode.label"]?.("bypass permissions", { mode: "bypassPermissions" })).toBe("bypass");
    expect(f.value?.["mode.label"]?.("plan mode", { mode: "plan" })).toBe("plan mode");
    expect(f.value?.["mode.suffix"]?.(" on", undefined)).toBe("");
    expect(f.gate?.["mode.cycleHint"]?.(true, undefined)).toBe(false);
    expect(f.gate?.["footer.mode"]?.(true, undefined)).toBe(false);
  });

  it("hide the agents and interrupt hints", () => {
    expect(agentsHint().gate?.["footer.agents"]?.(true, undefined)).toBe(false);
    expect(interruptHint().gate?.["footer.interrupt"]?.(true, undefined)).toBe(false);
  });

  it("split the row with the footer separator", () => {
    expect(footerRow().value?.["footer.separator"]?.(" • ", undefined)).toBe(` ${glyph.footerSeparator} `);
  });
});
