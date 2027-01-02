import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SnapOptions } from "./snap.ts";

const DUMMY_KEY = "sk-ant-api03-claude-skin-snap-dummy-key-0000000000000000";

export type Prepared = { root: string; cwd: string; env: Record<string, string> };

/**
 * Builds a throwaway config and an environment from scratch. The child must
 * not inherit the parent's CLAUDE_* variables: they point it at the real config.
 */
export function prepare(opts: Pick<SnapOptions, "settings" | "seed" | "cwd" | "env">, version: string): Prepared {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-snap-"));
  const cfg = path.join(root, "cfg");
  const xdg = path.join(root, "xdg");
  const defaultCwd = path.join(root, "cwd");
  for (const d of [cfg, defaultCwd, path.join(xdg, "data"), path.join(xdg, "state"), path.join(xdg, "cache")])
    fs.mkdirSync(d, { recursive: true });
  const cwd = opts.cwd ?? defaultCwd;

  fs.writeFileSync(
    path.join(cfg, "settings.json"),
    JSON.stringify({ tui: "fullscreen", theme: "dark", spinnerTipsEnabled: false, ...opts.settings }, null, 2),
  );
  fs.writeFileSync(
    path.join(cfg, ".claude.json"),
    JSON.stringify(
      {
        numStartups: 5,
        hasCompletedOnboarding: true,
        customApiKeyResponses: { approved: [DUMMY_KEY.slice(-20)], rejected: [] },
        projects: { [fs.realpathSync(cwd)]: { hasTrustDialogAccepted: true } },
        lastReleaseNotesSeen: version,
        firstStartVersion: version,
        firstStartTime: "2026-01-01T00:00:00.000Z",
        opusProMigrationComplete: true,
        hasSeenAutoDefaultNotice: true,
        hasResetAutoModeOptInForDefaultOffer: true,
        officialMarketplaceAutoInstallAttempted: true,
        officialMarketplaceAutoInstalled: true,
        migrationVersion: 15,
      },
      null,
      2,
    ),
  );
  // The seed goes last so it can override the defaults above.
  if (opts.seed) fs.cpSync(opts.seed, cfg, { recursive: true, preserveTimestamps: true });

  const env: Record<string, string> = {};
  // CLAUDE_SKIN and CLAUDE_SKIN_HOME are read by the runtime inside the binary: the kill switch and the bundle dir.
  for (const k of ["PATH", "HOME", "USER", "LOGNAME", "SHELL", "TMPDIR", "CLAUDE_SKIN", "CLAUDE_SKIN_HOME"]) {
    const v = process.env[k];
    if (v !== undefined) env[k] = v;
  }
  Object.assign(env, {
    LANG: process.env.LANG || "en_US.UTF-8",
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
    CLAUDE_CONFIG_DIR: cfg,
    XDG_DATA_HOME: path.join(xdg, "data"),
    XDG_STATE_HOME: path.join(xdg, "state"),
    XDG_CACHE_HOME: path.join(xdg, "cache"),
    ANTHROPIC_API_KEY: DUMMY_KEY,
    DISABLE_INSTALLATION_CHECKS: "1",
    DISABLE_AUTOUPDATER: "1",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    ...opts.env,
  });
  return { root, cwd, env };
}
