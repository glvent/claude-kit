import { Box } from "@host";
import type { FillProps } from "../features/feature.ts";
import { color } from "../tokens/color.ts";
import { space } from "../tokens/space.ts";

/** A block of code on a shaded panel that fits its text, with a column of fill on each side. */
export function CodePanel({ stock }: FillProps) {
  return (
    <Box alignSelf="flex-start" backgroundColor={color.codePanel} paddingX={space.codePanelPadX}>
      {stock()}
    </Box>
  );
}
