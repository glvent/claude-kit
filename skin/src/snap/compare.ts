// A reference screen on disk, and how a fresh capture differs from it.
import type { Run, SnapResult } from "./snap.ts";

export type Screen = Run[][];

/** One row a line, so a changed row is one changed line in a diff. */
export const format = (screen: Screen): string => `[\n${screen.map((row) => JSON.stringify(row)).join(",\n")}\n]\n`;

export const parse = (text: string): Screen => JSON.parse(text) as Screen;

export const screenOf = (result: Pick<SnapResult, "runs">): Screen => result.runs;

export type Change = { row: number; kind: "text" | "style"; before: string; after: string };

const words = (row: Run[] | undefined): string => (row ?? []).map((r) => r.t).join("");

/** The style of the first run that differs, as `fg #f0a84a, bold`. */
const styles = (row: Run[], other: Run[]): string => {
  const i = row.findIndex((run, n) => JSON.stringify(run) !== JSON.stringify(other[n]));
  const { t = "", ...style } = row[i] ?? {};
  const list = Object.entries(style).map(([k, v]) => (v === true ? k : `${k} ${v}`));
  return `"${t.trim()}" ${list.join(", ") || "plain"}`;
};

/** The rows that differ, counted from 1. */
export function compare(before: Screen, after: Screen): Change[] {
  const out: Change[] = [];
  for (let i = 0; i < Math.max(before.length, after.length); i++) {
    const a = before[i] ?? [];
    const b = after[i] ?? [];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    if (words(a) !== words(b)) out.push({ row: i + 1, kind: "text", before: words(a).trim(), after: words(b).trim() });
    else out.push({ row: i + 1, kind: "style", before: styles(a, b), after: styles(b, a) });
  }
  return out;
}
