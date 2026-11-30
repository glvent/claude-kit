// Roles point at theme keys, so a look follows the active theme.
// `fixed` is the flagged exception: a literal that no theme key covers.
export const fixedColors: string[] = [];

export const key = (name: string): string => name;

export const fixed = (literal: string): string => {
  fixedColors.push(literal);
  return literal;
};

export const color = {
  title: key("claude"),
  titleShimmer: key("claudeShimmer"),
  directory: key("inactive"),
  branchDivider: key("subtle"),
  branch: key("text"),
  // The prompt's bar, drawn behind a sent message.
  promptBackground: key("userMessageBackground"),
  promptBackgroundHover: key("userMessageBackgroundHover"),
  // The input's chevron and cursor, and the chevron of a sent prompt.
  promptChevron: fixed("#f0a84a"),
  promptCursor: fixed("#f0a84a"),
  sentPromptChevron: fixed("#f0a84a"),
  // The text of a sent slash command row, around its gold name.
  sentPromptText: key("text"),
  // Highlights inside the input text.
  commandName: fixed("#ff9e64"),
  fileMention: fixed("#7aa2f7"),
  url: fixed("#7dcfff"),
  // The dot that opens a reply.
  replyBullet: key("success"),
  // The stripe on a /resume row.
  resumeStripe: key("composerSidebarBackground"),
  // The terminal's own background, which no theme names; fades blend toward it.
  terminalBackground: fixed("#181818"),
  // The effort border and effort hints.
  effortLow: key("cyan_FOR_SUBAGENTS_ONLY"),
  effortMedium: key("blue_FOR_SUBAGENTS_ONLY"),
  effortHigh: key("purple_FOR_SUBAGENTS_ONLY"),
  effortXhigh: key("pink_FOR_SUBAGENTS_ONLY"),
  effortMax: key("red_FOR_SUBAGENTS_ONLY"),
  // The status line's usage heat and test result.
  heatLow: fixed("#8ccf7e"),
  heatMid: fixed("#e0c27a"),
  heatHigh: fixed("#f2716a"),
  testsPass: fixed("#8ccf7e"),
  testsFail: fixed("#f2716a"),
};

export type Rgb = [number, number, number];

/** A literal token is `#rrggbb` or `rgb(r,g,b)`; anything else is a theme key. */
export const isLiteral = (token: string): boolean => parseColor(token) !== undefined;

export const parseColor = (value: string): Rgb | undefined => {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (hex) return [parseInt(hex[1] as string, 16), parseInt(hex[2] as string, 16), parseInt(hex[3] as string, 16)];
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(value);
  if (!rgb) return undefined;
  const out = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] as Rgb;
  return out.every((n) => n <= 255) ? out : undefined;
};

/** A token's color: its own literal, or the theme's value for its key. Undefined when the theme lacks the key. */
export const resolveColor = (token: string, themeColors: Record<string, string>): Rgb | undefined => {
  const own = parseColor(token);
  if (own) return own;
  if (!Object.hasOwn(themeColors, token)) return undefined;
  return parseColor(themeColors[token] as string);
};
