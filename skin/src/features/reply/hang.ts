// A wrapped paragraph row starts 2 columns in (a hanging indent), so a reply
// line that wraps can't be mistaken for the next line. The `markdown.wrap` slot
// picks Ink's hanging wrap modes, which src/patch/slots/reply/hang.ts adds.
import type { BundleFeature } from "../feature.ts";

/** The hanging mode for a stock wrap mode, or the mode itself when it has none. */
export function hangMode(stock: unknown): unknown {
  if (stock === undefined || stock === "wrap") return "wrap-hang";
  if (stock === "wrap-stream") return "wrap-stream-hang";
  return stock;
}

export const hangingIndent = (): BundleFeature => ({
  name: "hangingIndent",
  host: [],
  value: { "markdown.wrap": (stock) => hangMode(stock) },
});
