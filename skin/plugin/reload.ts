import { reloadMarker } from "../src/plugin/native.ts";

// StatusLine supports OSC 8 but cannot intercept a terminal link or draw a
// button. Move just the trusted status marker to the interactive prompt band.
export function withoutReload(text: string | null) {
  return text === null ? null : text.replace(reloadMarker, "");
}
