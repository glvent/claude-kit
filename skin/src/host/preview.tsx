// `@host` under `claude-skin preview`: the test host, except that Text draws theme
// keys in the active theme's colors. A key the theme does not set draws in
// the terminal's default color. The host's Box takes no colors.
import { Text as InkText } from "ink";
import type { Host } from "./types.ts";

export * from "./testing.tsx";

/** Theme key to color; `claude-skin preview` sets it before the first render. */
export const theme: Record<string, string> = {};

/** A theme key's color, or a color ink already takes, or undefined. */
export const resolve = (c: string | undefined): string | undefined => {
  if (c === undefined) return undefined;
  if (Object.hasOwn(theme, c)) return theme[c];
  // Hex, rgb() and ansi names are ink's own; anything else is a key this theme leaves to the default.
  return /^(?:#|rgb\(|ansi256\()/.test(c) || /^(?:black|red|green|yellow|blue|magenta|cyan|white|gray|grey)(?:Bright)?$/.test(c)
    ? c
    : undefined;
};

export const Text: Host["Text"] = ({ color, backgroundColor, ...props }) => (
  <InkText {...props} color={resolve(color)} backgroundColor={resolve(backgroundColor)} />
);
