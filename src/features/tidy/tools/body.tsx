// An open row's body: a panel shaded as a sent prompt is, with the call's input
// dim, a dim rule, then its output. On the terminal a body longer than
// `FOLDED_BODY_LINES` screen lines folds until it is clicked: its output is
// hidden, its input shows up to that many lines, its last ones fading when it is
// cut, and a chip on the bottom edge counts the hidden lines. Open, the chip
// reads `fold` under the pointer. Under a row its run's rail goes on past, the
// rail runs down beside the body.
import { Box, Text } from "@host";
import { useState, type ReactNode } from "react";
import { chunk } from "../../../text/cells.ts";
import { claim } from "../click.ts";
import { color } from "../../../tokens/color.ts";
import { glyph } from "../../../tokens/glyph.ts";
import { FALLBACK, type Fade } from "./fade.ts";
import { FOLDED_BODY_LINES, ICON_CELLS, MAX_BODY_LINES, PANEL_PAD, SLACK, wrapRows } from "./layout.ts";
import { isBodyOpen } from "./state.ts";
import { type BodyLine, type Code, plural, type Summary, type Tone } from "./summary.ts";

const toneColor = (tone: Tone | undefined): string | undefined =>
  tone === "dim" ? color.foldDim : tone === "add" ? color.statAdded : tone === "remove" || tone === "error" ? color.toolError : undefined;

/** Code cut into its screen rows, so a long line counts as the rows it wraps to. */
const screenRows = (source: string, width: number): string[] =>
  source
    .replace(/\s+$/, "")
    .split("\n")
    .flatMap((l) => chunk(l.replace(/\t/g, "  "), Math.max(10, width)));

/**
 * Code as plain lines: the host has no highlighter, so a diff keeps its added
 * and removed lines' colors and numbered code its gutter, with no syntax colors.
 */
const codeRows = (code: Code, width: number): BodyLine[] => {
  const lines = code.source.replace(/\s+$/, "").split("\n");
  if (code.format === "diff") {
    return lines.flatMap((l) => {
      const tone: Tone | undefined = l.startsWith("@@") ? "dim" : l.startsWith("+") ? "add" : l.startsWith("-") ? "remove" : undefined;
      return screenRows(l, width).map((text) => ({ text, tone }));
    });
  }
  if (code.startLine !== undefined) {
    const first = code.startLine;
    const gutter = String(first + lines.length - 1).length;
    return lines.flatMap((l, i) => {
      const [head = "", ...rest] = screenRows(l === "" ? " " : l, width - gutter - 1);
      return [
        { text: `${String(first + i).padStart(gutter)} ${head}` },
        ...rest.map((text) => ({ text: `${" ".repeat(gutter)} ${text}` })),
      ];
    });
  }
  return lines.flatMap((l) => screenRows(l === "" ? " " : l, width).map((text) => ({ text })));
};

export type RowBodyProps = {
  s: Summary;
  /** The call's id, which keys whether its long body is unfolded. */
  id: string;
  /** Cells before the row's icon. */
  indent: number;
  columns: number | undefined;
  /** Nothing of the run follows, so the next message's own margin spaces it and the panel adds none below. */
  isLast?: boolean;
  /** The run's rail goes on past the row, so it is drawn down the body's left edge. */
  rail?: boolean;
  fade?: Fade;
};

export function RowBody({ s, id, indent, columns, isLast = true, rail = false, fade = FALLBACK }: RowBodyProps) {
  const isUnfolded = isBodyOpen.use(id);
  const [isHot, setHot] = useState(false);
  const [isChipHot, setChipHot] = useState(false);
  const left = indent + ICON_CELLS;
  // The panel's width from the viewport: nothing in the host reports the laid-out one.
  const width = (columns ?? 80) - left - SLACK - 2 * PANEL_PAD;

  const line = (body: ReactNode, key: string) => (
    <Box key={key} flexDirection="row" height={1} overflow="hidden">
      {body}
    </Box>
  );
  const textLine = (row: BodyLine, key: string) =>
    line(
      <Text color={toneColor(row.tone)} wrap="truncate-end">
        {row.text}
      </Text>,
      key,
    );
  const moreLine = (more: number) =>
    more > 0 ? [line(<Text color={color.foldDim}>{`${glyph.ellipsis} +${plural(more, "line")}`}</Text>, "more")] : [];

  // The command after a dim `$ `, its later lines under its first.
  const head: BodyLine[] = s.headCode
    ? screenRows(s.headCode.source, width - 2).map((text, i) => ({ text: `${i === 0 ? "$ " : "  "}${text}` }))
    : wrapRows(s.head, width);
  const body: BodyLine[] = s.bodyCode ? codeRows(s.bodyCode, width) : wrapRows(s.body, width);

  // A body folds when its input, the rule and its output take more than
  // `FOLDED_BODY_LINES` screen lines. Folded, the output is hidden and the
  // input shows up to that many.
  const ruleN = head.length > 0 && body.length > 0 ? 1 : 0;
  const headN = Math.min(head.length, FOLDED_BODY_LINES);
  const foldHides = head.length - headN + body.length;
  const canFold = head.length + ruleN + body.length > FOLDED_BODY_LINES;
  const isFolded = canFold && !isUnfolded;

  // An input cut short fades out over its last shown lines.
  const { steps } = fade;
  const headFade = head.length > headN ? Math.min(steps.length, headN) : 0;
  const isFading = isFolded && fade.edge !== undefined && headFade > 0;

  // A fading line's shade reaches past the panel's padding to its edges.
  const faded = (text: string, step: number, key: string) => {
    const ink = steps[steps.length - step];
    return (
      <Box
        key={key}
        flexDirection="row"
        height={1}
        overflow="hidden"
        marginLeft={-PANEL_PAD}
        marginRight={-PANEL_PAD}
        paddingX={PANEL_PAD}
        backgroundColor={ink?.backgroundColor}
      >
        <Text color={ink?.color} dimColor={ink?.dimColor} wrap="truncate-end">
          {text}
        </Text>
      </Box>
    );
  };

  const kept = isFolded ? head.slice(0, headN) : head;
  const sharp = isFolded ? headN - headFade : kept.length;
  const headRows = kept.map((row, i) =>
    i < sharp ? textLine(row, `h${i}`) : faded(row.text, kept.length - i, `h${i}`),
  );

  // A dim rule across the panel between the input and the output.
  const rule =
    head.length > 0 && body.length > 0 && !isFolded
      ? [line(<Text color={color.foldDim}>{glyph.rule.repeat(Math.max(1, width))}</Text>, "rule")]
      : [];

  const shown = body.slice(0, MAX_BODY_LINES);
  const bodyRows = isFolded ? [] : [...shown.map((row, i) => textLine(row, `o${i}`)), ...moreLine(body.length - shown.length)];

  const chipVisible = isFolded || isHot;
  const panel = (
    <Box
      key="body"
      flexDirection="column"
      // The rail takes the first cell.
      marginLeft={rail ? left - 1 : left}
      marginRight={SLACK}
      marginTop={1}
      marginBottom={isLast ? 0 : 1}
      paddingX={PANEL_PAD}
      paddingTop={1}
      paddingBottom={isFading ? 0 : 1}
      backgroundColor={color.promptBackground}
      // The panel takes the click, so it does not reach the engine, which would draw the call's original output.
      onClick={claim(() => {
        if (canFold) isBodyOpen.set(id, (v) => !v);
      })}
      onMouseEnter={() => setHot(true)}
      onMouseLeave={() => {
        setHot(false);
        setChipHot(false);
      }}
    >
      {headRows}
      {rule}
      {bodyRows}
      {isFading ? (
        // The bottom edge a shade lighter than the terminal, where the fade ends.
        <Box key="edge" height={1} marginLeft={-PANEL_PAD} marginRight={-PANEL_PAD} backgroundColor={fade.edge} />
      ) : null}
      {canFold ? (
        // The chip on the panel's bottom edge, centred: always there folded, only under the pointer open.
        <Box
          position="absolute"
          bottom={0}
          left={0}
          width="100%"
          justifyContent="center"
          display={chipVisible ? "flex" : "none"}
          onMouseEnter={() => setChipHot(true)}
          onMouseLeave={() => setChipHot(false)}
        >
          {/* Folded, the chip sits on the edge row. Without the edge's color it would take the panel's shade from its parent box. */}
          <Text backgroundColor={isFading ? fade.edge : undefined} color={isChipHot ? color.foldHot : color.foldDim}>
            {isFolded ? ` ${glyph.runFolded} ${plural(foldHides, "more line")} ` : ` ${glyph.runOpen} fold `}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
  if (!rail) return panel;
  // The panel's margins sit inside the rail's box, so the rail spans the gaps above and below it.
  return (
    <Box key="rail" flexDirection="column" borderStyle="single" borderTop={false} borderBottom={false} borderRight={false} borderColor={color.toolRail}>
      {panel}
    </Box>
  );
}
