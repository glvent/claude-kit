// /reload quits Claude Code and the shell wrapper starts it again on the same
// session, so the "Resume this session with:" block it prints on the way out
// is noise. A plain exit still prints it.
import fs from "node:fs";
import type { BundleFeature } from "../feature.ts";

/**
 * The handoff file the custom-commands /reload writes before it quits, at the
 * path its shell wrapper reads: `~/.claude/state/reload/<token>`.
 */
export const reloading = (env: NodeJS.ProcessEnv = process.env, exists: (p: string) => boolean = fs.existsSync): boolean => {
  const token = env.CLAUDE_RELOAD_TOKEN;
  if (!token || !env.HOME || /[/\\]/.test(token)) return false;
  return exists(`${env.HOME}/.claude/state/reload/${token}`);
};

/** Skip the resume hint when /reload is about to resume the session itself. */
export const quietReload = (opts: { reloading?: () => boolean } = {}): BundleFeature => {
  const now = opts.reloading ?? (() => reloading());
  return {
    name: "quietReload",
    host: [],
    gate: { "exit.resumeHint": (stock) => stock && !now() },
  };
};
