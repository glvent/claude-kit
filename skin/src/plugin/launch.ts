import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Paths } from "../paths.ts";
import { isAotBuild } from "../../../src/aot.ts";
import { plugin } from "./build.ts";

export function latestInstalled(dir: string) {
  const versions = fs.readdirSync(dir).filter((name) => /^\d+\.\d+\.\d+$/.test(name));
  for (const name of versions.sort((a, b) => b.localeCompare(a, "en", { numeric: true }))) {
    const file = path.join(dir, name);
    try {
      fs.accessSync(file, fs.constants.X_OK);
      if (fs.statSync(file).isFile()) return file;
    } catch {
      /* Ignore broken symlinks from old installations. */
    }
  }
  throw new Error("No installed Claude Code release. Supply --binary <path>.");
}

function branch() {
  try {
    return execFileSync("git", ["symbolic-ref", "--short", "HEAD"], {
      encoding: "utf8",
      timeout: 1000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

export async function launch(paths: Paths, args: string[], err: (line: string) => void): Promise<number> {
  try {
    const explicit = args[0] === "--binary";
    const binary = explicit ? path.resolve(args[1]!) : latestInstalled(path.join(os.homedir(), ".local/share/claude/versions"));
    const flags = args.slice(explicit ? 2 : 0);
    if (flags[0] === "--") flags.shift();
    const env = { ...process.env };
    if (process.env.CLAUDE_SKIN !== "0" && (await isAotBuild(binary))) {
      // An inherited native handoff must never restart the pinned binary.
      delete env.CLAUDE_RELOAD_TOKEN;
      delete env.CLAUDE_RELOAD_PROTOCOL;
      env.TWEAKCC_PLUGIN_SESSION = "1";
      env.TWEAKCC_SKIN_NODE = process.execPath;
      env.TWEAKCC_SKIN_BRANCH = branch();
      if (!flags.some((f) => ["-v", "--version", "--help", "-h"].includes(f))) {
        const dir = await plugin(paths, path.join(paths.home, "plugin"));
        flags.unshift("--plugin-dir", dir);
      }
    } else if (process.env.CLAUDE_SKIN !== "0" && fs.realpathSync(binary) !== paths.binary) {
      throw new Error("This is not a recognized AOT release. Use skin check --binary <path> first.");
    }
    // Replace this process so Ctrl-C, suspension, resize, pipes and exit status
    // go directly to Claude, with no terminal proxy.
    if (process.execve) process.execve(binary, [binary, ...flags], env);
    const child = spawnSync(binary, flags, { stdio: "inherit", env });
    if (child.error) throw child.error;
    return child.status ?? 1;
  } catch (e) {
    err("tweakcc skin run: " + (e instanceof Error ? e.message : String(e)));
    return 1;
  }
}
