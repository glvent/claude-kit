export const glyph = {
  crumb: "›",
  branchDivider: "│",
  ellipsis: "…",
  // Between the parts of a /resume row's metadata.
  metaSeparator: "·",
  // Between footer hints, and between status line segments.
  footerSeparator: "•",
  statusSeparator: "⬥",
  // Before a reply's first line, in place of the engine's ⏺.
  replyBullet: "●",
  // Before a sent prompt.
  sentPrompt: ">",
  // Before a finished agent, and before one with unread output.
  agentDone: "✻",
  agentUnread: "✢",
  // The mode's icon at the left of the prompt bar: Phosphor fill glyphs from the Pi Icons font.
  mode: {
    default: "\u{1043e8}", // question
    plan: "\u{10431a}", // map-trifold
    acceptEdits: "\u{10434c}", // note-pencil
    auto: "\u{1046a2}", // sparkle
    bypassPermissions: "\u{1042de}", // lightning
    dontAsk: "\u{1043de}", // prohibit
  },
  // Before a run's line, and before a tool with no icon of its own: Nerd Font glyphs one cell wide.
  toolRun: "\u{f09fe}", // layers outline
  // After a run's line: folded, then unfolded.
  runFolded: "›",
  runOpen: "⌄",
  toolOther: "\u{f0be0}", // wrench
  tool: {
    Bash: "", // dollar sign
    Read: "", // open book
    Edit: "\u{f0cb6}", // pencil
    Write: "\u{f0eed}", // new file
    Grep: "\u{f0349}", // magnifier
    Glob: "\u{f0dcf}", // open folder
    Fetch: "\u{f0b7d}", // cloud download
    Search: "\u{f059f}", // globe
    Agent: "\u{f000f}", // people
    Todos: "\u{f0756}", // checklist
    Skill: "\u{f0068}", // magic wand
    Ask: "\u{f0186}", // speech bubble with question mark
  },
};
