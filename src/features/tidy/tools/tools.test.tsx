import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanup, render } from "ink-testing-library";
import { act, cloneElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Text } from "@host";
import { click, hover, lastTree, resetHost } from "../../../host/testing.tsx";
import { color } from "../../../tokens/color.ts";
import { glyph } from "../../../tokens/glyph.ts";
import type { RenderInput, RenderProps } from "../../feature.ts";
import type { UserMessageProps } from "../props.ts";
import { forgetFade } from "./fade.ts";
import { tidyTools, type ToolGroupProps, type ToolProgressProps, type ToolResultProps, type ToolUseProps } from "./index.tsx";
import { MAX_RUN_ROWS, RUN_ICON, iconOf } from "./layout.ts";
import { NoticeRow, isNotice } from "./notice.tsx";
import { isBodyOpen, isOpen, isRowOpen, runStart } from "./state.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fills = tidyTools().fill as Record<string, (props: RenderProps<any>) => ReactElement>;

type TestCall = { tool_use_id: string; tool: string; input: unknown; output?: unknown; isRunning: boolean; isErrored: boolean; isInterrupted: boolean };

const out = (stdout: string) => ({ stdout, stderr: "", interrupted: false });
const done = { isRunning: false, isErrored: false, isInterrupted: false } as const;

const BASH_A: TestCall = {
  tool_use_id: "a",
  tool: "Bash",
  input: { command: "cd ~/.tweakcc && node -e '\nconst c=1;\nconsole.log(c)'", description: "Print theme colors" },
  ...done,
  output: out("one\ntwo\nthree\nfour\nfive\nShell cwd was reset to /x"),
};
const BASH_B: TestCall = {
  tool_use_id: "b",
  tool: "Bash",
  input: { command: "cd ~/.tweakcc && sed -i '' 's/a/b/' f.mjs" },
  ...done,
  output: out("patched"),
};
const READ: TestCall = {
  tool_use_id: "r",
  tool: "Read",
  input: { file_path: "/repo/hooks/register.tsx" },
  ...done,
  output: { type: "text", file: { filePath: "/repo/hooks/register.tsx", content: "x\ny\nz", numLines: 3 } },
};
const EDIT: TestCall = {
  tool_use_id: "e",
  tool: "Edit",
  input: { file_path: "/repo/hooks/summary.ts", old_string: "a", new_string: "b" },
  ...done,
  output: { filePath: "/repo/hooks/summary.ts", structuredPatch: [{ lines: [" keep", "-old line", "+new line", "+another"] }] },
};

type Calls = ReadonlyArray<TestCall>;

const stock = (next?: RenderInput) => <Text>{next ? `stock:${JSON.stringify(next.props)}` : "stock"}</Text>;

const inputOf = <P,>(component: string, props: P, requestId: string, columns = 80): RenderInput<P> => ({
  surface: "terminal",
  component,
  requestId,
  viewport: { columns, rows: 24, isFullscreen: false },
  props,
});

const groupEl = (calls: Calls, extra: Partial<ToolGroupProps> = {}, requestId = "g1") => {
  const props = { calls: calls as ToolGroupProps["calls"], isActive: false, isExpanded: false, isCallsOnly: true, ...extra };
  return <ToolGroupFill input={inputOf("ToolGroup", props, requestId)} props={props} stock={stock} />;
};
const ToolGroupFill = (p: RenderProps<ToolGroupProps>) => fills["render.ToolGroup"]!(p);
const ToolUseFill = (p: RenderProps<ToolUseProps>) => fills["render.ToolUse"]!(p);
const ToolResultFill = (p: RenderProps<ToolResultProps>) => fills["render.ToolResult"]!(p);
const ToolProgressFill = (p: RenderProps<ToolProgressProps>) => fills["render.ToolProgress"]!(p);

const useEl = (call: TestCall, extra: Partial<ToolUseProps> = {}, columns = 80) => {
  const props = { ...call, ...extra } as ToolUseProps;
  return <ToolUseFill input={inputOf("ToolUse", props, call.tool_use_id, columns)} props={props} stock={stock} />;
};
const resultEl = (call: { tool_use_id: string; tool: string; output?: unknown }, extra: Partial<ToolResultProps> = {}) => {
  const props = { tool_use_id: call.tool_use_id, tool: call.tool, output: call.output, isErrored: false, ...extra };
  return <ToolResultFill input={inputOf("ToolResult", props, call.tool_use_id)} props={props} stock={stock} />;
};

/**
 * A mounted element. The host fake records every render into shared lists, so
 * each read first re-renders this element from its root: that makes its pass
 * the last one, which `click` and `hover` act on.
 */
const mount = (el: ReactElement) => {
  const r = render(el);
  const pass = () => {
    act(() => r.rerender(cloneElement(el)));
    return lastTree();
  };
  const view = {
    r,
    /** Every Text drawn in the last pass, in order. */
    texts: () => pass().filter((x) => x.type === "Text" && x.text !== undefined).map((x) => x.text as string),
    /** The Text drawn with exactly this string. */
    text: (text: string) => pass().find((x) => x.type === "Text" && x.text === text),
    /** Each clickable box in order, with the texts drawn inside it. */
    clickables: () => {
      const tree = pass();
      const found: { index: number; texts: string[] }[] = [];
      tree.forEach((x, i) => {
        if (x.type !== "Box" || !x.props.onClick) return;
        const texts: string[] = [];
        for (const y of tree.slice(i + 1)) {
          if (y.depth <= x.depth) break;
          if (y.type === "Text" && y.text !== undefined) texts.push(y.text);
        }
        found.push({ index: found.length, texts });
      });
      return found;
    },
    /** Clicks the first clickable box that draws `text`. */
    press: (text: string) => {
      const target = view.clickables().find((c) => c.texts.some((t) => t.includes(text)));
      if (!target) throw new Error(`no clickable box with ${text}`);
      act(() => click(target.index));
    },
    /** Moves the pointer into or out of the hoverable box at `index`. */
    hover: (index: number, inside = true) => {
      pass();
      act(() => hover(index, inside));
    },
    body: () => pass().find((x) => x.type === "Box" && x.props.backgroundColor === color.promptBackground),
    chip: () => pass().find((x) => x.type === "Box" && x.props.position === "absolute"),
  };
  return view;
};

let configDir: string;

beforeEach(() => {
  cleanup();
  resetHost();
  for (const f of [isOpen, isRowOpen, isBodyOpen, runStart]) f.reset();
  // A config with no custom theme, so the fade is the fallback.
  configDir = mkdtempSync(join(tmpdir(), "tidy-tools-"));
  writeFileSync(join(configDir, "settings.json"), "{}");
  process.env.CLAUDE_CONFIG_DIR = configDir;
  forgetFade();
});

afterEach(() => {
  delete process.env.CLAUDE_CONFIG_DIR;
  forgetFade();
});

describe("ToolGroup", () => {
  it("draws a folded run as one dim line counting its calls", () => {
    const v = mount(groupEl([BASH_A, READ, BASH_B, READ, EDIT]));
    expect(v.texts()).toEqual([RUN_ICON, "5 tool calls", ` ${glyph.runFolded}`]);
    expect(v.text(RUN_ICON)?.props.color).toBe(color.foldDim);
  });

  it("unfolds a run into one foldable row per call", () => {
    const v = mount(groupEl([BASH_A, READ, EDIT]));
    v.press("3 tool calls");
    const open = v.texts();
    expect(open.filter((t) => t === RUN_ICON)).toHaveLength(1);
    expect(open).toContain(` ${glyph.runOpen}`);
    expect(open).toContain(iconOf("Bash"));
    expect(open).toContain(iconOf("Read"));
    expect(open).toContain("Print theme colors");
    expect(open).toContain("hooks/register.tsx");
    expect(open).toContain("hooks/summary.ts");
    expect(open).toContain("+2");
    expect(open).toContain(`${glyph.removed}1`);
    expect(v.text("+2")?.props.color).toBe(color.statAdded);
    expect(v.text(`${glyph.removed}1`)?.props.color).toBe(color.statRemoved);
    expect(open.some((t) => t.includes("one"))).toBe(false);
    // Each row's chip takes a cell of the indent.
    const chips = lastTree().filter((x) => x.type === "Box" && x.props.onClick && x.props.paddingLeft === 1);
    expect(chips).toHaveLength(3);
  });

  it("opens a row to its body, shaded as a sent prompt is", () => {
    const v = mount(groupEl([BASH_A, READ, EDIT]));
    v.press("3 tool calls");
    v.press("Print theme colors");
    expect(v.body()?.props).toMatchObject({ backgroundColor: color.promptBackground, marginLeft: 4, paddingX: 1, paddingTop: 1, paddingBottom: 1, marginTop: 1, marginBottom: 1 });
    expect(v.texts()).toContain("$ cd ~/.tweakcc && node -e '");
    expect(v.texts()).toContain("five");
    expect(v.texts().some((t) => t.includes("Shell cwd"))).toBe(false);
    expect(v.texts().filter((t) => t === RUN_ICON)).toHaveLength(1);
  });

  it("opens an edit to its diff, added and removed lines tinted", () => {
    const v = mount(groupEl([EDIT, READ]));
    v.press("2 tool calls");
    v.press("hooks/summary.ts");
    expect(v.text("-old line")?.props.color).toBe(color.toolError);
    expect(v.text("+new line")?.props.color).toBe(color.statAdded);
  });

  it("numbers a new file's code from 1", () => {
    const write: TestCall = {
      tool_use_id: "w",
      tool: "Write",
      input: { file_path: "/repo/hooks/gap.tsx", content: "a\nb\nc\n" },
      ...done,
      output: { type: "create", filePath: "/repo/hooks/gap.tsx", content: "a\nb\nc\n", structuredPatch: [] },
    };
    const v = mount(groupEl([write]));
    expect(v.texts().slice(0, 3)).toEqual([iconOf("Write"), "Write  ", "hooks/gap.tsx"]);
    v.press("hooks/gap.tsx");
    expect(v.texts()).toEqual(expect.arrayContaining(["1 a", "2 b", "3 c"]));
  });

  it("draws a run of one call as that call's row, open in one press", () => {
    const v = mount(groupEl([BASH_B]));
    expect(v.texts()).toEqual([iconOf("Bash"), "Bash  ", "sed -i '' 's/a/b/' f.mjs"]);
    v.press("Bash");
    expect(v.body()).toBeDefined();
    expect(v.texts()).toContain("patched");
  });

  it("names the latest running call under a folded run", () => {
    const running = { ...BASH_B, isRunning: true, output: undefined };
    const described = { ...BASH_A, tool_use_id: "a2", isRunning: true, output: undefined };
    const v = mount(groupEl([READ, running, described]));
    expect(v.texts()).toEqual([
      RUN_ICON,
      "3 tool calls",
      ` ${glyph.runFolded}`,
      `${glyph.branch} `,
      iconOf("Bash"),
      "Bash  ",
      "Print theme colors",
      `  ${glyph.ellipsis.padStart(8)}`,
    ]);
    expect(mount(groupEl([READ, BASH_A])).texts()).toEqual([RUN_ICON, "2 tool calls", ` ${glyph.runFolded}`]);
    // The live run keeps naming its last call between calls.
    expect(mount(groupEl([READ, BASH_A], { isActive: true })).texts()).toContain("Print theme colors");
  });

  it("opens the call named under a folded run to its body, the same open state as its row", () => {
    const running = { ...BASH_A, tool_use_id: "live", isRunning: true, output: undefined };
    const v = mount(groupEl([READ, running], {}, "g-live"));
    expect(v.body()).toBeUndefined();
    v.press("Print theme colors");
    // The body sits under the call's tag: its icon is 2 cells in, after the 2-cell branch.
    expect(v.body()?.props).toMatchObject({ backgroundColor: color.promptBackground, marginLeft: 6, marginBottom: 0 });
    expect(v.texts()).toContain("$ cd ~/.tweakcc && node -e '");
    expect(v.texts().filter((t) => t === "2 tool calls")).toHaveLength(1);
    // Unfolded, the call's row is already open; folded again, the line is too.
    v.press("2 tool calls");
    expect(v.body()?.props.marginLeft).toBe(4);
    v.press("2 tool calls");
    expect(v.body()?.props.marginLeft).toBe(6);
    v.press("Print theme colors");
    expect(v.body()).toBeUndefined();
  });

  it("asks the engine for its own rows for a run it does not own", () => {
    const mixed = mount(groupEl([BASH_A], { isCallsOnly: false }));
    expect(mixed.texts()).toEqual([RUN_ICON, "1 tool call", ` ${glyph.runFolded}`]);
    mixed.press("1 tool call");
    expect(mixed.texts().some((t) => t.startsWith("stock:"))).toBe(true);
    expect(lastTree().find((x) => x.type === "Box" && x.props.paddingLeft === 2)).toBeDefined();
    // A lone call that errored keeps the engine's row, with no run line.
    const bad = mount(groupEl([{ ...BASH_A, isErrored: true }], { isCallsOnly: false }));
    expect(bad.texts()).toHaveLength(1);
    expect(bad.texts()[0]).toMatch(/^stock:/);
  });

  it("leaves other surfaces and expanded runs to the engine", () => {
    const props = { calls: [BASH_A, READ] as ToolGroupProps["calls"], isActive: false, isExpanded: true, isCallsOnly: true };
    expect(mount(<ToolGroupFill input={inputOf("ToolGroup", props, "g")} props={props} stock={stock} />).texts()).toEqual(["stock"]);
    const input = { ...inputOf("ToolGroup", { ...props, isExpanded: false }, "g"), surface: "desktop" };
    expect(mount(<ToolGroupFill input={input} props={{ ...props, isExpanded: false }} stock={stock} />).texts()).toEqual(["stock"]);
  });

  it("brightens a fold line's dim runs under the pointer", () => {
    const v = mount(groupEl([BASH_A, READ]));
    expect(v.text(RUN_ICON)?.props.color).toBe(color.foldDim);
    act(() => hover(0));
        expect(v.text(RUN_ICON)?.props.color).toBeUndefined();
    act(() => hover(0, false));
        expect(v.text(RUN_ICON)?.props.color).toBe(color.foldDim);
  });

  it("shows the latest 12 rows of a long run, with chips that page through the rest", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      tool_use_id: `m${i}`,
      tool: "Bash",
      input: { command: `echo ${i}`, description: `Step ${i}` },
      ...done,
      output: out(String(i)),
    }));
    const v = mount(groupEl(many));
    v.press("30 tool calls");
    const shown = () => v.texts().filter((t) => t.startsWith("Step "));
    expect(shown()).toEqual(Array.from({ length: MAX_RUN_ROWS }, (_, i) => `Step ${18 + i}`));
    expect(v.texts()).toContain(`${glyph.pageUp} 18 earlier`);
    expect(v.texts().some((t) => t.startsWith(glyph.pageDown))).toBe(false);

    v.press("earlier");
    expect(shown()[0]).toBe("Step 6");
    expect(v.texts()).toContain(`${glyph.pageUp} 6 earlier`);
    expect(v.texts()).toContain(`${glyph.pageDown} 12 more`);

    v.press("earlier");
    expect(shown()[0]).toBe("Step 0");
    expect(v.texts().some((t) => t.startsWith(glyph.pageUp))).toBe(false);
    expect(v.texts()).toContain(`${glyph.pageDown} 18 more`);

    v.press("more");
    v.press("more");
    expect(shown()[0]).toBe("Step 18");
  });

  it("opens an asked question to each option, the picks marked", () => {
    const ask: TestCall = {
      tool_use_id: "q",
      tool: "AskUserQuestion",
      input: {
        questions: [
          {
            question: "How should the stats mod be removed?",
            header: "Removal",
            multiSelect: false,
            options: [
              { label: "Delete it", description: "Delete mods/stats." },
              { label: "Move to disabled", description: "Move it to mods/disabled/stats." },
            ],
          },
        ],
      },
      ...done,
      output: { answers: { "How should the stats mod be removed?": "Delete it" } },
    };
    const v = mount(groupEl([ask]));
    expect(v.texts()).toContain("Removal");
    v.press("Removal");
    expect(v.text(`  ${glyph.radioOn} Delete it ${glyph.metaSeparator} Delete mods/stats.`)?.props.color).toBe(color.statAdded);
    expect(v.text(`  ${glyph.radioOff} Move to disabled ${glyph.metaSeparator} Move it to mods/disabled/stats.`)?.props.color).toBe(color.foldDim);
  });
});

describe("long bodies", () => {
  const nums = (n: number) => Array.from({ length: n }, (_, i) => `n${i + 1}`);
  const BASH_LONG = {
    tool_use_id: "l",
    tool: "Bash",
    input: { command: "seq 30", description: "Count to thirty" },
    ...done,
    output: out(nums(30).join("\n")),
  };

  it("folds to the input alone, with a chip counting the hidden output, until clicked", () => {
    const v = mount(groupEl([BASH_LONG]));
    v.press("Count to thirty");
    const rule = (t: string) => t.length > 0 && t === glyph.rule.repeat(t.length);
    expect(v.texts()).not.toContain("n1");
    expect(v.texts().some(rule)).toBe(false);
    expect(v.texts()).toContain(` ${glyph.runFolded} 30 more lines `);

    // The panel takes the click.
    v.press("more lines");
    expect(isBodyOpen.get("l")).toBe(true);
    expect(v.texts()).toContain("n30");
    expect(v.texts().some(rule)).toBe(true);
    expect(v.texts()).toContain(` ${glyph.runOpen} fold `);

    v.press("n30");
    expect(v.texts()).not.toContain("n1");
  });

  it("shows the open chip only under the pointer", () => {
    const v = mount(groupEl([BASH_LONG]));
    v.press("Count to thirty");
    expect(v.chip()?.props.display).toBe("flex");
    v.press("more lines");
    expect(v.chip()?.props.display).toBe("none");
    // The panel is the second hoverable box, after the row's own chip.
    v.hover(1);
    expect(v.chip()?.props.display).toBe("flex");
    v.hover(1, false);
    expect(v.chip()?.props.display).toBe("none");
  });

  it("folds a long command to its first 12 lines, the last 3 fading", () => {
    const command = Array.from({ length: 23 }, (_, i) => `echo c${i + 1}`).join("\n");
    const v = mount(groupEl([{ ...BASH_LONG, tool_use_id: "lc", input: { command, description: "Echo" } }]));
    v.press("Echo");
    const texts = v.texts();
    expect(texts).toContain("  echo c12");
    expect(texts).not.toContain("n1");
    expect(v.text("  echo c9")?.props.color).toBeUndefined();
    expect(v.text("  echo c10")?.props).toMatchObject({ color: color.foldDim });
    expect(v.text("  echo c11")?.props).toMatchObject({ color: color.foldHint });
    expect(v.text("  echo c12")?.props).toMatchObject({ color: color.foldHint, dimColor: true });
  });

  it("has nothing to fold in a short output", () => {
    const v = mount(groupEl([BASH_B]));
    v.press("Bash");
    expect(v.texts().some((t) => /more line|fold/.test(t))).toBe(false);
  });

  it("cuts its lines to the panel width from the viewport", () => {
    const wide = { ...BASH_LONG, tool_use_id: "w", output: out("a".repeat(100)) };
    const v = mount(groupEl([wide]));
    v.press("Count to thirty");
    // From 80 columns, the panel's text is 74 cells wide.
    expect(v.texts()).toEqual(expect.arrayContaining(["a".repeat(74), "a".repeat(26)]));
  });
});

describe("ToolUse and ToolResult", () => {
  it("draws a call on its own as a line, and open, its result draws the body", () => {
    const row = mount(useEl(READ));
    const result = mount(resultEl(READ));
    expect(row.texts()).toEqual([iconOf("Read"), "Read  ", "hooks/register.tsx"]);
    expect(result.texts()).toEqual([]);

    row.press("Read");
    expect(result.texts()[0]).toBe("/repo/hooks/register.tsx");
    expect(result.texts()).toEqual(expect.arrayContaining(["x", "y", "z"]));
    expect(result.body()?.props).toMatchObject({ marginLeft: 2, marginTop: 1, marginBottom: 0 });
  });

  it("draws a running call's folded line with an ellipsis, not the engine's row", () => {
    const running = { ...BASH_B, isRunning: true, output: undefined };
    const v = mount(useEl(running));
    expect(v.texts()).toContain(`  ${glyph.ellipsis.padStart(8)}`);
    expect(v.texts().some((t) => t.startsWith("stock"))).toBe(false);
  });

  it("leaves an expanded row it did not unfold to the engine", () => {
    expect(mount(useEl(READ, { isExpanded: true })).texts()).toEqual(["stock"]);
    expect(mount(resultEl(READ, { isExpanded: true })).texts()).toEqual(["stock"]);
  });

  it("draws the rows of a run that keeps the engine's rows as that run's rows, a line under all but the last body", () => {
    const run = mount(groupEl([BASH_A, READ], { isCallsOnly: false }));
    run.press("2 tool calls");
    const first = mount(useEl(BASH_A, { isExpanded: true }));
    const last = mount(useEl(READ, { isExpanded: true }));
    expect(first.texts()[0]).toBe(iconOf("Bash"));
    first.press("Print theme colors");
    last.press("Read");
    expect(first.body()?.props).toMatchObject({ marginTop: 1, marginBottom: 1 });
    expect(last.body()?.props).toMatchObject({ marginTop: 1, marginBottom: 0 });
  });
});

describe("ToolProgress", () => {
  it("drops the background hint and draws everything else as is", () => {
    const hint = { kind: "background_hint", hint: "(ctrl+b to run in background)" };
    const v = mount(<ToolProgressFill input={inputOf("ToolProgress", hint, "p")} props={hint} stock={stock} />);
    expect(v.texts()).toEqual([`stock:${JSON.stringify({ kind: "background_hint", hint: "" })}`]);
    const other = { kind: "output", hint: "keep" };
    expect(mount(<ToolProgressFill input={inputOf("ToolProgress", other, "p")} props={other} stock={stock} />).texts()).toEqual(["stock"]);
  });
});

describe("NoticeRow", () => {
  const messageProps = (text: string, task: UserMessageProps["task"], extra: Partial<UserMessageProps> = {}): UserMessageProps => ({
    text,
    origin: { kind: "task-notification" },
    isExpanded: false,
    task,
    ...extra,
  });
  const noticeEl = (props: UserMessageProps) => (
    <NoticeRowFill input={inputOf("UserMessage", props, "n1")} props={props} stock={stock} />
  );
  const NoticeRowFill = (p: RenderProps<UserMessageProps>) => NoticeRow(p);

  it("draws a finished agent as a row: icon, tag, description dim, and run time", () => {
    const v = mount(noticeEl(messageProps('Agent "pi-tui transcript, pickers" finished', { id: "x", status: "completed", durationMs: 192_000 })));
    expect(v.texts()).toEqual([iconOf("Agent"), "Agent  ", "pi-tui transcript, pickers", `  ${"3m 12s".padStart(8)}`]);
    expect(v.text("pi-tui transcript, pickers")?.props.color).toBe(color.foldDim);
  });

  it("draws a failed task as an errored call is", () => {
    const v = mount(noticeEl(messageProps('Agent "probe" failed', { id: "x", status: "failed" })));
    expect(v.text("probe")?.props.color).toBe(color.toolError);
  });

  it("is a notice only on the terminal, collapsed, for a task notification with a task", () => {
    const props = messageProps("t", { id: "x" });
    const input = inputOf("UserMessage", props, "n1");
    expect(isNotice(input)).toBe(true);
    expect(isNotice({ ...input, surface: "desktop" })).toBe(false);
    expect(isNotice({ ...input, props: { ...props, isExpanded: true } })).toBe(false);
    expect(isNotice({ ...input, props: { ...props, origin: { kind: "composer" } } })).toBe(false);
    expect(isNotice({ ...input, props: { ...props, task: undefined } })).toBe(false);
  });
});
