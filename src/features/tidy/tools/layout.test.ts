import { describe, expect, it } from "vitest";
import { chunk, widthOf } from "../../../text/cells.ts";
import { glyph } from "../../../tokens/glyph.ts";
import { MAX_KEPT, MAX_RUN_ROWS, clip, iconOf, keep, labelOf, movedStart, noticeOf, windowOf, wrapWords } from "./layout.ts";
import { cutDiff, summarize } from "./summary.ts";

describe("cells", () => {
  it("counts wide characters as two", () => {
    expect(widthOf("日本語")).toBe(6);
    expect(widthOf("é")).toBe(1);
    expect(chunk("日本語ab", 4)).toEqual(["日本", "語ab"]);
    expect(chunk("", 4)).toEqual([""]);
    expect(clip("日本語", 5)).toBe(`日本${glyph.ellipsis}`);
  });
});

describe("keep", () => {
  it("drops the oldest past the cap", () => {
    const map = new Map<string, number>();
    for (let i = 0; i <= MAX_KEPT; i++) keep(map, `id${i}`, i);
    expect(map.size).toBe(MAX_KEPT);
    expect(map.has("id0")).toBe(false);
    expect(map.has(`id${MAX_KEPT}`)).toBe(true);
  });
});

describe("clip", () => {
  it("ends a label wider than the room in an ellipsis", () => {
    expect(clip("abcdefgh", 5)).toBe(`abcd${glyph.ellipsis}`);
    expect(clip("abc", 5)).toBe("abc");
    expect(clip("abc", undefined)).toBe("abc");
  });
});

describe("iconOf and labelOf", () => {
  it("leads with the tool's icon, one cell and a space, and a wrench for the rest", () => {
    expect(widthOf(iconOf("Bash"))).toBe(2);
    expect(iconOf("Bash")).not.toBe(iconOf("Read"));
    expect(iconOf("resolve")).toBe(iconOf("anything"));
  });

  it("names a tool with no icon of its own before the label", () => {
    expect(labelOf("Bash", "List files")).toBe("List files");
    expect(labelOf("resolve", "ink")).toBe(`resolve ${glyph.runLabelSeparator} ink`);
    expect(labelOf("resolve", "")).toBe("resolve");
  });
});

describe("wrapWords", () => {
  it("wraps at spaces, later rows hung under the text", () => {
    expect(wrapWords(`  ${glyph.radioOff} Delete it ${glyph.metaSeparator} Delete mods/stats now`, 16, 4)).toEqual([
      `  ${glyph.radioOff} Delete it ${glyph.metaSeparator}`,
      "    Delete",
      "    mods/stats",
      "    now",
    ]);
    expect(wrapWords("abcdefghij", 4, 0)).toEqual(["abcd", "efgh", "ij"]);
  });
});

describe("windowOf and movedStart", () => {
  it("follows the latest rows until moved, and goes back to following at the end", () => {
    expect(MAX_RUN_ROWS).toBe(12);
    expect(windowOf(-1, 5)).toEqual({ start: 0, end: 5, last: 0 });
    expect(windowOf(-1, 30)).toMatchObject({ start: 18, end: 30 });
    expect(windowOf(4, 30)).toMatchObject({ start: 4, end: 16 });
    expect(movedStart(-1, 30, -12)).toBe(6);
    expect(movedStart(6, 30, -12)).toBe(0);
    expect(movedStart(0, 30, 12)).toBe(12);
    expect(movedStart(12, 30, 12)).toBe(-1);
  });
});

describe("noticeOf", () => {
  it("reads a finished agent's description and run time", () => {
    expect(noticeOf('Agent "pi-tui transcript, pickers" finished', { status: "completed", durationMs: 192_000 })).toEqual({
      tag: "Agent",
      label: "pi-tui transcript, pickers",
      tail: "3m 12s",
      isBad: false,
    });
    expect(noticeOf('Agent "probe" failed', { status: "failed" })).toMatchObject({ isBad: true, tail: "failed" });
  });

  it("calls a stopped command a Bash row reading stopped", () => {
    expect(noticeOf('Background command "npm test" completed', { status: "killed" })).toMatchObject({ tag: "Bash", label: "npm test", tail: "stopped" });
  });
});

describe("cutDiff", () => {
  it("recounts its last hunk so the cut diff still parses", () => {
    expect(cutDiff("@@ -1,3 +1,4 @@\n a\n-b\n+c\n+d\n e", 4)).toBe("@@ -1,2 +1,2 @@\n a\n-b\n+c");
  });
});

describe("summarize", () => {
  const out = (stdout: string) => ({ stdout, stderr: "", interrupted: false });

  it("leaves a leading cd out of a command's label", () => {
    expect(summarize("Bash", { command: "cd /repo/hooks; ls -la" }, out("a"), false)).toMatchObject({ tag: "Bash", label: "ls -la" });
  });

  it("counts a created file's lines as added, not its last newline", () => {
    const s = summarize(
      "Write",
      { file_path: "/repo/hooks/gap.tsx", content: "a\nb\nc\n" },
      { type: "create", filePath: "/repo/hooks/gap.tsx", content: "a\nb\nc\n", structuredPatch: [] },
      false,
    );
    expect(s.stat).toEqual({ added: 3, removed: 0 });
  });

  it("opens an asked question to each option with the picks marked", () => {
    const s = summarize(
      "AskUserQuestion",
      {
        questions: [
          { question: "Remove?", header: "Removal", multiSelect: false, options: [{ label: "Delete it", description: "Now." }, { label: "Keep" }] },
          { question: "Which?", header: "Parts", multiSelect: true, options: [{ label: "a" }, { label: "b" }] },
        ],
      },
      { answers: { "Remove?": "Delete it", "Which?": "b, other" }, annotations: { "Remove?": { notes: "backup" } } },
      false,
    );
    expect(s.label).toBe(`Removal ${glyph.metaSeparator} Parts`);
    const head = s.head.map((l) => l.text);
    expect(head).toContain(`  ${glyph.radioOn} Delete it ${glyph.metaSeparator} Now.`);
    expect(head).toContain(`  ${glyph.radioOff} Keep`);
    expect(head).toContain(`  ${glyph.checkOff} a`);
    expect(head).toContain(`  ${glyph.checkOn} b`);
    expect(s.body.map((l) => l.text)).toEqual(["Removal note: backup", "Parts: other"]);
  });
});
