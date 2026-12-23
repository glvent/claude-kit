import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Paths } from "../paths.ts";
import type { FileStamp, State } from "../types.ts";

export function emptyState(): State {
  return { version: 1, binary: null, installed: null, base: null, patchFingerprint: null, held: false };
}

export function readState(paths: Paths): State {
  try {
    const entry = JSON.parse(fs.readFileSync(paths.appliedJson, "utf8")).binaries?.[paths.binary];
    if (entry) return {
      ...emptyState(), binary: paths.binary, installed: entry,
      patchFingerprint: entry.skinFingerprint ?? null,
    };
  } catch {}
  try {
    // A hold is the only state that survives an explicit restore.
    const raw = JSON.parse(fs.readFileSync(paths.stateJson, "utf8"));
    if (raw && typeof raw === "object" && raw.version === 1 && raw.held) return { ...emptyState(), ...raw };
  } catch {}
  return emptyState();
}

export function writeState(paths: Paths, state: State): void {
  fs.mkdirSync(path.dirname(paths.stateJson), { recursive: true });
  const tmp = `${paths.stateJson}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + "\n");
  fs.renameSync(tmp, paths.stateJson);
}

function sha256Of(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    fs.createReadStream(file)
      .on("data", (c) => hash.update(c))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });
}

export async function stampOf(file: string): Promise<FileStamp> {
  const stat = fs.statSync(file);
  return { sha256: await sha256Of(file), size: stat.size, mtimeMs: stat.mtimeMs };
}

export async function matchesStamp(
  file: string,
  stamp: FileStamp | null,
  opts: { quick?: boolean } = {},
): Promise<boolean> {
  if (!stamp) return false;
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch {
    return false;
  }
  if (stat.size !== stamp.size) return false;
  if (stat.mtimeMs === stamp.mtimeMs) return true;
  if (opts.quick) return false;
  return (await sha256Of(file)) === stamp.sha256;
}

function walk(dir: string, out: string[]): void {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "fixtures") walk(full, out);
    } else if (e.isFile() && !e.name.endsWith(".test.ts")) out.push(full);
  }
}

/** Only native settings and patch inputs invalidate the binary. */
export function patchFingerprint(paths: Paths): string {
  const lines: string[] = [];
  const files: string[] = [];
  if (paths.tweakccConfig && fs.existsSync(paths.tweakccConfig)) {
    const { settings } = JSON.parse(fs.readFileSync(paths.tweakccConfig, "utf8"));
    lines.push(JSON.stringify(settings ?? {}));
  }
  for (const dir of ["src/patch", "src/runtime"]) {
    const root = path.join(paths.repo, dir);
    if (fs.existsSync(root)) walk(root, files);
  }
  for (const f of files) {
    const s = fs.statSync(f);
    lines.push(`${path.relative(paths.repo, f)} ${s.size} ${s.mtimeMs}`);
  }
  const legacy: string[] = [];
  if (fs.existsSync(paths.legacyDir)) walk(paths.legacyDir, legacy);
  for (const f of legacy.filter((f) => f.endsWith(".mjs"))) {
    const s = fs.statSync(f);
    lines.push(`${f} ${s.size} ${s.mtimeMs}`);
  }
  for (const f of [path.join(paths.tweakccDist, "index.mjs"), path.join(paths.tweakcc, "flow-icons/map.json"), path.join(paths.repo, "src/integrate.ts")]) {
    try {
      const s = fs.statSync(f);
      lines.push(`${f} ${s.size} ${s.mtimeMs}`);
    } catch {}
  }
  lines.sort();
  return createHash("sha256").update(lines.join("\n")).digest("hex");
}
