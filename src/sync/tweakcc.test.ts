import { describe, expect, it } from "vitest";
import { color } from "../tokens/color.ts";
import { glyph } from "../tokens/glyph.ts";
import { syncConfig } from "./tweakcc.ts";

// Same shape and values as the mapped fields of the real config.json.
const highlighter = (name: string, foregroundColor: string) => ({
  name,
  regex: "x",
  regexFlags: "g",
  format: "{MATCH}",
  styling: [],
  foregroundColor,
  backgroundColor: null,
  enabled: true,
});
const config = () => ({
  version: 1,
  settings: {
    inputPatternHighlighters: [
      highlighter("Slash commands", "rgb(255,158,100)"),
      highlighter("File mentions", "rgb(122,162,247)"),
      highlighter("URLs", "rgb(125,207,255)"),
    ],
    inputBox: { removeBorder: true, chevronIdleThemeColor: "rgb(240,168,74)", cursorColor: "rgb(240,168,74)" },
    userMessageDisplay: {
      format: " \\x1b[38;2;240;168;74m􀄺\\x1b[39m {} ",
      foregroundColor: "rgb(255,255,255)",
      borderStyle: "none",
    },
    other: { keep: "é" },
  },
});
const text = (c: unknown = config()) => JSON.stringify(c, null, 2);
const theme = { name: "custom:clay", colors: { userMessageBackground: "#383838" } };
const tokens = (over: Record<string, string> = {}) => ({ color: { ...color, ...over }, glyph });

describe("syncConfig", () => {
  it("leaves today's tokens as they are", () => {
    const input = text();
    const r = syncConfig(input, tokens(), theme);
    expect(r.changes).toEqual([]);
    expect(r.unresolved).toEqual([]);
    expect(r.text).toBe(input);
  });

  it("rewrites only the field of a changed token", () => {
    const r = syncConfig(text(), tokens({ url: "#010203" }), theme);
    expect(r.changes).toEqual([
      { field: 'inputPatternHighlighters["URLs"].foregroundColor', before: "rgb(125,207,255)", after: "rgb(1,2,3)" },
    ]);
    const want = config();
    (want.settings.inputPatternHighlighters[2] as { foregroundColor: string }).foregroundColor = "rgb(1,2,3)";
    expect(r.text).toBe(text(want));
  });

  it("writes the chevron, cursor and sent prompt format", () => {
    const r = syncConfig(text(), tokens({ promptChevron: "#000001", promptCursor: "rgb(0, 0, 2)", sentPromptChevron: "#000003" }), theme);
    expect(r.changes.map((c) => c.field)).toEqual(["inputBox.chevronIdleThemeColor", "inputBox.cursorColor", "userMessageDisplay.format"]);
    const c = JSON.parse(r.text).settings;
    expect(c.inputBox.cursorColor).toBe("rgb(0,0,2)");
    expect(c.userMessageDisplay.format).toBe(" \\x1b[38;2;0;0;3m􀄺\\x1b[39m {} ");
  });

  it("resolves a key token through the theme", () => {
    const r = syncConfig(text(), tokens({ commandName: "claude" }), { name: "t", colors: { claude: "#6a9bcc" } });
    expect(r.changes).toEqual([
      { field: 'inputPatternHighlighters["Slash commands"].foregroundColor', before: "rgb(255,158,100)", after: "rgb(106,155,204)" },
    ]);
  });

  it("leaves a field alone when its key does not resolve, and reports it", () => {
    const input = text();
    const r = syncConfig(input, tokens({ fileMention: "nope", sentPromptChevron: "nope" }), theme);
    expect(r.changes).toEqual([]);
    expect(r.unresolved).toEqual(['inputPatternHighlighters["File mentions"].foregroundColor', "userMessageDisplay.format"]);
    expect(r.text).toBe(input);
  });

  it("skips a highlighter that is absent", () => {
    const c = config();
    c.settings.inputPatternHighlighters.splice(1, 1);
    const r = syncConfig(text(c), tokens({ fileMention: "#000000" }), theme);
    expect(r.changes).toEqual([]);
  });

  it("refuses a file not formatted as tweakcc writes it", () => {
    expect(() => syncConfig(text() + "\n", tokens(), theme)).toThrow("config.json is not formatted as tweakcc writes it; not touching it");
    expect(() => syncConfig(JSON.stringify(config()), tokens(), theme)).toThrow(/not formatted/);
  });
});
