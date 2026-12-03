// The end of a turn: no spinner line, and a short line in place of the
// engine's turn-duration line.
import { Box, Text } from "@host";
import type { ReactNode } from "react";
import { glyph } from "../../tokens/glyph.ts";
import type { BundleFeature, RenderProps } from "../feature.ts";

/** `24s`, `1m 40s`, `1h 2m 5s`, the way the engine formats a turn's duration. */
export const duration = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

type TurnDurationProps = { durationMs: number; isExpanded?: boolean; waitingFor?: unknown };

/**
 * The line that closes a turn (`Worked for 1m 40s - done 7:01 AM - ...`)
 * becomes `Thought for 1m 40s`. The ctrl+o transcript and the line waiting on
 * background agents keep the engine's line.
 */
export function TurnLine({ props, stock }: RenderProps<TurnDurationProps>): ReactNode {
  if (props.isExpanded === true || props.waitingFor !== undefined) return stock();
  return (
    <Box marginTop={1}>
      <Text dimColor>{`${glyph.thought} Thought for ${duration(props.durationMs)}`}</Text>
    </Box>
  );
}

/** The spinner line ("Thinking...") above the prompt: an empty box on the terminal. */
export function NoSpinner({ input, stock }: RenderProps): ReactNode {
  return input.surface === "terminal" ? <Box /> : stock();
}

export const tidySpinner = (): BundleFeature => ({
  name: "tidySpinner",
  host: ["jsx", "Box"],
  fill: { "render.Spinner": NoSpinner },
});

export const tidyDuration = (): BundleFeature => ({
  name: "tidyDuration",
  host: ["jsx", "Box", "Text"],
  fill: { "render.TurnDuration": TurnLine },
});
