// A tool row's line and the runs of text it is drawn from. A run of calls is a
// tree: its header's icon drops a rail that branches to each row and
// bends to close at the last. A row is the tool's icon, its label padded to the
// run's longest, and its outcome right-aligned after them. The line is a press
// target, a chip as wide as its text, whose label lights up while the pointer is
// on it.
import { Box, Text } from "@host";
import { useState } from "react";
import { widthOf } from "../../../text/cells.ts";
import { color } from "../../../tokens/color.ts";
import { glyph } from "../../../tokens/glyph.ts";
import { claim } from "../click.ts";
import { GAP, ICON_CELLS, OUT, RAIL_CELLS, SLACK, SUMMARY_SEPARATOR, clip, iconOf, labelOf } from "./layout.ts";
import { plural, type Summary } from "./summary.ts";

/** One run of a line's text: its color, its color while the pointer is on the line, and whether it is bold. */
export type Seg = { text: string; color?: string; hot?: string; bold?: boolean };

/** How a call stands. */
export type Flags = { isRunning: boolean; isErrored: boolean; isInterrupted: boolean };

/** Where a row sits: on a run's rail, `last` closing it, or on its own. */
export type Rail = "branch" | "last" | "none";

/** What a row draws: its tool's name, its label, and its outcome. */
export type RowText = { tag: string; label: string; out: Seg[] };

/** A run's columns: the cells its labels take, and the cells its outcomes are right-aligned in, none when no row has one. */
export type Columns = { label: number; out: number };

/** The cells runs of text take. */
export const widthOfSegs = (segs: ReadonlyArray<Seg>): number => segs.reduce((n, seg) => n + widthOf(seg.text), 0);

/** Cells before a row's icon: its rail, when on one. */
export const leadOf = (rail: Rail): number => (rail === "none" ? 0 : RAIL_CELLS);

const isBad = (f: Flags) => f.isErrored || f.isInterrupted;

/** What a call came to: how it failed, `running`, an edit's lines, or nothing. */
export const outcomeOf = (s: Summary, f: Flags): Seg[] => {
  if (f.isInterrupted) return [{ text: "interrupted", color: color.toolError }];
  if (f.isErrored) return [{ text: s.exit === undefined ? "failed" : `exit ${s.exit}`, color: color.toolError }];
  if (f.isRunning) return [{ text: "running", color: color.toolRunning }];
  if (s.stat)
    return [
      { text: `+${s.stat.added}`, color: color.statAdded },
      { text: " " },
      { text: `${glyph.removed}${s.stat.removed}`, color: color.statRemoved },
    ];
  return [];
};

/** A call's row text. */
export const rowTextOf = (s: Summary, f: Flags): RowText => ({ tag: s.tag, label: labelOf(s.tag, s.label), out: outcomeOf(s, f) });

/** A run's columns: its longest label, cut so the outcomes fit the window, and its widest outcome. */
export const columnsOf = (rows: ReadonlyArray<RowText>, rail: Rail, columns: number | undefined): Columns => {
  const widest = Math.max(0, ...rows.map((r) => widthOfSegs(r.out)));
  const out = widest > 0 ? Math.max(OUT, widest) : 0;
  const longest = Math.max(0, ...rows.map((r) => widthOf(r.label)));
  if (columns === undefined) return { label: longest, out };
  const room = columns - leadOf(rail) - ICON_CELLS - (out > 0 ? GAP + out : 0) - SLACK;
  return { label: Math.max(1, Math.min(longest, room)), out };
};

/** The rail before a row and the space after it. */
export const railSegs = (rail: Rail): Seg[] =>
  rail === "none"
    ? []
    : [
        { text: rail === "last" ? glyph.railLast : glyph.railBranch, color: color.toolRail },
        { text: glyph.railStem, color: color.toolRail },
        { text: " " },
      ];

/** A row's line: rail, icon, label, and the outcome right-aligned past the label column. A finished label is body text; a live one is bright, a failed one bold and bright. */
export const rowSegs = (row: RowText, f: Flags, rail: Rail, cols: Columns): Seg[] => {
  const label = clip(row.label, cols.label);
  const { out } = row;
  const pad = cols.label - widthOf(label) + GAP + Math.max(0, cols.out - widthOfSegs(out));
  const isLit = isBad(f) || f.isRunning;
  return [
    ...railSegs(rail),
    { text: iconOf(row.tag), color: color.toolIcon },
    { text: label, color: isLit ? color.toolLabelLit : color.toolLabel, hot: color.toolLabelLit, ...(isBad(f) ? { bold: true } : {}) },
    ...(out.length > 0 ? [{ text: " ".repeat(Math.max(GAP, pad)) }, ...out] : []),
  ];
};

/** A run's header: its icon, how many calls it holds, how many of them failed, were stopped or are running, and its fold arrow. */
export const headerSegs = (calls: ReadonlyArray<Flags>, open: boolean): Seg[] => {
  const tally = (n: number, word: string, ink: string): Seg[] => (n > 0 ? [{ text: `${n} ${word}`, color: ink }] : []);
  const parts = [
    tally(calls.filter((c) => c.isErrored).length, "failed", color.toolError),
    tally(calls.filter((c) => c.isInterrupted && !c.isErrored).length, "interrupted", color.toolError),
    tally(calls.filter((c) => c.isRunning).length, "running", color.toolRunning),
  ].filter((p) => p.length > 0);
  const summary = parts.flatMap((p, i) => (i === 0 ? [{ text: "  " }, ...p] : [{ text: SUMMARY_SEPARATOR, color: color.toolUnit }, ...p]));
  return [
    { text: glyph.toolRun, color: color.toolIcon },
    { text: " " },
    { text: plural(calls.length, "tool call"), color: color.toolCount },
    ...summary,
    { text: " " },
    { text: open ? glyph.runOpen : glyph.runFolded, color: color.toolArrow, hot: color.toolLabelLit },
  ];
};

/** A chip on a run's rail, its text where a row's icon is. */
export const chipSegs = (text: string, rail: Rail): Seg[] => [
  ...railSegs(rail),
  { text, color: color.toolUnit, hot: color.toolLabelLit },
];

/** Runs of text drawn in their colors, lit while `isHot`. */
export const segTexts = (segs: ReadonlyArray<Seg>, isHot = false) =>
  segs.map((seg, i) => (
    <Text key={i} color={isHot && seg.hot !== undefined ? seg.hot : seg.color} {...(seg.bold ? { bold: true } : {})}>
      {seg.text}
    </Text>
  ));

export type FoldLineProps = {
  segs: Seg[];
  onToggle: () => void;
  marginTop?: number;
  /** A run's header: a chip with no padding after its text. */
  pill?: boolean;
};

export function FoldLine({ segs, onToggle, marginTop = 0, pill = false }: FoldLineProps) {
  const [isHot, setHot] = useState(false);
  return (
    <Box key="head" flexDirection="row" height={1} marginTop={marginTop}>
      <Box
        key="chip"
        height={1}
        flexShrink={0}
        paddingRight={pill ? 0 : 1}
        onClick={claim(onToggle)}
        onMouseEnter={() => setHot(true)}
        onMouseLeave={() => setHot(false)}
      >
        <Box flexDirection="row" height={1} overflow="hidden">
          {segTexts(segs, isHot)}
        </Box>
      </Box>
    </Box>
  );
}
