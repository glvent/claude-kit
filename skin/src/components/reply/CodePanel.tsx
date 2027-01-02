import type { ReactNode } from "react";
import { Box, Text } from "@host";
import type { FillProps } from "../../features/feature.ts";
import { widthOf } from "../../text/cells.ts";
import { color } from "../../tokens/color.ts";
import { space } from "../../tokens/space.ts";

/** A block of code on a shaded panel that fits its text, with a column of fill on each side. */
export function CodePanel({ stock }: FillProps) {
  return (
    <Box alignSelf="flex-start" backgroundColor={color.codePanel} paddingX={space.codePanelPadX}>
      {stock()}
    </Box>
  );
}

/**
 * The width of the line-number column for `text` drawn in `width` cells, its
 * space after included, or 0 for none: a block numbers its lines when it has
 * enough of them and none wraps, so each number sits beside its own line.
 */
export const gutterWidth = (text: string, width: number): number => {
  const lines = text.replace(/\n+$/, "").split("\n");
  if (lines.length < space.codeNumberedLines) return 0;
  const gutter = String(lines.length).length + 1;
  return lines.every((line) => widthOf(line) <= width - gutter) ? gutter : 0;
};

type FrameProps = {
  /** The fence's language, shown above the code. */
  lang?: string;
  /** The code as drawn, to number its lines. */
  text: string;
  /** The cells the panel may take. */
  width: number;
  /** The panel's fill, when not the code panel's own. */
  background?: string;
  children: ReactNode;
};

/**
 * A fenced code block on a shaded panel: its language above, then its lines
 * with their numbers beside them. Copying a selection leaves the numbers out.
 */
export function CodeFrame({ lang, text, width, background, children }: FrameProps) {
  const gutter = gutterWidth(text, width - 2 * space.codePanelPadX);
  const count = gutter ? text.replace(/\n+$/, "").split("\n").length : 0;
  return (
    <Box flexDirection="column" alignSelf="flex-start" backgroundColor={background ?? color.codePanel} paddingX={space.codePanelPadX}>
      {lang ? <Text color={color.codeLabel}>{lang}</Text> : null}
      <Box flexDirection="row">
        {gutter > 0 && (
          <Box noSelect flexDirection="column" flexShrink={0} width={gutter}>
            {Array.from({ length: count }, (_, i) => (
              <Text key={i} color={color.codeLineNumber}>
                {String(i + 1).padStart(gutter - 1)}
              </Text>
            ))}
          </Box>
        )}
        <Box flexDirection="column" flexShrink={1}>
          {children}
        </Box>
      </Box>
    </Box>
  );
}
