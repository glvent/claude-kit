export const space = {
  headerRows: 1,
  headerInset: 1,
  /** The layout only shows its header slot from this many terminal rows. */
  headerMinRows: 15,
  directoryMax: 20,
  /** The session tabs row above the header, in a background session. */
  tabsRows: 1,
  /** Tabs past this many are left out; Option+1 to Option+9 reach the rest. */
  tabsMax: 9,
  tabTitleMax: 18,
  titleMax: 24,
  /** Fullscreen suggestion rows, fewer only when the terminal is short. */
  suggestionRows: 8,
  /** Terminal rows the suggestion list leaves for the 4-row prompt and its own top padding. */
  suggestionReserve: 5,
  /** Columns of fill on each side of the prompt bar's text. */
  promptPadX: 1,
  /** Columns of margin on each side of a transcript row that is not the user's own prompt. */
  messageInset: 2,
  /** Columns of fill on each side of a code panel's text. */
  codePanelPadX: 1,
  /** Columns between a plan's frame and its text, and between the frame and a choice's fill. */
  planPadX: 1,
  /** Columns of fill on each side of a choice under a plan. */
  planChoicePadX: 1,
  /** Columns of a choice's icon, the gap to its label included. */
  planChoiceIcon: 3,
  /** A code block numbers its lines from this many lines. */
  codeNumberedLines: 3,
};
