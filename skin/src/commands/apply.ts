// All entry points use the fork's normal --apply path. A preview uses an
// isolated config because upstream updates backup and prompt metadata on startup.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Paths } from "../paths.ts";
import type { Report } from "../types.ts";
import { summarize } from "../install/report.ts";

export type ApplyOptions = { strict: boolean; out: string | null; log: (line: string) => void };

export function invoke(paths: Paths, args: string[], env: NodeJS.ProcessEnv = {}): string {
  const result = spawnSync(process.execPath, [path.join(paths.tweakccDist, "index.mjs"), ...args], {
    encoding: "utf8", maxBuffer: 8 << 20,
    env: {
      ...process.env, TWEAKCC_CONFIG_DIR: paths.tweakcc, TWEAKCC_CC_INSTALLATION_PATH: paths.binary,
      CLAUDE_CONFIG_DIR: paths.claudeDir, CLAUDE_SKIN_HOME: paths.home, ...env,
    },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "tweakcc exited " + result.signal).trim().slice(-1800));
  return result.stdout;
}

export function isolated(paths: Paths, source: string, run: (trial: Paths) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tweakcc-preview-"));
  try {
    const tweakcc = path.join(dir, "config");
    fs.mkdirSync(tweakcc);
    for (const name of ["config.json", "flow-icons", "system-prompts", "prompt-data-cache", "systemPromptAppliedHashes.json", "systemPromptOriginalHashes.json"]) {
      const from = path.join(paths.tweakcc, name);
      if (fs.existsSync(from)) fs.cpSync(from, path.join(tweakcc, name), { recursive: true, dereference: true });
    }
    const binary = path.join(dir, "claude");
    fs.copyFileSync(source, binary, fs.constants.COPYFILE_FICLONE);
    const home = path.join(tweakcc, "claude-skin");
    run({ ...paths, binary, home, tweakcc, claudeDir: path.join(dir, "claude-config"), reportJson: path.join(home, "report.json") });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export async function apply(paths: Paths, opts: ApplyOptions, checkSource?: string): Promise<number> {
  const { out, log } = opts;
  const preview = out !== null || checkSource !== undefined;
  try {
    if (out && (fs.existsSync(out) || fs.existsSync(out + ".report.json"))) throw new Error("Choose an unused output path");
    let code = 0;
    const run = (target: Paths) => {
      invoke(target, ["--apply", "-y"], {
        TWEAKCC_SKIN_STRICT: opts.strict ? "1" : process.env.TWEAKCC_SKIN_STRICT ?? "1",
        ...(preview ? { CLAUDE_SKIN_PATCH_ERROR: path.join(target.home, "error"), TWEAKCC_PREVIEW_RECORD: paths.appliedJson } : {}),
      });
      const report: Report = JSON.parse(fs.readFileSync(target.reportJson, "utf8"));
      if (!report.installed || report.error) throw new Error(report.error ?? "Combined install was not completed");
      if (preview) {
        report.binary = paths.binary;
        report.base = checkSource ?? paths.baseBin;
        report.installed = false;
        report.out = out;
        if (out) {
          fs.copyFileSync(target.binary, out, fs.constants.COPYFILE_EXCL);
          fs.writeFileSync(out + ".report.json", JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
        } else report.command = "check";
      }
      for (const line of summarize(report)) log(line);
      if (report.features.some(f => f.status === "skipped") || report.warnings.length) code = 3;
    };
    if (preview) isolated(paths, checkSource ?? paths.baseBin, run);
    else run(paths);
    return code;
  } catch (error) {
    log("claude-skin: failed: " + (error instanceof Error ? error.message : String(error)));
    return 1;
  }
}
