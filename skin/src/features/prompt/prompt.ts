// The prompt bar: no border and no pointer, the bar filled with the color of a
// sent message, and the mode's icon at its left end.
import { color } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import { space } from "../../tokens/space.ts";
import type { BundleFeature } from "../feature.ts";

type Fullscreen = { fullscreen: boolean };

/**
 * The bar is three filled rows: a band above, the input row, a band below.
 * The bar has no margin of its own; the prompt column's stock marginTop:1 is
 * the one unfilled row above it, and a one-row overlay sits in it. Fullscreen
 * keeps its stock rules. The bands are padding, so a mouse selection skips
 * them, and a selection started in the input row stops at the row's padding,
 * so it covers and copies only the input's text. A banner (the viewed agent,
 * a tmux hint, the session's title) would swap the bands for rules, so it is
 * left out.
 */
export const promptBar = (): BundleFeature => ({
  name: "promptBar",
  host: [],
  gate: { "prompt.pointer": () => false, "prompt.banner": () => false },
  props: {
    "prompt.band": (stock) => ({
      borderColor: (stock as { borderColor?: string }).borderColor,
      backgroundColor: color.promptBackground,
      paddingX: space.promptPadX,
      minHeight: 1,
      noSelect: true,
    }),
    "prompt.row": (stock, ctx) =>
      (ctx as Fullscreen).fullscreen ? stock : { ...(stock as object), backgroundColor: color.promptBackground, paddingX: space.promptPadX, selectionScope: true },
  },
  // The wrap width loses the row's padding; otherwise unbroken text truncates
  // with an ellipsis. Fullscreen has no padding but keeps the one column the
  // legacy patch took.
  value: { "prompt.inset": (_, ctx) => ((ctx as Fullscreen).fullscreen ? 1 : space.promptPadX * 2) },
});

/** The permission mode's icon at the bar's left end. A mode with no icon of its own keeps the host's symbol. */
export const modeIcon = (): BundleFeature => ({
  name: "modeIcon",
  host: [],
  value: {
    "mode.icon": (_, ctx) => {
      const { mode, input, symbol } = ctx as { mode: string; input?: string; symbol: string };
      if (input === "bash") return glyph.shell;
      return (glyph.mode as Record<string, string>)[mode] ?? symbol;
    },
    "mode.iconColor": (stock, ctx) => ((ctx as { input?: string }).input === "bash" ? color.shellMode : stock),
  },
  // The icon shows the "!", so stock's own "!" before the input goes.
  gate: { "prompt.shellPrefix": () => false },
});

/** An empty input shows no "Try ..." example. */
export const placeholder = (): BundleFeature => ({
  name: "placeholder",
  host: [],
  value: { "prompt.placeholder": () => "" },
});
