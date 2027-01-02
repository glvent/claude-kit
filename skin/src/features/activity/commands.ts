import { CommandText } from "../../components/activity/CommandText.tsx";
import type { BundleFeature } from "../feature.ts";

type OutputCtx = { content: string; command: string | undefined };

/** Output with something on stderr: a failed command keeps the row that says why. */
const hasStderr = (content: string): boolean => /<local-command-stderr>\s*\S/.test(content);

/**
 * No output row under a sent slash command ("Resume cancelled", "Set model
 * to ...", /cost totals), unless the command wrote to stderr. The model still
 * receives the output.
 */
export const commandOutput = (): BundleFeature => ({
  name: "commandOutput",
  host: [],
  gate: { "command.output": (stock, ctx) => stock && hasStderr((ctx as OutputCtx).content) },
});

/** A sent `/resume foo` row shows `/resume` the way the prompt bar's highlighter does. */
export const commandGold = (): BundleFeature => ({
  name: "commandGold",
  host: ["jsx", "jsxs", "Text"],
  fill: { "command.text": CommandText },
});
