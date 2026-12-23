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
import { MAX_RUN_ROWS, iconOf } from "./layout.ts";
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

// A row's rail: a branch, and the last closing the run.
const BRANCH = `${glyph.railBranch}${glyph.railStem} `;
const LAST = `${glyph.railLast}${glyph.railStem} `;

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
    /** Each press target's line, its texts joined. */
    lines: () => view.clickables().map((c) => c.texts.join("")),
    body: () => pass().find((x) => x.type === "Box" && x.props.backgroundColor === color.promptBackground),
    /** The box that draws the run's rail beside an open body. */
    rail: () => pass().find((x) => x.type === "Box" && x.props.borderLeft !== false && x.props.borderStyle === "single"),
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
  it("draws a folded run as one line: its fold arrow and how many calls it holds", () => {
    const v = mount(groupEl([BASH_A, READ, BASH_B, READ, EDIT]));
    expect(v.texts()).toEqual([glyph.toolRun, " ", "5 tool calls", " ", glyph.runFolded]);
    expect(v.text(glyph.runFolded)?.props.color).toBe(color.toolArrow);
    expect(v.text("5 tool calls")?.props.color).toBe(color.toolCount);
  });

  it("unfolds a run into a tree: a rail branching to one foldable row per call", () => {
    const v = mount(groupEl([BASH_A, READ, EDIT]));
    v.press("3 tool calls");
    expect(v.texts().slice(0, 5)).toEqual([glyph.toolRun, " ", "3 tool calls", " ", glyph.runOpen]);
    // Labels padded to the longest, outcomes right-aligned in eight cells after two spaces; a row with nothing to report ends at its label.
    expect(v.lines()).toEqual([
      `${glyph.toolRun} 3 tool calls ${glyph.runOpen}`,
      `${BRANCH}${iconOf("Bash")}Print theme colors`,
      `${BRANCH}${iconOf("Read")}hooks/register.tsx`,
      `${LAST}${iconOf("Edit")}hooks/summary.ts       +2 ${glyph.removed}1`,
    ]);
    expect(v.text(glyph.railBranch)?.props.color).toBe(color.toolRail);
    expect(v.text(glyph.railStem)?.props.color).toBe(color.toolRail);
    expect(v.text(iconOf("Bash"))?.props.color).toBe(color.toolIcon);
    expect(v.text("Print theme colors")?.props.color).toBe(color.toolLabel);
    expect(v.text("+2")?.props.color).toBe(color.statAdded);
    expect(v.text(`${glyph.removed}1`)?.props.color).toBe(color.statRemoved);
    expect(v.texts().some((t) => t.includes("one"))).toBe(false);
  });

  it("opens a row to its body, shaded as a sent prompt is, the rail running on beside it", () => {
    const v = mount(groupEl([BASH_A, READ, EDIT]));
    v.press("3 tool calls");
    v.press("Print theme colors");
    // Under the label, a cell of it the rail's.
    expect(v.body()?.props).toMatchObject({ backgroundColor: color.promptBackground, marginLeft: 4, paddingX: 1, paddingTop: 1, paddingBottom: 1, marginTop: 1, marginBottom: 1 });
    expect(v.rail()?.props).toMatchObject({ borderTop: false, borderBottom: false, borderRight: false, borderColor: color.toolRail });
    expect(v.texts()).toContain("$ cd ~/.tweakcc && node -e '");
    expect(v.texts()).toContain("five");
    expect(v.texts().some((t) => t.includes("Shell cwd"))).toBe(false);
    expect(v.texts().filter((t) => t === "3 tool calls")).toHaveLength(1);
  });

  it("ends the rail at the last row, so its body has none beside it", () => {
    const v = mount(groupEl([BASH_A, EDIT]));
    v.press("2 tool calls");
    v.press("hooks/summary.ts");
    expect(v.body()?.props).toMatchObject({ marginLeft: 5, marginBottom: 0 });
    expect(v.rail()).toBeUndefined();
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
    expect(v.lines()).toEqual([`${iconOf("Write")}hooks/gap.tsx     +3 ${glyph.removed}0`]);
    v.press("hooks/gap.tsx");
    expect(v.texts()).toEqual(expect.arrayContaining(["1 a", "2 b", "3 c"]));
  });

  it("draws a run of one call as that call's row, with no rail, open in one press", () => {
    const v = mount(groupEl([BASH_B]));
    expect(v.lines()).toEqual([`${iconOf("Bash")}sed -i '' 's/a/b/' f.mjs`]);
    v.press("sed -i");
    expect(v.body()?.props.marginLeft).toBe(2);
    expect(v.texts()).toContain("patched");
  });

  it("names on a run's header, open or folded, how many calls failed, were stopped or are running", () => {
    const running = { ...BASH_B, isRunning: true, output: undefined };
    const described = { ...BASH_A, tool_use_id: "a2", isRunning: true, output: undefined };
    const v = mount(groupEl([READ, running, described]));
    expect(v.texts()).toEqual([glyph.toolRun, " ", "3 tool calls", "  ", "2 running", " ", glyph.runFolded]);
    expect(v.text("2 running")?.props.color).toBe(color.toolRunning);
    // A clean run names nothing but its count.
    expect(mount(groupEl([READ, BASH_A], { isActive: true })).texts()).toEqual([glyph.toolRun, " ", "2 tool calls", " ", glyph.runFolded]);

    const failed = { ...BASH_B, tool_use_id: "f", isErrored: true, output: "Exit code 2\nnope" };
    const stopped = { ...READ, tool_use_id: "s", isInterrupted: true };
    const mixed = mount(groupEl([failed, stopped, running], { isCallsOnly: false }, "g-mixed"));
    expect(mixed.texts()).toEqual([glyph.toolRun, " ", "3 tool calls", "  ", "1 failed", ` ${glyph.runSummarySeparator} `, "1 interrupted", ` ${glyph.runSummarySeparator} `, "1 running", " ", glyph.runFolded]);
    expect(mixed.text("1 failed")?.props.color).toBe(color.toolError);
    expect(mixed.text(` ${glyph.runSummarySeparator} `)?.props.color).toBe(color.toolUnit);
    mixed.press("3 tool calls");
    expect(mixed.texts().slice(0, 5)).toEqual([glyph.toolRun, " ", "3 tool calls", "  ", "1 failed"]);
    expect(mixed.texts().slice(9, 11)).toEqual([" ", glyph.runOpen]);
  });

  it("marks a live row: its label bright, its rail in the rail color", () => {
    const running = { ...BASH_A, tool_use_id: "live", isRunning: true, output: undefined };
    const v = mount(groupEl([READ, running], {}, "g-live"));
    v.press("2 tool calls");
    expect(v.lines()[2]).toBe(`${LAST}${iconOf("Bash")}Print theme colors   running`);
    const stems = lastTree().filter((x) => x.type === "Text" && x.text === glyph.railStem);
    expect(stems.map((x) => x.props.color)).toEqual([color.toolRail, color.toolRail]);
    expect(v.text("Print theme colors")?.props.color).toBe(color.toolLabelLit);
    expect(v.text("running")?.props.color).toBe(color.toolRunning);
  });

  it("cuts labels, never the outcome, to fit the window", () => {
    const props = { calls: [READ, EDIT] as ToolGroupProps["calls"], isActive: false, isExpanded: false, isCallsOnly: true };
    const v = mount(<ToolGroupFill input={inputOf("ToolGroup", props, "g-cut", 32)} props={props} stock={stock} />);
    v.press("2 tool calls");
    expect(v.lines().slice(1)).toEqual([
      `${BRANCH}${iconOf("Read")}hooks/register${glyph.ellipsis}`,
      `${LAST}${iconOf("Edit")}hooks/summary.${glyph.ellipsis}     +2 ${glyph.removed}1`,
    ]);
  });

  it("asks the engine for its own rows for a run it does not own", () => {
    const mixed = mount(groupEl([BASH_A], { isCallsOnly: false }));
    expect(mixed.texts()).toEqual([glyph.toolRun, " ", "1 tool call", " ", glyph.runFolded]);
    mixed.press("1 tool call");
    expect(mixed.texts().some((t) => t.startsWith("stock:"))).toBe(true);
    // A lone call that errored keeps the engine's row, with no header.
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

  it("lights the header's arrow and a row's label under the pointer", () => {
    const v = mount(groupEl([BASH_A, READ]));
    v.hover(0);
    expect(v.text(glyph.runFolded)?.props.color).toBe(color.toolLabelLit);
    expect(v.text("2 tool calls")?.props.color).toBe(color.toolCount);
    v.hover(0, false);
    expect(v.text(glyph.runFolded)?.props.color).toBe(color.toolArrow);

    v.press("2 tool calls");
    v.hover(1);
    expect(v.text("Print theme colors")?.props.color).toBe(color.toolLabelLit);
    expect(v.text("hooks/register.tsx")?.props.color).toBe(color.toolLabel);
    expect(v.text(iconOf("Bash"))?.props.color).toBe(color.toolIcon);
  });

  it("shows the latest 12 rows of a long run, with chips on the rail that page through the rest", () => {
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
    expect(v.lines()[1]).toBe(`${BRANCH}${glyph.pageUp} 18 earlier`);
    expect(v.text(`${glyph.pageUp} 18 earlier`)?.props.color).toBe(color.toolUnit);
    expect(v.lines().at(-1)?.startsWith(LAST)).toBe(true);
    expect(v.texts().some((t) => t.startsWith(glyph.pageDown))).toBe(false);

    v.press("earlier");
    expect(shown()[0]).toBe("Step 6");
    expect(v.texts()).toContain(`${glyph.pageUp} 6 earlier`);
    // The last row shown leaves the rail's end to the chip below it.
    expect(v.lines().at(-2)?.startsWith(BRANCH)).toBe(true);
    expect(v.lines().at(-1)).toBe(`${LAST}${glyph.pageDown} 12 more`);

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
    expect(v.lines()[0]).toContain("Removal");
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
    v.press("sed -i");
    expect(v.texts().some((t) => /more line|fold/.test(t))).toBe(false);
  });

  it("cuts its lines to the panel width from the viewport", () => {
    const wide = { ...BASH_LONG, tool_use_id: "w", output: out("a".repeat(100)) };
    const v = mount(groupEl([wide]));
    v.press("Count to thirty");
    // From 80 columns, the panel's text is 72 cells wide.
    expect(v.texts()).toEqual(expect.arrayContaining(["a".repeat(74), "a".repeat(26)]));
  });
});

describe("ToolUse and ToolResult", () => {
  it("draws a call on its own as a line, and open, its result draws the body", () => {
    const row = mount(useEl(READ));
    const result = mount(resultEl(READ));
    expect(row.lines()).toEqual([`${iconOf("Read")}hooks/register.tsx`]);
    expect(result.texts()).toEqual([]);

    row.press("hooks/register.tsx");
    expect(result.texts()[0]).toBe("/repo/hooks/register.tsx");
    expect(result.texts()).toEqual(expect.arrayContaining(["x", "y", "z"]));
    expect(result.body()?.props).toMatchObject({ marginLeft: 2, marginTop: 1, marginBottom: 0 });
  });

  it("draws a running call's row with its mark and `running`, not the engine's row", () => {
    const running = { ...BASH_B, tool_use_id: "solo-live", isRunning: true, output: undefined };
    const v = mount(useEl(running));
    expect(v.lines()).toEqual([`${iconOf("Bash")}sed -i '' 's/a/b/' f.mjs   running`]);
    expect(v.texts().some((t) => t.startsWith("stock"))).toBe(false);
  });

  it("draws a failed call's outcome in the error color, its label bold and bright", () => {
    const failed = { ...BASH_B, tool_use_id: "solo-failed", isErrored: true, output: "Exit code 127\nsed: command not found" };
    const v = mount(useEl(failed));
    expect(v.lines()).toEqual([`${iconOf("Bash")}sed -i '' 's/a/b/' f.mjs  exit 127`]);
    expect(v.text("sed -i '' 's/a/b/' f.mjs")?.props).toMatchObject({ color: color.toolLabelLit, bold: true });
    expect(v.text("exit 127")?.props.color).toBe(color.toolError);
    const read = mount(useEl({ ...READ, tool_use_id: "rf", isErrored: true, output: "File does not exist." }));
    expect(read.texts()).toContain("failed");
    const stopped = mount(useEl({ ...READ, tool_use_id: "ri", isInterrupted: true }));
    expect(stopped.texts()).toEqual(expect.arrayContaining(["interrupted"]));
  });

  it("names a tool with no icon of its own before its label", () => {
    const mcp = { tool_use_id: "x", tool: "mcp__context7__resolve-library-id", input: { libraryName: "ink" }, ...done, output: "ok" };
    const v = mount(useEl(mcp));
    expect(v.lines()[0]).toMatch(new RegExp(`^${iconOf("resolve")}resolve ${glyph.runLabelSeparator} `));
  });

  it("leaves an expanded row it did not unfold to the engine", () => {
    expect(mount(useEl(READ, { isExpanded: true })).texts()).toEqual(["stock"]);
    expect(mount(resultEl(READ, { isExpanded: true })).texts()).toEqual(["stock"]);
  });

  it("draws the rows of a run that keeps the engine's rows on the run's rail, closing it at the last", () => {
    const failed = { ...READ, isErrored: true, output: "File does not exist." };
    const run = mount(groupEl([BASH_A, failed], { isCallsOnly: false }));
    run.press("2 tool calls");
    const first = mount(useEl(BASH_A, { isExpanded: true }));
    const last = mount(useEl(failed, { isExpanded: true }));
    expect(first.lines()[0]).toBe(`${BRANCH}${iconOf("Bash")}Print theme colors`);
    expect(last.lines()[0]).toBe(`${LAST}${iconOf("Read")}hooks/register.tsx    failed`);
    first.press("Print theme colors");
    last.press("hooks/register.tsx");
    expect(first.body()?.props).toMatchObject({ marginLeft: 4, marginTop: 1, marginBottom: 1 });
    expect(first.rail()).toBeDefined();
    expect(last.body()?.props).toMatchObject({ marginLeft: 5, marginTop: 1, marginBottom: 0 });
    expect(last.rail()).toBeUndefined();
  });

  it("leaves the rail's end to a task notice when a run keeps the engine's rows for one", () => {
    const run = mount(groupEl([BASH_A, READ], { isCallsOnly: false }, "g-notice"));
    run.press("2 tool calls");
    expect(mount(useEl(READ, { isExpanded: true })).lines()[0]?.startsWith(BRANCH)).toBe(true);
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

  it("draws a finished agent as the row closing its run's rail: icon, description, and run time", () => {
    const v = mount(noticeEl(messageProps('Agent "pi-tui transcript, pickers" finished', { id: "x", status: "completed", durationMs: 192_000 })));
    expect(v.texts().join("")).toBe(`${LAST}${iconOf("Agent")}pi-tui transcript, pickers    3m 12s`);
    expect(v.text("pi-tui transcript, pickers")?.props.color).toBe(color.toolLabel);
    expect(v.text("3m 12s")?.props.color).toBe(color.toolNumber);
  });

  it("draws a failed or stopped task as a failed call is", () => {
    const v = mount(noticeEl(messageProps('Agent "probe" failed', { id: "x", status: "failed" })));
    expect(v.text("probe")?.props).toMatchObject({ color: color.toolLabelLit, bold: true });
    expect(v.text("failed")?.props.color).toBe(color.toolError);
    const killed = mount(noticeEl(messageProps('Agent "probe" stopped', { id: "x", status: "killed" })));
    expect(killed.text("stopped")?.props.color).toBe(color.toolError);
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
