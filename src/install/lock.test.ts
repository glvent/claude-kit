import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { resolvePaths, type Paths } from "../paths.ts";

const roots: string[] = [];
afterEach(() => {
  for (const d of roots.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function tempPaths(): Paths {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-test-"));
  roots.push(root);
  const tweakcc = path.join(root, "tweakcc");
  const home = path.join(tweakcc, "claude-skin");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(path.join(root, "repo/src/patch"), { recursive: true });
  fs.mkdirSync(path.join(root, "dist"), { recursive: true });
  return {
    ...resolvePaths(),
    repo: path.join(root, "repo"),
    binary: path.join(root, "claude"),
    tweakcc,
    appliedJson: path.join(tweakcc, "applied.json"),
    legacyDir: path.join(tweakcc, "custom-patches"),
    home,
    baseBin: path.join(home, "base.bin"),
    nextBin: path.join(home, "next.bin"),
    stateJson: path.join(home, "state.json"),
    reportJson: path.join(home, "report.json"),
    lock: path.join(home, "apply.lock"),
    patchError: path.join(root, "state/patch-error"),
    tweakccDist: path.join(root, "dist"),
    legacyIndex: path.join(tweakcc, "custom-patches/index.mjs"),
  };
}

import { describe, expect, it } from "vitest";
import { acquireLock, LockedError } from "./lock.ts";

describe("lock", () => {
  it("holds, refuses a second taker, and releases idempotently", () => {
    const p = tempPaths();
    const release = acquireLock(p);
    expect(fs.readFileSync(p.lock, "utf8")).toBe(String(process.pid));
    expect(() => acquireLock(p)).toThrow(LockedError);
    expect(() => acquireLock(p)).toThrow(String(process.pid));
    release();
    expect(fs.existsSync(p.lock)).toBe(false);
    release();
    acquireLock(p)();
  });

  it("replaces a lock whose pid is dead", () => {
    const p = tempPaths();
    fs.writeFileSync(p.lock, "2147483646");
    const release = acquireLock(p);
    expect(fs.readFileSync(p.lock, "utf8")).toBe(String(process.pid));
    release();
  });

  it("replaces a lock older than ten minutes even if the pid lives", () => {
    const p = tempPaths();
    fs.writeFileSync(p.lock, String(process.ppid));
    const old = new Date(Date.now() - 11 * 60 * 1000);
    fs.utimesSync(p.lock, old, old);
    const release = acquireLock(p);
    expect(fs.readFileSync(p.lock, "utf8")).toBe(String(process.pid));
    release();
  });
});
