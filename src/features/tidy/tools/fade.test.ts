import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { color } from "../../../tokens/color.ts";
import { FALLBACK, fadeFor, loadFade } from "./fade.ts";

const config = (settings: object, theme?: object) => {
  const dir = mkdtempSync(join(tmpdir(), "tidy-fade-"));
  writeFileSync(join(dir, "settings.json"), JSON.stringify(settings));
  if (theme) {
    mkdirSync(join(dir, "themes"));
    writeFileSync(join(dir, "themes", "mine.json"), JSON.stringify(theme));
  }
  return dir;
};

describe("fadeFor", () => {
  it("sinks text and panel toward the terminal, line by line", () => {
    // Eight even steps of a veil, thicker each line, up to the edge's, which stops a shade short of the terminal's color.
    expect(fadeFor("#ffffff", "rgb(90, 90, 90)", "#000000")).toEqual({
      steps: [
        { color: "#e7e7e7", backgroundColor: "#525252" },
        { color: "#cfcfcf", backgroundColor: "#494949" },
        { color: "#b7b7b7", backgroundColor: "#414141" },
        { color: "#9f9f9f", backgroundColor: "#383838" },
        { color: "#878787", backgroundColor: "#303030" },
        { color: "#6f6f6f", backgroundColor: "#272727" },
        { color: "#565656", backgroundColor: "#1f1f1f" },
        { color: "#3e3e3e", backgroundColor: "#161616" },
      ],
      edge: "#0e0e0e",
    });
  });

  it("gives nothing when a color is unknown", () => {
    expect(fadeFor("#ffffff", undefined)).toBeUndefined();
  });
});

describe("loadFade", () => {
  it("falls back for a built-in theme or no settings", () => {
    expect(loadFade(config({ theme: "dark" }), "panel")).toBe(FALLBACK);
    expect(loadFade(join(tmpdir(), "tidy-fade-missing"), "panel")).toBe(FALLBACK);
  });

  it("reads a custom theme's text and panel colors", () => {
    const dir = config({ theme: "custom:mine" }, { overrides: { text: "#ffffff", panel: "#5a5a5a" } });
    const fade = loadFade(dir, "panel");
    expect(fade.steps).toHaveLength(8);
    expect(fade.edge).toBeDefined();
    expect(fade).toEqual(fadeFor("#ffffff", "#5a5a5a", color.terminalBackground));
  });

  it("falls back when the theme lacks the panel color", () => {
    const dir = config({ theme: "custom:mine" }, { overrides: { text: "#ffffff" } });
    expect(loadFade(dir, "panel")).toBe(FALLBACK);
  });
});
