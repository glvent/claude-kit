// Thumbnails of pasted images: above a sent prompt (see ../prompts.tsx) and
// above the prompt bar while the draft refers to them.
import type { ReactNode } from "react";
import { Box, type Store, useStore, useTerminalSize } from "@host";
import type { BundleFeature } from "../../feature.ts";
import { Thumbs } from "./Thumbs.tsx";
import { Viewer, dimWhileShown } from "./Viewer.tsx";

type Draft = { value: string };

/** What the `prompt.above` slot hands over: the prompt's store and the engine's own row. */
export type AboveProps = { draft: Store<Draft>; stock: () => ReactNode };

/** The draft's thumbnails above whatever the prompt bar already shows above itself. */
export function AboveThumbs({ draft, stock }: AboveProps) {
  const value = useStore(draft, (s) => s.value);
  const { columns, rows } = useTerminalSize();
  return (
    <Box flexDirection="column">
      <Thumbs text={value} width={columns - 4} maxRows={Math.max(2, Math.min(8, rows - 4))} variant="draft" />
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
