import { render } from "ink-testing-library";
import { act } from "react";
import { Text } from "@host";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { click, hover, resetHost } from "../../host/testing.tsx";
import { glyph } from "../../tokens/glyph.ts";
import type { RenderInput } from "../feature.ts";
import { resetFiles } from "./images/files.ts";
import { UserRow, foldPromptsCommand, resetPrompts, tidyPrompts } from "./prompts.tsx";
import type { UserMessageProps } from "./props.ts";
import { setStoreFile, storeGet } from "./store.ts";

const long = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join("\n");
const five = "line 1\nline 2\nline 3\nline 4\nline 5";

const input = (text: string, kind = "composer", over: Partial<UserMessageProps> = {}, id = "prompt-1"): RenderInput<UserMessageProps> => ({
  surface: "terminal",
  component: "UserMessage",
  requestId: id,
  viewport: { columns: 80, rows: 40, isFullscreen: true },
  props: { text, origin: { kind }, isExpanded: false, ...over },
});

// Stands for the engine: draws the row's text as it receives it.
const stock = (next?: RenderInput<UserMessageProps>) => <Text>{`stock:${next?.props.text ?? "same"}`}</Text>;

const mounted: { unmount: () => void }[] = [];
const draw = (i: RenderInput<UserMessageProps>) => {
  const r = render(<UserRow input={i} props={i.props} stock={stock} />);
  mounted.push(r);
  return r;
};

// A row left mounted would redraw on the next test's state and record its handlers.
afterEach(() => mounted.splice(0).forEach((r) => r.unmount()));

// The frame's text lines with the prompt glyph and the padding before each dropped.
const lines = (frame: string | undefined) =>
  (frame ?? "")
    .split("\n")
    .map((l) => l.replace(glyph.prompt, "").trim())
    .filter(Boolean)
    .join("\n");

beforeEach(() => {
  resetHost();
  resetPrompts();
  resetFiles();
  setStoreFile(path.join(mkdtempSync(path.join(tmpdir(), "tidy-prompts-")), "store.json"));
});

const call = async (arg: string) => (await foldPromptsCommand.load()).call(arg);

describe("tidyPrompts", () => {
  it("fills UserMessage and adds /fold-prompts to the command list", () => {
    const f = tidyPrompts();
    expect(f.name).toBe("tidyPrompts");
    expect(f.fill).toHaveProperty(["render.UserMessage"]);
    expect(f.value?.["command.list"]?.([{ name: "x" }], {})).toEqual([{ name: "x" }, foldPromptsCommand]);
    expect(foldPromptsCommand).toMatchObject({ type: "local", name: "fold-prompts", argumentHint: "[all|none]" });
  });
});

describe("UserRow", () => {
  it("folds a long prompt to 5 lines and shows the hint under the pointer", async () => {
    const r = draw(input(long));
    const frame = lines(r.lastFrame());
    expect(frame).toBe(five);
    expect(frame).not.toContain("line 6");
    expect(frame).not.toContain("more lines");

    await act(async () => hover(0));
    expect(r.lastFrame()).toContain(`${glyph.promptFolded} 7 more lines`);
    await act(async () => hover(0, false));
    expect(r.lastFrame()).not.toContain("more lines");
  });

  it("unfolds on a click and folds again on the next", async () => {
    const r = draw(input(long));
    await act(async () => click(0));
    expect(r.lastFrame()).toContain("line 12");
    await act(async () => hover(0));
    expect(r.lastFrame()).toContain(`${glyph.promptOpen} fold`);
    await act(async () => click(0));
    expect(r.lastFrame()).not.toContain("line 12");
  });

  it("keeps each prompt's own choice by request id", async () => {
    const a = draw(input(long, "composer", {}, "a"));
    const b = draw(input(long, "composer", {}, "b"));
    await act(async () => click(0));
    // click(0) acts on the last render pass: the row `b` drew.
    expect(b.lastFrame()).toContain("line 12");
    expect(a.lastFrame()).not.toContain("line 12");
  });

  it("draws a short prompt padded, with nothing to click or hover", () => {
    const r = draw(input("hello"));
    expect(r.lastFrame()).toContain("hello");
    expect(() => click(0)).toThrow(/no clickable/);
    expect(() => hover(0)).toThrow(/no hoverable/);
  });

  it("leaves other origins, expanded rows and other surfaces to the engine", () => {
    expect(draw(input(long, "task-notification")).lastFrame()).toContain("stock:same");
    expect(draw(input(long, "composer", { isExpanded: true })).lastFrame()).toContain("stock:same");
    expect(draw({ ...input(long), surface: "desktop" }).lastFrame()).toContain("stock:same");
  });

  it("draws a bridge prompt as an own prompt", () => {
    expect(lines(draw(input(long, "bridge")).lastFrame())).toBe(five);
  });

  it("hands a task notification to the notice row, not the prompt row", () => {
    const i = input("Agent finished", "task-notification", { task: { id: "t1" } });
    expect(draw(i).lastFrame()).not.toContain(glyph.prompt);
  });

  it("draws a prompt without its paste tags", () => {
    const sent = '\n<pasted_content id="f8c4">\nhello\n</pasted_content id="f8c4">\n';
    expect(draw(input(sent)).lastFrame()).toContain("hello");
    expect(draw(input(sent)).lastFrame()).not.toContain("pasted_content");
    // ctrl+o hands the unwrapped text on to the engine's row.
    expect(draw(input(sent, "composer", { isExpanded: true })).lastFrame()).toContain("stock:hello");

    const folded = draw(input(`\n<pasted_content id="f8c4">\n${long}\n</pasted_content id="f8c4">\n`)).lastFrame();
    expect(lines(folded)).toBe(five);
  });
});

describe("/fold-prompts", () => {
  it("none unfolds every long prompt and saves the default", async () => {
    const reply = await call("none");
    expect(reply).toEqual({ type: "text", value: "Long prompts are unfolded." });
    expect(storeGet("isFoldedByDefault")).toBe(false);
    expect(draw(input(long)).lastFrame()).toContain("line 12");
  });

  it("all drops a row's own choice and folds again", async () => {
    const r = draw(input(long));
    await act(async () => click(0));
    expect(r.lastFrame()).toContain("line 12");
    await act(async () => {
      await call("all");
    });
    expect(r.lastFrame()).not.toContain("line 12");
    expect(storeGet("isFoldedByDefault")).toBe(true);
  });

  it("toggles without an argument", async () => {
    expect(await call("")).toMatchObject({ value: "Long prompts are unfolded." });
    expect(await call("")).toMatchObject({ value: "Long prompts are folded." });
  });

  it("reads the saved default on the first row", async () => {
    await call("none");
    resetPrompts();
    expect(draw(input(long)).lastFrame()).toContain("line 12");
  });
});
