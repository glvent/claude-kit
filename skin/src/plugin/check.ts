import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { Paths } from "../paths.ts";
import { versionOf } from "../install/swap.ts";
import { snap } from "../snap/snap.ts";
import { optionsFor, plugin } from "./build.ts";

// Claude generates its declarations on first load. Check our TypeScript
// entry against that exact host without vendoring version-specific types.
function checkTypes(paths: Paths, root: string, dir: string) {
  const types = path.join(dir, ".claude-plugin/types");
  const file = path.join(root, "typecheck.json");
  if (!fs.existsSync(path.join(types, "claude-code/index.d.ts")))
    throw new Error("Claude Code did not load the plugin's function hooks.");
  fs.writeFileSync(
    file,
    JSON.stringify({
      compilerOptions: {
        target: "es2023",
        lib: ["es2023"],
        module: "esnext",
        moduleResolution: "bundler",
        strict: true,
        noUncheckedIndexedAccess: true,
        noEmit: true,
        skipLibCheck: true,
        allowImportingTsExtensions: true,
        typeRoots: [types, path.join(paths.repo, "node_modules/@types")],
        types: ["node", "claude-code", "claude-code-tools", "claude-code-mcp"],
      },
      files: [path.join(paths.repo, "plugin/register.ts")],
    }),
  );
  const result = spawnSync(path.join(paths.repo, "node_modules/.bin/tsc"), ["-p", file], {
    cwd: paths.repo,
    encoding: "utf8",
    timeout: 30000,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stdout + result.stderr).slice(0, 1500));
}

// Run the checks with disposable configuration, never the user's hooks or
// sign-in. The visible check catches sandbox errors the manifest cannot.
export async function checkPlugin(paths: Paths, binary: string, log: (line: string) => void): Promise<number> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "tweakcc-plugin-"));
  try {
    const version = await versionOf(binary);
    const options = optionsFor(paths);
    const dir = await plugin(paths, path.join(root, "plugin"), options);
    const validation = spawnSync(binary, ["plugin", "validate", dir], {
      encoding: "utf8",
      timeout: 30000,
      cwd: root,
      env: {
        HOME: root,
        PATH: process.env.PATH,
        CLAUDE_CONFIG_DIR: path.join(root, "config"),
        DISABLE_AUTOUPDATER: "1",
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      },
    });
    if (validation.error) throw validation.error;
    // The validator ends with directory publishing advice. Keep the hook
    // diagnostics near the beginning when a local install fails.
    if (validation.status !== 0) throw new Error((validation.stderr + validation.stdout).slice(0, 1800));
    const header = !options.disabled.includes("header");
    const screen = await snap({
      binary,
      args: ["--plugin-dir", dir],
      until: header ? "New chat" : "❯",
      waitMs: 8000,
      settleMs: 850,
      // Exercise CommandRow validation before clearing the draft for the pair check.
      keys: ["/hel", "\x15", ...(options.autoClose ? ["("] : [])],
    });
    const text = screen.text.join("\n");
    if (
      screen.meta.untilMs === null ||
      (header && !text.includes("New chat")) ||
      (options.autoClose && !text.includes("()")) ||
      text.includes("tweakcc-skin:")
    )
      throw new Error("Expected plugin drawing or prompt edit missing.\n" + text.trim().slice(-1200));
    checkTypes(paths, root, dir);
    log(
      "Claude Code " +
        version +
        " (AOT) passed plugin validation, type checks and a fullscreen launch" +
        (options.autoClose ? " with automatic pairs." : "."),
    );
    log("Plugin mode leaves the executable and native backup unchanged. Native-only patches are unavailable.");
    return 0;
  } catch (error) {
    log("Plugin check failed: " + (error instanceof Error ? error.message : String(error)));
    return 1;
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
