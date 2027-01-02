// Text Claude Code draws itself, as the plugin has to match it. These are not
// part of the look: they change only when Claude Code's own wording does.

/** Between the segments of the footer hint. */
export const hintSeparator = " · ";

/** Segments and phrases of the footer hint that the skin takes out. */
export const hints = {
  artifacts: /^(?:(?:⧉|artifact) .{1,24}|\d+ artifacts)$/u,
  agents: /(?: · )?← for agents/g,
  interrupt: /esc to interrupt/gi,
  shell: /! for shell mode/gi,
  modeCycle: /\s*\(shift\+tab to cycle\)/gi,
  permissions: / permissions\b/g,
  paste: /paste again to expand/gi,
  pasting: /pasting(?:\.{3}|…)/gi,
};

/** A separator left at either end once a hint is taken out. */
export const strayHintSeparator = /^[·•] | [·•]$/g;

/** The status line's link that reloads the skin, with the separator before it. */
export const reloadMarker = /(?: · )?\x1b\]8;;claude-skin:\/\/command\/reload(?:\x07|\x1b\\)[^\x07\r\n]*?\x1b\]8;;(?:\x07|\x1b\\)/;
