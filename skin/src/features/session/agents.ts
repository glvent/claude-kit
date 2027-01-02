// The agents view.
import { color } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import type { BundleFeature } from "../feature.ts";

/** Fixed icons for finished sessions and ones with unread output, whatever the spinner's frames. */
export const agentIcons = (): BundleFeature => ({
  name: "agentIcons",
  host: [],
  value: { "agent.icon": (_, ctx) => ((ctx as { kind: "done" | "unread" }).kind === "done" ? glyph.agentDone : glyph.agentUnread) },
});

/** A row's summary drops markdown's "**" and backticks, which show raw in plain text. */
export const agentSummary = (): BundleFeature => ({
  name: "agentSummary",
  host: [],
  value: { "agent.summary": (stock) => (stock as string).replace(/\*\*|`/g, "") },
});

/**
 * A hovered row of the agents list fills the section's full width, in a tint
 * between the prompt bar and the section's own background.
 */
export const agentRowHover = (): BundleFeature => ({
  name: "agentRowHover",
  host: [],
  value: { "agent.hover": (stock, ctx) => ((ctx as { row: boolean }).row ? color.agentRowHover : stock) },
  props: { "agent.hover": (_, ctx) => ((ctx as { row: boolean }).row ? { width: "100%", alignSelf: "stretch" } : {}) },
});
