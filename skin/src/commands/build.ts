import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Paths } from "../paths.ts";

import { skinSettings } from "../settings.ts";

const BANNER = "// claude-skin bundle ";
const FIXED = ["claude-skin.config.ts", "src/bundle.ts", "src/config.ts", "src/settings.ts", "src/commands/build.ts"];
const DIRS = ["src/host", "src/features", "src/components", "src/tokens", "src/text", "src/runtime"];

const skipped = (rel: string) => /\.(?:test|preview)\.tsx?$/.test(rel) || rel === "src/host/testing.tsx" || rel === "src/host/preview.tsx";

function walk(dir: string, out: string[]): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (e.isFile()) out.push(full);
  }
}

/** Stats only, so the check on every /reload reads no file contents. */
export function bundleFingerprint(paths: Paths): string {
  const files = FIXED.map((f) => path.join(paths.repo, f));
  for (const d of DIRS) walk(path.join(paths.repo, d), files);
  const lines: string[] = [JSON.stringify(skinSettings(paths))];
  for (const file of files) {
    const rel = path.relative(paths.repo, file).split(path.sep).join("/");
    if (skipped(rel)) continue;
    try {
      const s = fs.statSync(file);
      lines.push(`${rel} ${s.size} ${s.mtimeMs}`);
    } catch {}
  }
  return createHash("sha256").update(lines.sort().join("\n")).digest("hex");
}

/** The fingerprint on the bundle's first line, or null when there is no bundle. */
export function builtFingerprint(paths: Paths): string | null {
  let fd: number | undefined;
  try {
    fd = fs.openSync(paths.bundle, "r");
    const buf = Buffer.alloc(200);
    const n = fs.readSync(fd, buf, 0, 200, 0);
    const first = buf.toString("utf8", 0, n).split("\n")[0] as string;
    return first.startsWith(BANNER) ? first.slice(BANNER.length).trim() || null : null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

export async function build(paths: Paths, opts: { log: (line: string) => void }): Promise<number> {
  const { log } = opts;
  const fingerprint = bundleFingerprint(paths);
  const host = (f: string) => path.join(paths.repo, "src/host", f);
  const tmp = `${paths.bundle}.${process.pid}.tmp`;
  const started = Date.now();
  // Imported here: `claude-skin up` checks the fingerprint on every /reload and must not load esbuild.
  const esbuild = await import("esbuild");
  fs.mkdirSync(path.dirname(paths.bundle), { recursive: true });
  try {
    await esbuild.build({
      entryPoints: [path.join(paths.repo, "src/bundle.ts")],
      outfile: tmp,
      bundle: true,
      format: "cjs",
      platform: "node",
      define: { __TWEAKCC_SKIN__: JSON.stringify(skinSettings(paths)) },
      jsx: "automatic",
      minify: false,
      logLevel: "silent",
      absWorkingDir: paths.repo,
      alias: {
        react: host("react.ts"),
        "react/jsx-runtime": host("jsx-runtime.ts"),
        "@host": host("index.ts"),
      },
      banner: { js: BANNER + fingerprint },
    });
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    const errors = (e as { errors?: { text: string; location: { file: string; line: number; column: number } | null }[] }).errors;
    if (!errors?.length) {
      log(`claude-skin: build failed: ${e instanceof Error ? e.message : String(e)}`);
      return 1;
    }
    for (const err of errors) {
      const l = err.location;
      log(l ? `${l.file}:${l.line}:${l.column}: ${err.text}` : err.text);
    }
    return 1;
  }
  // A running Claude Code may be reading the old file, so swap by rename.
  fs.renameSync(tmp, paths.bundle);
  const kb = (fs.statSync(paths.bundle).size / 1024).toFixed(1);
  log(`claude-skin: built ${paths.bundle} (${kb} KB, ${Date.now() - started} ms)`);
  return 0;
}
