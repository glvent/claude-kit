// The suggestion list under the prompt.
import { space } from "../../tokens/space.ts";
import type { BundleFeature } from "../feature.ts";

/**
 * Fullscreen lists 8 suggestions on one line each, fewer only when a short
 * terminal cannot fit them. Stock caps it at 5 rows, and a row may take 2.
 */
export const suggestions = (): BundleFeature => ({
  name: "suggestions",
  host: [],
  value: {
    "suggestions.rows": (stock, ctx) =>
      Math.max(stock as number, Math.min(space.suggestionRows, (ctx as { rows: number }).rows - space.suggestionReserve)),
  },
  gate: { "suggestions.wrap": () => false },
});

/**
 * Only a "/" past the first character makes a long name a path, so
 * "/plugin:skill" loses its end and "/a/b/c" still loses its front.
 */
export const slashName = (): BundleFeature => ({
  name: "slashName",
  host: [],
  value: { "suggestion.path": (_, ctx) => (ctx as { text: string }).text.lastIndexOf("/") > 0 },
});
