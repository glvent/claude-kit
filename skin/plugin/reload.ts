// StatusLine supports OSC 8 but cannot intercept a terminal link or draw a
// button. Move just the trusted status marker to the interactive prompt band.
const marker = /(?: · )?\x1b\]8;;claude-skin:\/\/command\/reload(?:\x07|\x1b\\)[^\x07\r\n]*?\x1b\]8;;(?:\x07|\x1b\\)/;
export function withoutReload(text: string | null) {
  return text === null ? null : text.replace(marker, "");
}
