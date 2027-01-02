// The footer under the prompt: the prompt bar's mode icon names the mode, so
// the footer drops its mode box, and the hints the look already teaches go.
import { glyph } from "../../tokens/glyph.ts";
import type { BundleFeature } from "../feature.ts";

/**
 * The permission mode's box in the footer, its label without " permissions"
 * or " on", and the "(shift+tab to cycle)" hint. Shift+tab still cycles.
 */
export const modeLabel = (): BundleFeature => ({
  name: "modeLabel",
  host: [],
  value: {
    "mode.label": (stock) => (stock as string).replace(" permissions", ""),
    "mode.suffix": () => "",
  },
  gate: { "mode.cycleHint": () => false, "footer.mode": () => false },
});

/** The idle agents pill's "for agents" hint. The arrow key still opens them. */
export const agentsHint = (): BundleFeature => ({
  name: "agentsHint",
  host: [],
  gate: { "footer.agents": () => false },
});

/** The footer's artifacts pill and its separators. */
export const artifactsPill = (): BundleFeature => ({
  name: "artifactsPill",
  host: [],
  gate: { "footer.artifacts": () => false },
});

/** "esc to interrupt" while a turn runs. Esc still interrupts. */
export const interruptHint = (): BundleFeature => ({
  name: "interruptHint",
  host: [],
  gate: { "footer.interrupt": () => false },
});

/** "! for shell mode" in the footer: the mode icon shows "!" instead. */
export const shellHint = (): BundleFeature => ({
  name: "shellHint",
  host: [],
  gate: { "footer.shell": () => false },
});

/** The footer's hint and status on one row, split by the footer separator. */
export const footerRow = (): BundleFeature => ({
  name: "footerRow",
  host: [],
  value: { "footer.separator": () => ` ${glyph.footerSeparator} ` },
});
