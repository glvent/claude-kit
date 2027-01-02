export const glyph = {
  crumb: "›",
  // Before the header's branch: Phosphor fill from the Pi Icons font.
  gitBranch: "\u{104278}", // git-branch
  // Between the header's branch and its PR link.
  prDivider: "·",
  // Between the header's title and its branch.
  titleDivider: "│",
  ellipsis: "…",
  // Before a session tab's title while the session works, or waits on you.
  tabBusy: "\u{100b44}", // circle-notch
  tabWaiting: "\u{1005e8}", // bell-ringing
  // Between the parts of a /resume row's metadata.
  metaSeparator: "·",
  // Between footer hints, and between status line segments.
  footerSeparator: "•",
  statusSeparator: "⬥",
  // Before a reply's first line, in place of the engine's ⏺.
  replyBullet: "\u{1067a2}", // px.status.active (Pi Icons Rex): solid dot, 0.415em wide, between • (0.24em) and ● (0.62em) in JetBrains Mono
  // Before a sent prompt.
  sentPrompt: "\u{10013a}", // caret-right
  // Before a finished agent, and before one with unread output.
  agentDone: "\u{100184}", // check-circle
  agentUnread: "\u{10016c}", // chat-circle-dots
  // The mode's icon at the left of the prompt bar: Phosphor fill glyphs from the Pi Icons font.
  mode: {
    default: "\u{1043d0}", // play
    plan: "\u{104398}", // paper-plane-tilt
    acceptEdits: "\u{100182}", // check (regular, outline)
    auto: "\u{1000aa}", // asterisk (regular, outline)
    bypassPermissions: "\u{1046a6}", // fast-forward
    dontAsk: "\u{104608}", // seal-question
  },
  // The prompt bar's icon in shell mode, in place of the mode's icon.
  shell: "!",
  // A run header's icon: Phosphor fill from the Pi Icons font.
  toolRun: "\u{10038c}", // nut
  // A run of tool calls is a tree: a rail drops from its header's icon
  // (toolRun) and branches to each call, the last branch closing it. The
  // header's fold arrow (runOpen, runFolded) ends its line. The rail past an
  // open row's body is a left border.
  railBranch: "├",
  railLast: "╰",
  railStem: "─",
  // Between the parts of a run header's summary, as in `1 failed · 1 running`.
  runSummarySeparator: "·",
  // Between the name of a tool that has no icon of its own and its row's label.
  runLabelSeparator: "·",
  // An open row's fold hint: folded, then unfolded. Phosphor fill glyphs from the Pi Icons font.
  runFolded: "\u{10013a}", // caret-right
  runOpen: "\u{100136}", // caret-down
  // Before a tool with no icon of its own, and before each tool.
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
  // Before a sent prompt's block, then its fold hint: folded, then unfolded. Phosphor fill.
  prompt: "\u{10013a}", // caret-right
  promptFolded: "\u{10013a}", // caret-right
  promptOpen: "\u{100136}", // caret-down
  // A long code block's fold hint: folded, then unfolded.
  codeFolded: "\u{10013a}", // caret-right
  codeOpen: "\u{100136}", // caret-down
  // Before the count of lines an edit removed, as in `+3 −1`.
  removed: "\u2212",
  // Before "Thought for …": Phosphor fill.
  thought: "\u{10074e}", // brain
  // Inside an open tool row's body: the rule between its input and output, and the chips that page an open run's rows.
  rule: "\u2500",
  pageUp: "\u{10008e}", // arrow-up
  pageDown: "\u{10003e}", // arrow-down
  // An asked question's options in an open Ask row: unpicked and picked, single choice then multiple.
  radioOff: "\u{10018a}", // circle
  radioOn: "\u{100b08}", // radio-button
  checkOff: "\u{10045e}", // square
  checkOn: "\u{100186}", // check-square
  // Before each item of an open Todos row: done, in progress, waiting.
  todoDone: "\u{100184}", // check-circle
  todoActive: "\u{10018c}", // circle-half
  todoWaiting: "\u{10018a}", // circle
  // Before each way to answer a plan: approve and skip every check, accept
  // edits, use auto mode or ask each time; refine it in the cloud; and reply.
  plan: {
    bypassPermissions: "\u{1046a6}", // fast-forward
    acceptEdits: "\u{100adc}", // list-checks
    auto: "\u{1000aa}", // asterisk (regular, outline)
    default: "\u{100182}", // check (regular, outline)
    cloud: "\u{100288}", // globe
    feedback: "\u{1003b4}", // pencil-simple
  },
  // The plan's frame where the choices start: a rule that joins both sides.
  planFrame: {
    topLeft: "├",
    top: "─",
    topRight: "┤",
    left: "│",
    right: "│",
    bottomLeft: "╰",
    bottom: "─",
    bottomRight: "╯",
  },
  // The close mark at the top right of the open image's dialog.
  viewerClose: "✕",
  // Between an image's width and height.
  times: "×",
};
