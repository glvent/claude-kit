// Roles point at theme keys, so a look follows the active theme.
// `fixed` is the flagged exception: a palette color that no theme key covers.
import { palette } from "./palette.ts";

export const fixedColors: string[] = [];

export const key = (name: string): string => name;

export const fixed = (literal: string): string => {
  fixedColors.push(literal);
  return literal;
};

/** Backgrounds of terminals that differ from the default, by TERM_PROGRAM. */
export const terminalBackgrounds: Record<string, string> = { zed: palette.grey500 };

export const color = {
  title: key("claude"),
  titleShimmer: key("claudeShimmer"),
  directory: key("inactive"),
  branchDivider: key("subtle"),
  branch: key("text"),
  // The session tabs above the header: this session's tab, the others, and a
  // busy or waiting session's dot.
  tabActive: key("text"),
  tabActiveBackground: key("userMessageBackground"),
  tabInactive: key("inactive"),
  tabBusy: key("claude"),
  tabWaiting: key("warning"),
  // The prompt's bar, drawn behind a sent message.
  promptBackground: key("userMessageBackground"),
  promptBackgroundHover: key("userMessageBackgroundHover"),
  // A hovered row of the agents list: between the prompt bar and the section's own background.
  agentRowHover: fixed(palette.grey400),
  // The input's chevron and cursor, and the chevron of a sent prompt.
  promptChevron: fixed(palette.amber),
  promptCursor: fixed(palette.amber),
  sentPromptChevron: fixed(palette.amber),
  // The text of a sent slash command row, around its gold name.
  sentPromptText: key("text"),
  // Highlights inside the input text.
  commandName: fixed(palette.orange),
  fileMention: fixed(palette.blue),
  url: fixed(palette.sky),
  // Three neutral levels for a reply's text, brightest first: the answer
  // line, bold text and headings; the rest of the prose; italic text,
  // blockquotes and asides in parentheses. Body and dim lean warm, toward
  // the theme's own text, and bright stays white so it stands out.
  textBright: fixed(palette.white),
  textBody: fixed(palette.warm200),
  textDim: fixed(palette.warm400),
  // The dot that opens a reply.
  replyBullet: fixed(palette.grey200),
  // The "-" before an unordered list item in a reply.
  listMarker: fixed(palette.grey200),
  // The stripe on a /resume row.
  resumeStripe: key("composerSidebarBackground"),
  // The keyboard-focused model in the model picker.
  modelPickerFocus: key("selectionBg"),
  // The panel behind a reply line that is only inline code, such as a
  // `! command` to run: the background of a sent `!` bash row.
  codePanel: key("bashMessageBackgroundColor"),
  // Syntax colors for a fenced code block in a reply, by highlight.js scope:
  // keywords; strings; numbers and literals such as true and null; function
  // names; types and classes; built-ins such as console; properties and
  // attributes; regular expressions; markup tag names and removed lines;
  // comments, drawn italic too; text set back to plain, such as a template
  // string's ${...}. Unscoped code keeps the terminal's own color.
  codeKeyword: fixed(palette.purple),
  codeString: fixed(palette.green),
  codeNumber: fixed(palette.orange),
  codeFunction: fixed(palette.blue),
  codeType: fixed(palette.cyan),
  codeBuiltin: fixed(palette.sky),
  codeProperty: fixed(palette.teal),
  codeRegexp: fixed(palette.mint),
  codeTag: fixed(palette.pink),
  codeComment: fixed(palette.warm400),
  codePlain: fixed(palette.warm100),
  // A code block's language name above its code, and its line numbers.
  codeLabel: fixed(palette.warm400),
  codeLineNumber: fixed(palette.warm500),
  // Inline code by kind: a shell command, a flag such as --cols. A function
  // call, a type and a constant take the code block's function, type and
  // number colors. Any other span keeps stock's color.
  inlineCommand: fixed(palette.green),
  inlineFlag: fixed(palette.gold),
  // The prompt bar's "!" icon in shell mode: stock's shell-mode accent.
  shellMode: key("bashBorder"),
  // The terminal's own background, which no theme names; fades blend toward it.
  // Ghostty draws #161616; Zed's terminal draws its theme's #202020.
  terminalBackground: fixed(terminalBackgrounds[process.env.TERM_PROGRAM?.toLowerCase() ?? ""] ?? palette.grey700),
  // Fold lines and fold hints (tool runs, sent prompts, code blocks): a dim
  // run at rest, a dim run under the pointer, and the hint's words.
  foldDim: key("inactive"),
  foldHot: key("text"),
  foldHint: key("subtle"),
  // A run of tool calls drawn as a tree: the header's fold arrow and count,
  // the rail, a row's icon, a finished row's label, the label of a failed or
  // live row and of any row under the pointer, the number and unit of a row's
  // outcome, and a live call's mark, branch and words.
  toolArrow: fixed(palette.warm300),
  toolCount: fixed(palette.white),
  toolRail: fixed(palette.grey200),
  toolIcon: fixed(palette.warm400),
  toolLabel: fixed(palette.warm200),
  toolLabelLit: fixed(palette.white),
  toolNumber: fixed(palette.warm300),
  toolUnit: fixed(palette.warm400),
  toolRunning: fixed(palette.amber),
  // A failed tool call, and an edit's added and removed line counts.
  toolError: key("error"),
  statAdded: key("success"),
  statRemoved: key("error"),
  // An image thumbnail's border, then under the pointer.
  thumbBorder: key("subtle"),
  thumbBorderHover: fixed(palette.white),
  // The open image's dialog: its title, its size and the close mark.
  viewerTitle: key("text"),
  viewerHint: key("subtle"),
  viewerClose: key("inactive"),
  // The screen behind the dialog darkens toward the scrim and keeps a share
  // of its own color; text in the default color turns scrim text. The
  // dialog's fill is the scrim too, so it has no edge.
  viewerScrim: fixed(palette.grey800),
  viewerScrimText: fixed(palette.grey300),
  // Text in the default color, as the blurred picture of the screen behind
  // the dialog draws it before it darkens toward the scrim.
  viewerBlurText: fixed(palette.grey100),
  // The text of a color drawn on its own color: dark on light colors, light on dark ones.
  swatchDark: fixed(palette.grey600),
  swatchLight: fixed(palette.white),
  // The plan to approve: its frame and the frame's title; a choice, then the
  // chosen one's fill, text and icon; the icon of a chosen one that skips
  // every permission check; and the hint under typed feedback.
  planFrame: key("subtle"),
  planTitle: key("permission"),
  planChoice: key("inactive"),
  planChoiceFill: key("userMessageBackground"),
  planChoiceText: fixed(palette.white),
  planChoiceIcon: fixed(palette.amber),
  planChoiceDanger: key("error"),
  planHint: key("inactive"),
  // The effort border and effort hints.
  effortLow: key("cyan_FOR_SUBAGENTS_ONLY"),
  effortMedium: key("blue_FOR_SUBAGENTS_ONLY"),
  effortHigh: key("purple_FOR_SUBAGENTS_ONLY"),
  effortXhigh: key("pink_FOR_SUBAGENTS_ONLY"),
  effortMax: key("red_FOR_SUBAGENTS_ONLY"),
  // The status line's usage heat and test result.
  heatLow: fixed(palette.green),
  heatMid: fixed(palette.gold),
  heatHigh: fixed(palette.coral),
  testsPass: fixed(palette.green),
  testsFail: fixed(palette.coral),
};

export type Rgb = [number, number, number];

/** The color as `rgb(r,g,b)`, the form tweakcc and the plugin API take. */
export const css = (c: Rgb): string => `rgb(${c.join(",")})`;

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
