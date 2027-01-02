import { Box, Text } from "@host";
import type { FillProps } from "../../features/feature.ts";
import { color } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";

export type StickyPromptProps = {
  /** The pinned prompt's text. */
  text: string;
  /** Scrolls the transcript back to the prompt. */
  onClick: () => void;
  /** The left margin the layout gives the row. */
  leftMargin: number;
};

/**
 * The pinned prompt, drawn like a sent one: the message band with a blank line
 * above and below one line of text. Clicking it scrolls back.
 */
export function StickyPrompt({ text, onClick, leftMargin }: StickyPromptProps & FillProps) {
  return (
    <Box noSelect flexShrink={0} width="100%" height={3} paddingY={1} paddingLeft={leftMargin} paddingRight={1} backgroundColor={color.promptBackground} onClick={onClick}>
      <Text color={color.foldDim}>{glyph.prompt} </Text>
      <Box flexGrow={1} flexShrink={1}>
        <Text wrap="truncate-end">{text}</Text>
      </Box>
    </Box>
  );
}
