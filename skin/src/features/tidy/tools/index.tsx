// Tool calls folded to one line each. A run of calls is a tree: a header that
// counts its calls and names any that failed or are running, a press target
// that unfolds it into one foldable row per call, hung off a rail from the
// header's fold arrow. A call on its own is its row, open to the call's input
// and output. A run longer than `MAX_RUN_ROWS` shows a window of its rows.
import { Box } from "@host";
import type { ReactNode } from "react";
import { glyph } from "../../../tokens/glyph.ts";
import type { BundleFeature, RenderProps } from "../../feature.ts";
import { RowBody } from "./body.tsx";
import { fadeOf } from "./fade.ts";
import { MAX_RUN_ROWS, keep, movedStart, windowOf } from "./layout.ts";
import { FoldLine, chipSegs, columnsOf, headerSegs, leadOf, rowSegs, rowTextOf, type Columns, type Flags, type Rail } from "./row.tsx";
import { isOpen, isRowOpen, runStart } from "./state.ts";
import { summarize, type Summary } from "./summary.ts";

type Call = Flags & {
  tool_use_id?: string;
  tool: string;
  input: unknown;
  output?: unknown;
};

export type ToolGroupProps = { calls: Call[]; isActive: boolean; isExpanded: boolean; isCallsOnly?: boolean };
export type ToolUseProps = Call & { tool_use_id: string; isExpanded?: boolean };
export type ToolResultProps = { tool_use_id: string; tool: string; output: unknown; isErrored: boolean; isExpanded?: boolean };
export type ToolProgressProps = { kind: string; hint?: string };

// A standalone row's input, kept by its ToolUse row for its ToolResult, which
// draws the open body but is not handed the input; and its output, kept by its
// ToolResult for the row's label and outcome, which the row may not be handed.
const inputs = new Map<string, { tool: string; input: unknown }>();
const outputs = new Map<string, unknown>();

// Where a call the engine draws as its own row sits when it belongs to a run
// that keeps the engine's rows: its place on the run's rail, the run's columns,
// the gap above it, and whether anything of the run follows it.
type Place = { rail: Rail; cols: Columns; marginTop: number; isLast: boolean };
const places = new Map<string, Place>();

type RowProps = {
  s: Summary;
  call: Flags;
  id: string;
  rail: Rail;
  cols: Columns;
  columns: number | undefined;
  open: boolean;
  toggle: () => void;
  marginTop?: number;
  /** Nothing of the run follows the row. */
  isLast?: boolean;
};

/** A call's row: its line and, open, its body. A body under a row the rail goes on past keeps the rail beside it. */
function Row({ s, call, id, rail, cols, columns, open, toggle, marginTop = 0, isLast = true }: RowProps) {
  return (
    <Box key={id} flexDirection="column" marginTop={marginTop}>
      <FoldLine segs={rowSegs(rowTextOf(s, call), call, rail, cols)} onToggle={toggle} />
      {open ? <RowBody s={s} id={id} indent={leadOf(rail)} columns={columns} isLast={isLast} rail={rail === "branch"} fade={fadeOf()} /> : null}
    </Box>
  );
}

type CallRowProps = Omit<RowProps, "s" | "call" | "id" | "open" | "toggle"> & { call: Call & { tool_use_id: string } };

/** A call as one row. Its open state is keyed by the call's id, so it stays open or folded wherever it is drawn. */
function CallRow({ call, ...rest }: CallRowProps) {
  const id = call.tool_use_id;
  const open = isRowOpen.use(id);
  return <Row {...rest} s={summaryOf(call)} call={call} id={id} open={open} toggle={() => isRowOpen.set(id, (v) => !v)} />;
}

const summaryOf = (c: Call) => summarize(c.tool, c.input, c.output, c.isErrored);

function ToolGroup({ input, props, stock }: RenderProps<ToolGroupProps>): ReactNode {
  const open = isOpen.use(input.requestId);
  const stored = runStart.use(input.requestId);
  const { calls, isExpanded, isCallsOnly } = props;
  const [only] = calls;
  // Other surfaces, such as the desktop app, draw the engine's run unfolded.
  if (input.surface !== "terminal" || isExpanded || !only) return stock();

  const columns = input.viewport?.columns;
  const idOf = (call: Call, i: number) => call.tool_use_id ?? `${input.requestId}:${i}`;
  const textsOf = (some: ReadonlyArray<Call>) => some.map((c) => rowTextOf(summaryOf(c), c));

  // A run the engine does not mark calls-only (a call in it errored or was
  // interrupted, or it holds a row that is not a call) keeps the engine's rows,
  // unfolded under the same header as any run. Each call's row there is a
  // `ToolUse`, which the ToolUse fill draws as a row of this run. A row that is
  // not a call, such as a finished background task's notice, comes after the
  // calls and closes the rail itself.
  const isOwn = isCallsOnly === true;
  const hasOther = !isOwn && !calls.some((c) => c.isErrored || c.isInterrupted);
  const engineRows = (onRail: boolean, marginTop: number) => {
    const cols = columnsOf(textsOf(calls), onRail ? "branch" : "none", columns);
    calls.forEach((call, i) => {
      const isLast = i === calls.length - 1 && !hasOther;
      const rail: Rail = !onRail ? "none" : isLast ? "last" : "branch";
      if (call.tool_use_id) keep(places, call.tool_use_id, { rail, cols, marginTop, isLast });
    });
    return stock({ ...input, props: { ...props, isExpanded: true } });
  };

  // A lone call that errored or was interrupted keeps its row in sight. One
  // that ran fine holds a row that is not a call, such as a finished
  // background task's notice, so it folds under a header like any run.
  if (calls.length === 1 && !isOwn && (only.isErrored || only.isInterrupted)) return engineRows(false, 1);

  if (calls.length === 1 && isOwn)
    return <CallRow call={{ ...only, tool_use_id: idOf(only, 0) }} rail="none" cols={columnsOf(textsOf(calls), "none", columns)} columns={columns} marginTop={1} />;

  const header = <FoldLine pill segs={headerSegs(calls, open)} onToggle={() => isOpen.set(input.requestId, (v) => !v)} marginTop={1} />;

  // Folded, the run's calls are no longer its rows, so a view that draws them
  // on its own (ctrl+o) gets the engine's.
  if (!open) {
    for (const call of calls) if (call.tool_use_id) places.delete(call.tool_use_id);
    return header;
  }

  if (!isOwn)
    return (
      <Box flexDirection="column">
        {header}
        <Box key="rows" flexDirection="column">
          {engineRows(true, 0)}
        </Box>
      </Box>
    );

  // A run longer than `MAX_RUN_ROWS` shows a window of its rows, with a chip
  // on the rail above counting the rows before it and one below counting those
  // after; a click on either moves the window a page.
  const { start, end } = windowOf(stored, calls.length);
  const above = start;
  const below = calls.length - end;
  const shown = calls.slice(start, end);
  const cols = columnsOf(textsOf(shown), "branch", columns);
  const chip = (text: string, by: number, rail: Rail) => (
    <FoldLine segs={chipSegs(text, rail)} onToggle={() => runStart.set(input.requestId, (v) => movedStart(v, calls.length, by))} />
  );
  return (
    <Box flexDirection="column">
      {header}
      {above > 0 ? <Box key="up">{chip(`${glyph.pageUp} ${above} earlier`, -MAX_RUN_ROWS, "branch")}</Box> : null}
      {shown.map((call, j) => {
        const i = start + j;
        const id = idOf(call, i);
        const isLast = i === end - 1 && below === 0;
        return <CallRow key={id} call={{ ...call, tool_use_id: id }} rail={isLast ? "last" : "branch"} cols={cols} columns={columns} isLast={isLast} />;
      })}
      {below > 0 ? <Box key="down">{chip(`${glyph.pageDown} ${below} more`, MAX_RUN_ROWS, "last")}</Box> : null}
    </Box>
  );
}

// A call on its own, running or finished: its row. Its output is drawn by its
// ToolResult when open.
function ToolUse({ input, props: p, stock }: RenderProps<ToolUseProps>): ReactNode {
  const open = isRowOpen.use(input.requestId);
  // An unfolded run's rows come expanded; those of a run this feature unfolded are drawn as its rows.
  if (input.surface !== "terminal" || (p.isExpanded && !places.has(p.tool_use_id))) return stock();
  keep(inputs, p.tool_use_id, { tool: p.tool, input: p.input });

  const toggle = () => isRowOpen.set(input.requestId, (v) => !v);
  const s = summarize(p.tool, p.input, p.output ?? outputs.get(p.tool_use_id), p.isErrored);
  const columns = input.viewport?.columns;
  const place = places.get(p.tool_use_id);
  if (!place) {
    const cols = columnsOf([rowTextOf(s, p)], "none", columns);
    return <Row s={s} call={p} id={p.tool_use_id} rail="none" cols={cols} columns={columns} open={false} toggle={toggle} marginTop={1} />;
  }

  // A row of a run that keeps the engine's rows: it has no ToolResult of its
  // own, so it draws its body itself.
  return <Row s={s} call={p} id={p.tool_use_id} {...place} columns={columns} open={open} toggle={toggle} />;
}

// A standalone call's result: nothing while its row is folded; open, the row's body.
function ToolResult({ input, props: p, stock }: RenderProps<ToolResultProps>): ReactNode {
  const open = isRowOpen.use(input.requestId);
  if (input.surface !== "terminal" || p.isExpanded) return stock();
  keep(outputs, p.tool_use_id, p.output);
  if (!open) return <Box />;
  const call = inputs.get(p.tool_use_id) ?? { tool: p.tool, input: undefined };
  const s = summarize(call.tool, call.input, p.output, p.isErrored);
  return <RowBody s={s} id={p.tool_use_id} indent={leadOf("none")} columns={input.viewport?.columns} fade={fadeOf()} />;
}

// The `(ctrl+b to run in background)` pill under a running call: never drawn.
// The binding still works.
function ToolProgress({ input, props, stock }: RenderProps<ToolProgressProps>): ReactNode {
  return props.kind === "background_hint" ? stock({ ...input, props: { ...props, hint: "" } }) : stock();
}

/** Tool calls as one-line rows that unfold. */
export const tidyTools = (): BundleFeature => ({
  name: "tidyTools",
  host: ["jsx", "jsxs", "Box", "Text"],
  fill: {
    "render.ToolGroup": ToolGroup,
    "render.ToolUse": ToolUse,
    "render.ToolResult": ToolResult,
    "render.ToolProgress": ToolProgress,
  },
});
