import fs from "node:fs";
import type { Paths } from "../paths.ts";

export class LockedError extends Error {}

const STALE_MS = 10 * 60 * 1000;

function isStale(file: string): { stale: boolean; pid: number } {
  const pid = Number.parseInt(fs.readFileSync(file, "utf8"), 10);
  if (fs.statSync(file).mtimeMs < Date.now() - STALE_MS) return { stale: true, pid };
  if (!Number.isInteger(pid) || pid <= 0) return { stale: true, pid };
  try {
    process.kill(pid, 0);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ESRCH") return { stale: true, pid };
  }
  return { stale: false, pid };
}

export function acquireLock(paths: Paths): () => void {
  fs.mkdirSync(paths.home, { recursive: true });
  const take = () => fs.writeFileSync(paths.lock, String(process.pid), { flag: "wx" });
  try {
    take();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    let held: { stale: boolean; pid: number };
    try {
      held = isStale(paths.lock);
    } catch {
      held = { stale: true, pid: 0 };
    }
    if (!held.stale) throw new LockedError(`another claude-skin run holds ${paths.lock} (pid ${held.pid})`);
    fs.rmSync(paths.lock, { force: true });
    take();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    fs.rmSync(paths.lock, { force: true });
  };
}
