// Tool calls folded to one line each. A run of calls is one dim line naming how
// many it held, a press target that unfolds it into one foldable row per call;
// a call on its own is its row, open to the call's input and output. A run
// longer than `MAX_RUN_ROWS` shows a window of its rows.
import { Box, Text } from "@host";
import type { ReactNode } from "react";
import { widthOf } from "../../../text/cells.ts";
import { color } from "../../../tokens/color.ts";
import { glyph } from "../../../tokens/glyph.ts";
import type { BundleFeature, RenderProps } from "../../feature.ts";
import { RowBody } from "./body.tsx";
import { fadeOf } from "./fade.ts";
import { BRANCH, ICON_CELLS, INDENT, MAX_RUN_ROWS, RUN_ICON, RUNNING, SLACK, TAIL, clip, iconOf, keep, movedStart, tagWidthOf, windowOf } from "./layout.ts";
import { FoldLine, type Seg } from "./row.tsx";
import { isOpen, isRowOpen, runStart } from "./state.ts";
import { plural, summarize, type Summary } from "./summary.ts";

type Call = {
  tool_use_id?: string;
  tool: string;
  input: unknown;
  output?: unknown;
  isRunning: boolean;
  isErrored: boolean;
  isInterrupted: boolean;
};

type Flags = Pick<Call, "isRunning" | "isErrored" | "isInterrupted">;

export type ToolGroupProps = { calls: Call[]; isActive: boolean; isExpanded: boolean; isCallsOnly?: boolean };
export type ToolUseProps = Call & { tool_use_id: string; isExpanded?: boolean };
export type ToolResultProps = { tool_use_id: string; tool: string; output: unknown; isErrored: boolean; isExpanded?: boolean };
export type ToolProgressProps = { kind: string; hint?: string };

// A standalone row's input, kept by its ToolUse row for its ToolResult, which
// draws the open body but is not handed the input; and its output, kept by its
// ToolResult for the row's label and `+added -removed`, which the row may not
// be handed.
const inputs = new Map<string, { tool: string; input: unknown }>();
const outputs = new Map<string, unknown>();

// Where a call the engine draws as its own row sits when it belongs to a run
// that keeps the engine's rows: its indent, its run's tag column, and the gap
// above it. `inset`: the cells the run already pads its rows by, which the
// row's width leaves out.
type Place = { indent: number; tagWidth: number; marginTop: number; inset?: number; isLast?: boolean };
const places = new Map<string, Place>();

/** The folded line: the tool's icon, the tag in a column, the label dim after it, and on the right an edit's `+added -removed`, an ellipsis while the call runs, or `interrupted`. */
function rowHead(
  s: Summary,
  call: Flags,
  indent: number,
  toggle: () => void,
  columns: number | undefined,
  tagWidth: number,
  marginTop = 0,
): ReactNode {
  const isBad = call.isErrored || call.isInterrupted;
  // Line counts are not drawn: only what a call is doing, or how it ended.
  const status = call.isInterrupted ? "interrupted" : call.isRunning ? RUNNING : "";
  const cutTag = clip(s.tag, tagWidth);
  const tag = cutTag + " ".repeat(Math.max(0, tagWidth - widthOf(cutTag)));
  const stat = s.stat && !call.isInterrupted ? `+${s.stat.added} ${glyph.removed}${s.stat.removed}` : null;
  const tail = stat ? Math.max(2, 2 + TAIL - stat.length) + stat.length : status ? 2 + Math.max(TAIL, status.length) : 0;
  const room = columns === undefined ? undefined : columns - indent - ICON_CELLS - tagWidth - 2 - tail - SLACK;
  const left: Seg[] = [
    { text: iconOf(s.tag), dim: true },
    isBad ? { text: `${tag}  `, color: color.toolError } : { text: `${tag}  ` },
    isBad ? { text: clip(s.label, room), color: color.toolError } : { text: clip(s.label, room), dim: true },
  ];
  const right: Seg[] =
    s.stat && stat
      ? [
          { text: " ".repeat(Math.max(2, 2 + TAIL - stat.length)) },
          { text: `+${s.stat.added}`, color: color.statAdded },
          { text: " " },
          { text: `${glyph.removed}${s.stat.removed}`, color: color.statRemoved },
        ]
      : status
        ? [{ text: `  ${status.padStart(TAIL)}`, dim: true }]
        : [];
  return <FoldLine left={left} right={right} onToggle={toggle} marginTop={marginTop} indent={indent} />;
}

type CallRowProps = {
  call: Call & { tool_use_id: string };
  columns: number | undefined;
  indent: number;
  tagWidth: number;
  marginTop?: number;
  isLast?: boolean;
};

/** A finished call as one row: folded, its one line; open, that line and its body. Its open state is keyed by the call's id, so it stays open or folded wherever it is drawn. */
function CallRow({ call, columns, indent, tagWidth, marginTop = 0, isLast = true }: CallRowProps) {
  const open = isRowOpen.use(call.tool_use_id);
  const s = summarize(call.tool, call.input, call.output, call.isErrored);
  const head = rowHead(s, call, indent, () => isRowOpen.set(call.tool_use_id, (v) => !v), columns, tagWidth);
  return (
    <Box key={call.tool_use_id} flexDirection="column" marginTop={marginTop}>
      {head}
      {open ? <RowBody s={s} id={call.tool_use_id} indent={indent} columns={columns} isLast={isLast} fade={fadeOf()} /> : null}
    </Box>
  );
}

const summaryOf = (c: Call) => summarize(c.tool, c.input, c.output, c.isErrored);

/**
 * The call named under a folded run's line, branching from its count: a press
 * target that opens it to its body, the same body and open state its row has
 * in the unfolded run.
 */
function DoingRow({ call, id, columns }: { call: Call; id: string; columns: number | undefined }) {
  const open = isRowOpen.use(id);
  const s = summaryOf(call);
  const tail = `  ${RUNNING.padStart(TAIL)}`;
  const lead = ICON_CELLS + widthOf(BRANCH);
  const room = columns === undefined ? undefined : columns - lead - ICON_CELLS - widthOf(s.tag) - 2 - widthOf(tail) - SLACK;
  return (
    <Box flexDirection="column">
      <FoldLine
        left={[
          { text: BRANCH, dim: true },
          { text: iconOf(s.tag), dim: true },
          { text: `${s.tag}  ` },
          { text: s.label ? clip(s.label, room) : "", dim: true },
        ]}
        right={[{ text: tail, dim: true }]}
        onToggle={() => isRowOpen.set(id, (v) => !v)}
        indent={ICON_CELLS}
      />
      {/* The body sits under the call's tag, as an unfolded run's row's does. */}
      {open ? <RowBody s={s} id={id} indent={lead} columns={columns} fade={fadeOf()} /> : null}
    </Box>
  );
}

function ToolGroup({ input, props, stock }: RenderProps<ToolGroupProps>): ReactNode {
  const open = isOpen.use(input.requestId);
  const stored = runStart.use(input.requestId);
  const { calls, isActive, isExpanded, isCallsOnly } = props;
  const [only] = calls;
  // Other surfaces, such as the desktop app, draw the engine's run unfolded.
  if (input.surface !== "terminal" || isExpanded || !only) return stock();

  const columns = input.viewport?.columns;
  const idOf = (call: Call, i: number) => call.tool_use_id ?? `${input.requestId}:${i}`;
  const tagWidthOfRun = () => tagWidthOf(calls.map((c) => summaryOf(c).tag));

  // A run the engine does not mark calls-only (a call in it errored or was
  // interrupted, or it holds a row that is not a call) keeps the engine's rows,
  // unfolded under the same line as any run. Each call's row there is a
  // `ToolUse`, which the ToolUse fill draws as a row of this run.
  const isOwn = isCallsOnly === true;
  const engineRows = (place: Place) => {
    // Only the run's last call leaves the space under its open body to the next message.
    calls.forEach((call, i) => {
      if (call.tool_use_id) keep(places, call.tool_use_id, { ...place, isLast: i === calls.length - 1 });
    });
    return stock({ ...input, props: { ...props, isExpanded: true } });
  };

  // A lone call that errored or was interrupted keeps its row in sight. One
  // that ran fine holds a row that is not a call, such as a finished
  // background task's notice, so it folds under a run's line like any run.
  if (calls.length === 1 && !isOwn && (only.isErrored || only.isInterrupted))
    return engineRows({ indent: 0, tagWidth: tagWidthOfRun(), marginTop: 1 });

  if (calls.length === 1 && isOwn)
    return <CallRow call={{ ...only, tool_use_id: idOf(only, 0) }} columns={columns} indent={0} tagWidth={tagWidthOf([summaryOf(only).tag])} marginTop={1} />;

  // The run's line, all dim: how many calls it holds, then a chevron that
  // points right while the run is folded and down while it is open. While a
  // call runs, or the run is the live one, and the run is folded, a line under
  // it, branching from the count, draws the latest running call, else the last
  // call, as its row would, and opens to its body on a press. The live run
  // keeps the line between calls, so a quick call does not blink it away.
  // Open, that call's own row shows it.
  const count = plural(calls.length, "tool call");
  const latest = open ? undefined : (calls.findLast((c) => c.isRunning) ?? (isActive ? calls.at(-1) : undefined));
  const head = (
    <FoldLine
      pill
      left={[
        { text: RUN_ICON, dim: true },
        { text: count, dim: true },
        { text: ` ${open ? glyph.runOpen : glyph.runFolded}`, dim: true },
      ]}
      right={[]}
      onToggle={() => isOpen.set(input.requestId, (v) => !v)}
      marginTop={1}
    />
  );
  const line = latest ? (
    <Box key="run" flexDirection="column">
      {head}
      <DoingRow key="doing" call={latest} id={idOf(latest, calls.indexOf(latest))} columns={columns} />
    </Box>
  ) : (
    head
  );

  // Folded, the run's calls are no longer its rows, so a view that draws them
  // on its own (ctrl+o) gets the engine's.
  if (!open) {
    for (const call of calls) if (call.tool_use_id) places.delete(call.tool_use_id);
    return line;
  }

  const tagWidth = tagWidthOfRun();
  // The engine's rows sit under the run's line as a whole, so a row that is
  // not a call, such as a finished background task's notice, lines up with the
  // calls instead of reading as their heading.
  if (!isOwn)
    return (
      <Box flexDirection="column">
        {line}
        <Box key="rows" flexDirection="column" paddingLeft={INDENT}>
          {engineRows({ indent: 0, tagWidth, marginTop: 0, inset: INDENT })}
        </Box>
      </Box>
    );

  // A run longer than `MAX_RUN_ROWS` shows a window of its rows, with a dim
  // chip above counting the rows before it and one below counting those after;
  // a click on either moves the window a page.
  const { start, end } = windowOf(stored, calls.length);
  const above = start;
  const below = calls.length - end;
  const chip = (text: string, by: number) => (
    <FoldLine
      left={[{ text, dim: true }]}
      right={[]}
      onToggle={() => runStart.set(input.requestId, (v) => movedStart(v, calls.length, by))}
      indent={INDENT}
    />
  );
  return (
    <Box flexDirection="column">
      {line}
      {above > 0 ? <Box key="up">{chip(`${glyph.pageUp} ${above} earlier`, -MAX_RUN_ROWS)}</Box> : null}
      {calls.slice(start, end).map((call, j) => {
        const i = start + j;
        const id = idOf(call, i);
        return (
          <CallRow
            key={id}
            call={{ ...call, tool_use_id: id }}
            columns={columns}
            indent={INDENT}
            tagWidth={tagWidth}
            isLast={i === end - 1 && below === 0}
          />
        );
      })}
      {below > 0 ? <Box key="down">{chip(`${glyph.pageDown} ${below} more`, MAX_RUN_ROWS)}</Box> : null}
    </Box>
  );
}

// A call on its own, running or finished: its folded line. Its output is drawn
// by its ToolResult when open.
function ToolUse({ input, props: p, stock }: RenderProps<ToolUseProps>): ReactNode {
  const open = isRowOpen.use(input.requestId);
  // An unfolded run's rows come expanded; those of a run this feature unfolded are drawn as its rows.
  if (input.surface !== "terminal" || (p.isExpanded && !places.has(p.tool_use_id))) return stock();
  keep(inputs, p.tool_use_id, { tool: p.tool, input: p.input });

  const toggle = () => isRowOpen.set(input.requestId, (v) => !v);
  const s = summarize(p.tool, p.input, p.output ?? outputs.get(p.tool_use_id), p.isErrored);
  const place = places.get(p.tool_use_id);
  const viewport = input.viewport?.columns;
  const columns = viewport === undefined ? undefined : viewport - (place?.inset ?? 0);
  if (!place) return rowHead(s, p, 0, toggle, columns, tagWidthOf([s.tag]), 1);

  // A row of a run that keeps the engine's rows: it has no ToolResult of its
  // own, so it draws its body itself.
  return (
    <Box flexDirection="column" marginTop={place.marginTop}>
      {rowHead(s, p, place.indent, toggle, columns, place.tagWidth)}
      {open ? <RowBody s={s} id={p.tool_use_id} indent={place.indent} columns={columns} isLast={place.isLast ?? true} fade={fadeOf()} /> : null}
    </Box>
  );
}

// A standalone call's result: nothing while its row is folded; open, the row's body.
function ToolResult({ input, props: p, stock }: RenderProps<ToolResultProps>): ReactNode {
  const open = isRowOpen.use(input.requestId);
  if (input.surface !== "terminal" || p.isExpanded) return stock();
  keep(outputs, p.tool_use_id, p.output);
  if (!open) return <Box />;
  const call = inputs.get(p.tool_use_id) ?? { tool: p.tool, input: undefined };
  const s = summarize(call.tool, call.input, p.output, p.isErrored);
  return <RowBody s={s} id={p.tool_use_id} indent={0} columns={input.viewport?.columns} fade={fadeOf()} />;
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
