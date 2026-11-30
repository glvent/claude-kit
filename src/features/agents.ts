// The agents view.
import { glyph } from "../tokens/glyph.ts";
import type { BundleFeature } from "./feature.ts";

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
