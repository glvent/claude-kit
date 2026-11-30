// Every path veneer reads or writes outside the repo. Each has an environment
// override, so tests and dry runs can point the whole pipeline at a temp tree.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type Paths = {
  /** The repo root. */
  repo: string;
  /** The installed Claude Code binary, symlinks resolved. `VENEER_BINARY`. */
  binary: string;
  /** tweakcc's config dir. `VENEER_TWEAKCC_DIR`, default `~/.tweakcc`. */
  tweakcc: string;
  appliedJson: string;
  /** Claude Code's config dir. `VENEER_CLAUDE_DIR`, else `CLAUDE_CONFIG_DIR`, else `~/.claude`. */
  claudeDir: string;
  /** The tidy mod's hooks, where `sync` writes the generated tokens. */
  tidyHooks: string;
  /** tweakcc's own config, whose mapped fields `sync` writes. */
  tweakccConfig: string;
  /** RGB triples for the status line script, written by `sync`. */
  tokensSh: string;
  /** The patches the legacy adapter runs, read in place so edits there keep working until M4 ends. */
  legacyDir: string;
  /** Veneer's output dir. `VENEER_HOME`, default `<tweakcc>/veneer`. */
  home: string;
  baseBin: string;
  /** Repack target before the smoke test. Same volume as the install, so the swap is a rename. */
  nextBin: string;
  stateJson: string;
  reportJson: string;
  /** The component bundle the runtime in the binary loads. */
  bundle: string;
  /** Where the runtime in the binary reports its failures. */
  runtimeLog: string;
  lock: string;
  /** The reload mod shows this file as a toast. `VENEER_PATCH_ERROR`. */
  patchError: string;
  /** tweakcc's `dist` dir, which holds the native extract and repack. `VENEER_TWEAKCC_DIST`. */
  tweakccDist: string;
  /** `<legacyDir>/index.mjs`. */
  legacyIndex: string;
};

export function resolvePaths(env: NodeJS.ProcessEnv = process.env): Paths {
  const home = os.homedir();
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const tweakcc = env.VENEER_TWEAKCC_DIR || path.join(home, ".tweakcc");
  const out = env.VENEER_HOME || path.join(tweakcc, "veneer");
  const link = env.VENEER_BINARY || path.join(home, ".local/bin/claude");
  const claudeDir = env.VENEER_CLAUDE_DIR || env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
  return {
    repo,
    binary: fs.existsSync(link) ? fs.realpathSync(link) : link,
    tweakcc,
    claudeDir,
    tidyHooks: path.join(claudeDir, "mods/tidy/hooks"),
    tweakccConfig: path.join(tweakcc, "config.json"),
    tokensSh: path.join(out, "tokens.sh"),
    appliedJson: path.join(tweakcc, "applied.json"),
    legacyDir: path.join(tweakcc, "custom-patches"),
    home: out,
    baseBin: path.join(out, "base.bin"),
    nextBin: path.join(out, "next.bin"),
    stateJson: path.join(out, "state.json"),
    reportJson: path.join(out, "report.json"),
    bundle: path.join(out, "bundle.cjs"),
    runtimeLog: path.join(out, "runtime.log"),
    lock: path.join(out, "apply.lock"),
    patchError: env.VENEER_PATCH_ERROR || path.join(home, ".claude/state/reload/patch-error"),
    tweakccDist: env.VENEER_TWEAKCC_DIST || "/opt/homebrew/lib/node_modules/tweakcc/dist",
    legacyIndex: path.join(tweakcc, "custom-patches/index.mjs"),
  };
}
