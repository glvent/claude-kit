import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { resolvePaths, type Paths } from "../paths.ts";

const roots: string[] = [];
afterEach(() => {
  for (const d of roots.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

/** Paths inside a temp tree that is removed after each test. */
export function tempPaths(): Paths {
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
    home,
    baseBin: path.join(home, "base.bin"),
    nextBin: path.join(home, "next.bin"),
    stateJson: path.join(home, "state.json"),
    reportJson: path.join(home, "report.json"),
    lock: path.join(home, "apply.lock"),
    patchError: path.join(root, "state/patch-error"),
    tweakccDist: path.join(root, "dist"),
  };
}
