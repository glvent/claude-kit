// The measures and pure helpers of the tool rows: what a row's columns take,
// how a long run is windowed, how text is clipped and wrapped. No drawing here.
import { chunk, take, widthOf } from "../../../text/cells.ts";
import { glyph } from "../../../tokens/glyph.ts";
import type { BodyLine } from "./summary.ts";
import { MAX_TAG } from "./summary.ts";

/** The most output lines an open row draws; the rest is counted. */
export const MAX_BODY_LINES = 200;

/** The screen lines an open row's body draws until it is clicked, its input and output together. */
export const FOLDED_BODY_LINES = 12;

/** The most rows an open run draws at once. A longer run shows a window of them, at first its latest. */
export const MAX_RUN_ROWS = 12;

/** Drawn dim before a run's line, folded or open. */
export const RUN_ICON = `${glyph.toolRun} `;

/** Drawn dim on a folded run's line, between its count and the call it is on. */
export const RUN_SEPARATOR = ` ${glyph.runSeparator} `;

/** Drawn dim on a folded run's line, between the call's tag and its label. */
export const LABEL_SEPARATOR = ` ${glyph.runLabelSeparator} `;

/** Cells an open row's icon takes with the space after it. */
export const ICON_CELLS = 2;

/** Cells a run's rows sit in from the run's line. */
export const INDENT = 2;

/** Cells an open row's body is padded with on each side, inside its shade. */
export const PANEL_PAD = 1;

/** Cells an edit's `+added -removed` or a running ellipsis is right-aligned in. */
export const TAIL = 8;

/** Drawn on a row's right while its call runs, and after the call a folded run's line names. */
export const RUNNING = glyph.ellipsis;

/** Cells a row keeps free past its tail, for the transcript's own margin. */
export const SLACK = 2;

/** The fewest cells a tag column takes, so lone rows' labels share a column. */
export const MIN_TAG = 4;

/** The tool's icon with the space after it. */
export const iconOf = (tag: string): string => {
  const icons: Record<string, string> = glyph.tool;
  return `${icons[tag] ?? glyph.toolOther} `;
};

/** Cells a run's tag column takes: its longest tag, from `MIN_TAG` to `MAX_TAG`. */
export const tagWidthOf = (tags: ReadonlyArray<string>): number => Math.min(MAX_TAG, Math.max(MIN_TAG, ...tags.map(widthOf)));

/** A run's window: where it starts, given what is stored, and where it ends. */
export const windowOf = (stored: number, n: number) => {
  const last = Math.max(0, n - MAX_RUN_ROWS);
  const start = stored < 0 ? last : Math.min(stored, last);
  return { start, end: Math.min(n, start + MAX_RUN_ROWS), last };
};

/** Where a run's window starts after a chip's click: a page up or down, and back to following the latest rows once it reaches them. */
export const movedStart = (stored: number, n: number, by: number): number => {
  const { start, last } = windowOf(stored, n);
  const next = Math.max(0, Math.min(last, start + by));
  return next >= last ? -1 : next;
};

/** The most standalone rows a map keeps; the oldest goes first. */
export const MAX_KEPT = 300;

export const keep = <T>(map: Map<string, T>, id: string, value: T): void => {
  map.delete(id);
  map.set(id, value);
  if (map.size > MAX_KEPT)
    for (const oldest of map.keys()) {
      map.delete(oldest);
      break;
    }
};

/**
 * Text wrapped at word breaks into rows of at most `width` cells, its leading
 * spaces kept on the first and `hang` spaces before the rest. A word wider
 * than a row is cut.
 */
export const wrapWords = (text: string, width: number, hang: number): string[] => {
  const lead = /^ */.exec(text)?.[0] ?? "";
  const rows: string[] = [];
  const pad = " ".repeat(Math.max(0, Math.min(hang, width - 1)));
  let row = lead;
  for (const word of text.slice(lead.length).split(/ +/)) {
    const isStart = row === (rows.length === 0 ? lead : pad);
    const next = isStart ? row + word : `${row} ${word}`;
    if (widthOf(next) <= width) {
      row = next;
      continue;
    }
    if (!isStart) {
      rows.push(row);
      row = pad;
    }
    let rest = word;
    while (widthOf(row + rest) > width) {
      const part = take(rest, width - widthOf(row)) || ([...rest][0] ?? rest);
      rows.push(row + part);
      row = pad;
      rest = rest.slice(part.length);
    }
    row += rest;
  }
  rows.push(row);
  return rows;
};

/** Lines cut into rows of at most `width` cells, so each row is one screen line. */
export const wrapRows = (lines: ReadonlyArray<BodyLine>, width: number): BodyLine[] => {
  const w = Math.max(10, width);
  return lines.flatMap((line) => {
    const text = line.text.replace(/\t/g, "  ").trimEnd();
    if (text === "") return [{ ...line, text: "" }];
    const rows = line.hang === undefined ? chunk(text, w) : wrapWords(text, w, line.hang);
    return rows.map((row) => ({ ...line, text: row }));
  });
};

/** Text cut to `room` cells, ending in an ellipsis when cut. */
export const clip = (text: string, room: number | undefined): string => {
  if (room === undefined) return text;
  if (widthOf(text) <= room) return text;
  return room < 2 ? take(text, Math.max(0, room)) : `${take(text, room - 1)}${glyph.ellipsis}`;
};

/** `24s`, `1m 40s`, `1h 2m 5s`, the way the engine formats a duration. */
export const duration = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

/**
 * A background task's notice as a row: its tool's tag, the task's description
 * (the quoted part of the engine's summary, `Agent "..." finished`), and its
 * run time, or how it ended when it did not finish.
 */
export const noticeOf = (text: string, task: { status?: string; durationMs?: number }) => {
  const summary = (text.split("\n")[0] ?? "").trim();
  const quoted = /^(.*?)"(.+)"(.*)$/.exec(summary);
  const kind = quoted ? (quoted[1] as string) : summary;
  const tag = /agent/i.test(kind) ? "Agent" : /command|shell/i.test(kind) ? "Bash" : "Task";
  const status = task.status ?? "completed";
  const isBad = status === "failed";
  const time = task.durationMs === undefined ? "" : duration(task.durationMs);
  const tail = status === "completed" ? time : status === "killed" ? "stopped" : status;
  return { tag, label: quoted ? (quoted[2] as string) : summary, tail, isBad };
};
