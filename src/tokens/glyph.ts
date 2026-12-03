export const glyph = {
  crumb: "›",
  branchDivider: "│",
  // Between the header's branch and its PR link.
  prDivider: "·",
  ellipsis: "…",
  // Before a session tab's title while the session works, or waits on you.
  tabBusy: "●",
  tabWaiting: "●",
  // Between the parts of a /resume row's metadata.
  metaSeparator: "·",
  // Between footer hints, and between status line segments.
  footerSeparator: "•",
  statusSeparator: "⬥",
  // Before a reply's first line, in place of the engine's ⏺.
  replyBullet: "⦁",
  // Before a sent prompt.
  sentPrompt: ">",
  // Before a finished agent, and before one with unread output.
  agentDone: "✻",
  agentUnread: "✢",
  // The mode's icon at the left of the prompt bar: Phosphor fill glyphs from the Pi Icons font, the only filled ones.
  mode: {
    default: "\u{1043e8}", // question
    plan: "\u{10431a}", // map-trifold
    acceptEdits: "\u{10434c}", // note-pencil
    auto: "\u{1046a2}", // sparkle
    bypassPermissions: "\u{1042de}", // lightning
    dontAsk: "\u{1043de}", // prohibit
  },
  // Before a run's line, before a tool with no icon of its own, and before each tool: Phosphor regular (outlined) glyphs from the Pi Icons font.
  toolRun: "\u{100466}", // stack
  // After a run's line: folded, then unfolded.
  runFolded: "›",
  runOpen: "⌄",
  toolOther: "\u{1005d4}", // wrench
  tool: {
    Bash: "\u{100550}", // currency-dollar
    Read: "\u{1000e6}", // book-open
    Edit: "\u{1003b4}", // pencil-simple
    Write: "\u{100236}", // file-plus
    Grep: "\u{10030c}", // magnifying-glass
    Glob: "\u{100256}", // folder-open
    Fetch: "\u{1001ac}", // cloud-arrow-down
    Search: "\u{100288}", // globe
    Agent: "\u{10068e}", // users-three
    Todos: "\u{100adc}", // list-checks
    Skill: "\u{1006b6}", // magic-wand
    Ask: "\u{100608}", // seal-question
  },
  // Before a sent prompt's block, then its fold hint: folded, then unfolded. Phosphor regular (outlined).
  prompt: "\u{10013a}", // caret-right
  promptFolded: "\u{10013a}", // caret-right
  promptOpen: "\u{100136}", // caret-down
  // A long code block's fold hint: folded, then unfolded.
  codeFolded: "\u25b8",
  codeOpen: "\u25be",
  // Before the count of lines an edit removed, as in `+3 −1`.
  removed: "\u2212",
  // Before "Thought for …": Phosphor regular (outlined).
  thought: "\u{10074e}", // brain
  // Inside an open tool row's body: the rule between its input and output, a running call's branch under a folded run, and the chips that page an open run's rows.
  rule: "\u2500",
  branch: "\u2514",
  pageUp: "\u2191",
  pageDown: "\u2193",
  // An asked question's options in an open Ask row: unpicked and picked, single choice then multiple.
  radioOff: "\u25cb",
  radioOn: "\u25cf",
  checkOff: "\u2610",
  checkOn: "\u2612",
  // Before each item of an open Todos row: done, in progress, waiting.
  todoDone: "\u2713",
  todoActive: "\u25b8",
  todoWaiting: "\u25cb",
};
