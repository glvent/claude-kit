// Every path claude-skin reads or writes outside the repo. Each has an environment
// override, so tests and dry runs can point the whole pipeline at a temp tree.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type Paths = {
  /** The repo root. */
  repo: string;
  /** The installed Claude Code binary, symlinks resolved. `CLAUDE_SKIN_BINARY`. */
  binary: string;
  /** tweakcc's config dir. `CLAUDE_SKIN_TWEAKCC_DIR`, default `~/.tweakcc`. */
  tweakcc: string;
  appliedJson: string;
  /** Claude Code's config dir. `CLAUDE_SKIN_CLAUDE_DIR`, else `CLAUDE_CONFIG_DIR`, else `~/.claude`. */
  claudeDir: string;
  /** tweakcc's own config, whose mapped fields `sync` writes. */
  tweakccConfig: string;
  /** RGB triples for the status line script, written by `sync`. */
  tokensSh: string;
  /** Fallback patches tracked in this checkout. */
  legacyDir: string;
  /** Claude-skin's output dir. `CLAUDE_SKIN_HOME`, default `<tweakcc>/claude-skin`. */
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
  /** The reload mod shows this file as a toast. `CLAUDE_SKIN_PATCH_ERROR`. */
  patchError: string;
  /** The parent checkout’s compiled CLI and library. `CLAUDE_SKIN_TWEAKCC_DIST`. */
  tweakccDist: string;
  /** `<legacyDir>/index.mjs`. */
  legacyIndex: string;
};

export function resolvePaths(env: NodeJS.ProcessEnv = process.env): Paths {
  const home = os.homedir();
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const tweakcc = env.CLAUDE_SKIN_TWEAKCC_DIR || env.TWEAKCC_CONFIG_DIR || path.join(home, ".tweakcc");
  const out = env.CLAUDE_SKIN_HOME || path.join(tweakcc, "claude-skin");
  const tweakccConfig = path.join(tweakcc, "config.json");
  const configured = fs.existsSync(tweakccConfig) ? JSON.parse(fs.readFileSync(tweakccConfig, "utf8")).ccInstallationPath : null;
  const link = env.CLAUDE_SKIN_BINARY || env.TWEAKCC_CC_INSTALLATION_PATH || configured || path.join(home, ".local/bin/claude");
  const claudeDir = env.CLAUDE_SKIN_CLAUDE_DIR || env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
  return {
    repo,
    binary: fs.existsSync(link) ? fs.realpathSync(link) : link,
    tweakcc,
    claudeDir,
    tweakccConfig,
    tokensSh: path.join(out, "tokens.sh"),
    appliedJson: path.join(tweakcc, "applied.json"),
    legacyDir: path.join(repo, "legacy"),
    home: out,
    baseBin: path.join(tweakcc, "native-binary.backup"),
    nextBin: path.join(out, "next.bin"),
    stateJson: path.join(out, "state.json"),
    reportJson: path.join(out, "report.json"),
    bundle: path.join(out, "bundle.cjs"),
    runtimeLog: path.join(out, "runtime.log"),
    lock: path.join(out, "apply.lock"),
    patchError: env.CLAUDE_SKIN_PATCH_ERROR || path.join(claudeDir, "state/reload/patch-error"),
    tweakccDist: env.CLAUDE_SKIN_TWEAKCC_DIST || path.resolve(repo, "../dist"),
    legacyIndex: path.join(repo, "legacy/index.mjs"),
  };
}
