// A fold line: the left runs are the press target, a chip as wide as its text
// whose dim runs come up to full strength while the pointer is on it; the right
// runs keep their own width and are no target.
import { Box, Text } from "@host";
import { useState } from "react";
import { widthOf } from "../../../text/cells.ts";
import { claim } from "../click.ts";
import { color } from "../../../tokens/color.ts";

/** One run of a line's text and how it is colored. */
export type Seg = { text: string; color?: string; dim?: boolean };

export type FoldLineProps = {
  left: Seg[];
  right: Seg[];
  onToggle: () => void;
  marginTop?: number;
  /** Cells the line sits in from the left. */
  indent?: number;
  /** A run's own line: a chip with no padding after its text. */
  pill?: boolean;
};

/** The cells a line's left runs take. */
export const widthOfSegs = (segs: ReadonlyArray<Seg>): number => segs.reduce((n, seg) => n + widthOf(seg.text), 0);

export function FoldLine({ left, right, onToggle, marginTop = 0, indent = 0, pill = false }: FoldLineProps) {
  const [isHot, setHot] = useState(false);
  // The chip takes a cell of the indent when there is one, and one past its text.
  const pad = indent > 0 ? 1 : 0;
  // A dim run is drawn in the dim color, not `dimColor`, so a pointer on one line lights only that line.
  const lit = (seg: Seg, i: number) => (
    <Text key={i} color={seg.dim === true && !isHot ? (seg.color ?? color.foldDim) : seg.color}>
      {seg.text}
    </Text>
  );
  const own = (seg: Seg, i: number) => (
    <Text key={i} color={seg.color} dimColor={seg.dim === true}>
      {seg.text}
    </Text>
  );
  return (
    <Box key="head" flexDirection="row" height={1} marginTop={marginTop}>
      {indent > pad ? <Box width={indent - pad} flexShrink={0} /> : null}
      <Box
        key="chip"
        height={1}
        flexShrink={0}
        paddingLeft={pad}
        paddingRight={pill ? 0 : 1}
        onClick={claim(onToggle)}
        onMouseEnter={() => setHot(true)}
        onMouseLeave={() => setHot(false)}
      >
        <Box flexDirection="row" height={1} overflow="hidden">
          {left.map(lit)}
        </Box>
      </Box>
      <Box flexGrow={1} />
      {right.length > 0 ? <Box flexShrink={0}>{right.map(own)}</Box> : null}
    </Box>
  );
}
