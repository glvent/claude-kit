// Thumbnails of pasted images: above a sent prompt (see ../prompts.tsx) and
// above the prompt bar while the draft refers to them.
import type { ReactNode } from "react";
import { Box, type Store, useStore, useTerminalSize } from "@host";
import { wrappedRows } from "../../../text/cells.ts";
import { space } from "../../../tokens/space.ts";
import type { BundleFeature } from "../../feature.ts";
import { Thumbs } from "./Thumbs.tsx";
import { Viewer, dimWhileShown } from "./Viewer.tsx";

type Draft = { value: string };

/** What the `prompt.above` slot hands over: the prompt's store and the engine's own row. */
export type AboveProps = { draft: Store<Draft>; stock: () => ReactNode };

// Rows below the thumbnails that are not the draft's own: the bar's unfilled
// row above it and its two bands, the status line, and one transcript row.
const BAR_CHROME = 5;
// The thumbnail's border, top and bottom.
const THUMB_BORDER = 2;
// The mode icon and its space at the bar's left end.
const MODE_ICON = 2;

/**
 * The most rows a draft thumbnail may take: what the screen has left once the
 * prompt bar has the rows its draft wraps to, at most 8. Under 2 there is no
 * room, and the bar draws no thumbnails, so it never pushes the status line
 * off the screen.
 */
export const draftThumbRows = (value: string, columns: number, rows: number): number => {
  const lines = wrappedRows(value, columns - 2 * space.promptPadX - MODE_ICON);
  const room = Math.min(8, rows - BAR_CHROME - THUMB_BORDER - lines);
  return room < 2 ? 0 : room;
};

/** The draft's thumbnails above whatever the prompt bar already shows above itself. */
export function AboveThumbs({ draft, stock }: AboveProps) {
  const value = useStore(draft, (s) => s.value);
  const { columns, rows } = useTerminalSize();
  const maxRows = draftThumbRows(value, columns, rows);
  return (
    <Box flexDirection="column">
      {maxRows > 0 && <Thumbs text={value} width={columns - 4} maxRows={maxRows} variant="draft" />}
      {stock()}
    </Box>
  );
}

/** Thumbnails of the `[Image #N]` a prompt draft refers to, above the prompt bar; a clicked one opens large over the dimmed screen. */
export const tidyImages = (): BundleFeature => ({
  name: "tidyImages",
  host: ["jsx", "jsxs", "Box", "Text", "useStore", "useTerminalSize", "sessionId"],
  fill: { "prompt.above": AboveThumbs, overlay: Viewer },
  value: { "screen.dim": dimWhileShown },
});
