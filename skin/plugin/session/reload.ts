// Rebuilds the skin and reloads the plugin from inside the session.
import type { EngineInterface } from "claude-code";
import { reloadMarker } from "../../src/plugin/native.ts";
import { enabled } from "../shared.ts";
import type { Heading } from "./header.ts";

declare const __BRIDGE__: string[];
declare const __CONFIG__: string[];
/** Runs the launcher's fixed Node helper. */
export const bridge = __BRIDGE__;

export async function rebuild($: EngineInterface, session: Heading) {
  try {
    const id = await $.session.id();
    const built = await $.process.run([...bridge, "reload", ...__CONFIG__, id], { timeoutMs: 8000 });
    if (built.exitCode === 0) {
      if (enabled("header"))
        await $.state
          .set({ plugin: "tweakcc-skin", key: "heading" }, { id, title: session.title, branch: session.branch })
          .catch(() => undefined);
      return true;
    }
  } catch {
    // A missing checkout or a timeout must leave the current plugin running.
  }
  $.ui.toast("Skin build failed. Keeping the previous skin.");
  return false;
}

// A plugin's own command.run never re-enters its hooks. Build before queuing
// the native reload, after the initiating command has returned.
export async function reload($: EngineInterface, session: Heading) {
  if (!(await rebuild($, session))) return;
  $.clock.after(0, () => {
    void $.command.run({ command: "reload-plugins", args: "" }).catch((error: unknown) => {
      // A successful reload unloads this very worker and rejects pending calls.
      if (!String(error).includes("unloaded")) $.ui.toast("Could not reload plugins.");
    });
  });
}

// StatusLine supports OSC 8 but cannot intercept a terminal link or draw a
// button. Move just the trusted status marker to the interactive prompt band.
export function withoutReload(text: string | null) {
  return text === null ? null : text.replace(reloadMarker, "");
}
