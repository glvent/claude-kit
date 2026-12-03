import { execFile } from "node:child_process";
import fs from "node:fs";
import type { Paths } from "../paths.ts";
import type { FileStamp } from "../types.ts";
import { loadNative } from "../patch/native.ts";

export function requireFreeSpace(dir: string, bytes: number): void {
  const s = fs.statfsSync(dir);
  const free = s.bavail * s.bsize;
  if (free < bytes) {
    const mb = (n: number) => Math.ceil(n / 1048576);
    throw new Error(`not enough free space in ${dir}: need ${mb(bytes)} MB, have ${mb(free)} MB`);
  }
}

export async function repack(
  paths: Paths,
  source: string,
  changed: Map<string, string>,
  out: string,
): Promise<void> {
  fs.rmSync(out, { force: true });
  const native = await loadNative(paths.tweakccDist);
  const buffers = new Map<string, Buffer>();
  for (const [name, src] of changed) buffers.set(name, Buffer.from(src, "utf8"));
  native.repackNativeInstallationModuleGraph(source, buffers, out);
  if (!fs.existsSync(out)) throw new Error(`repack wrote nothing to ${out}`);
  fs.chmodSync(out, 0o755);
}

export function versionOf(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      ["--version"],
      { timeout: 30_000, env: { ...process.env, DISABLE_AUTOUPDATER: "1" }, maxBuffer: 1 << 20 },
      (err, stdout, stderr) => {
        const m = /^(\d+\.\d+\.\d+\S*) \(Claude Code\)/m.exec(stdout);
        if (m?.[1]) return resolve(m[1]);
        const why = err ? `${err.message}` : "unexpected output";
        reject(new Error(`version check failed: ${why}; printed: ${(stdout + stderr).trim().slice(0, 300) || "nothing"}`));
      },
    );
  });
}

export async function smoke(file: string, opts: { minSize: number; expectVersion?: string }): Promise<string> {
  const size = fs.statSync(file).size;
  if (size < opts.minSize) throw new Error(`size check failed: ${file} is ${size} bytes, need at least ${opts.minSize}`);
  const version = await versionOf(file);
  if (opts.expectVersion !== undefined && version !== opts.expectVersion)
    throw new Error(`version check failed: ${file} reports ${version}, expected ${opts.expectVersion}`);
  return version;
}

export function swapIn(paths: Paths, next: string): void {
  try {
    fs.renameSync(next, paths.binary);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EXDEV") throw e;
    const tmp = `${paths.binary}.claude-skin-tmp`;
    fs.copyFileSync(next, tmp);
    fs.chmodSync(tmp, 0o755);
    fs.renameSync(tmp, paths.binary);
    fs.rmSync(next, { force: true });
  }
}

export function recordApplied(paths: Paths, stamp: FileStamp): string | null {
  let applied: { binaries?: Record<string, Record<string, unknown>> };
  try {
    applied = JSON.parse(fs.readFileSync(paths.appliedJson, "utf8"));
  } catch (e) {
    return `could not read ${paths.appliedJson}: ${(e as Error).message}`;
  }
  const entry = applied.binaries?.[paths.binary];
  if (!entry) return `no applied.json entry for ${paths.binary}; hash not recorded`;
  Object.assign(entry, {
    sha256: stamp.sha256,
    size: stamp.size,
    mtimeMs: stamp.mtimeMs,
    appliedAt: new Date().toISOString(),
  });
  fs.writeFileSync(paths.appliedJson, JSON.stringify(applied, null, 2) + "\n");
  return null;
}
