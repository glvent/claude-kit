// Notices and rows the look hides. Each is a gate; the stock element draws
// only when its callback says so.
import type { BundleFeature } from "../feature.ts";

/** The "effort: <level> /effort" notification the prompt posts when the effort level changes. */
export const effortHint = (): BundleFeature => ({
  name: "effortHint",
  host: [],
  gate: { "notice.effort": () => false },
});

/** The "plugin panel hidden" row of a collapsed mod panel; its shortcut still reopens it. */
export const panelMarker = (): BundleFeature => ({
  name: "panelMarker",
  host: [],
  gate: { "panel.marker": () => false },
});

/** The "[Image #N]" row under a sent prompt: the prompt text already names the image. */
export const imageRow = (): BundleFeature => ({
  name: "imageRow",
  host: [],
  gate: { "image.row": () => false },
});

/**
 * The token warning, hidden only while auto-compact is on: the status line
 * shows that percentage instead. With auto-compact off it is the red
 * "Context low" warning, and it stays.
 */
export const compactNotice = (): BundleFeature => ({
  name: "compactNotice",
  host: [],
  gate: { "notice.compact": (_, ctx) => !(ctx as { autoCompact: boolean }).autoCompact },
});

/** The notices drawn over the prompt's top rule: login, auto-update, API key status. */
export const promptOverlay = (): BundleFeature => ({
  name: "promptOverlay",
  host: [],
  gate: { "prompt.overlay": () => false },
});

/** The dim "paste again to expand" hint after a collapsed paste. Pasting again still expands. */
export const pasteHint = (): BundleFeature => ({
  name: "pasteHint",
  host: [],
  gate: { "paste.hint": () => false },
});

/** The dim "Pasting..." notice while a paste, such as an image, is read in. */
export const pastingHint = (): BundleFeature => ({
  name: "pastingHint",
  host: [],
  gate: { "paste.pending": () => false },
});

/**
 * The session name's banner over the prompt, which swaps the filled bar for
 * two rules. The header already shows the name. A banner for --agent, or for
 * a subagent being viewed, still draws.
 */
export const sessionBanner = (): BundleFeature => ({
  name: "sessionBanner",
  host: [],
  gate: { "session.banner": () => false },
});
