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
import { emptyState, matchesStamp, patchFingerprint, readState, stampOf, writeState } from "./state.ts";

describe("state", () => {
  it("round-trips and defaults when missing or unreadable", () => {
    const p = tempPaths();
    expect(readState(p)).toEqual(emptyState());
    const s = { ...emptyState(), binary: "/x", held: true };
    writeState(p, s);
    expect(readState(p)).toEqual(s);
    fs.writeFileSync(p.stateJson, "{nope");
    expect(readState(p)).toEqual(emptyState());
  });

  it("matchesStamp covers each branch", async () => {
    const p = tempPaths();
    const f = path.join(p.home, "f");
    fs.writeFileSync(f, "hello");
    const stamp = await stampOf(f);
    expect(stamp.size).toBe(5);
    expect(await matchesStamp(f, null)).toBe(false);
    expect(await matchesStamp(path.join(p.home, "missing"), stamp)).toBe(false);
    expect(await matchesStamp(f, stamp, { quick: true })).toBe(true);
    fs.writeFileSync(f, "hello!");
    expect(await matchesStamp(f, stamp)).toBe(false);
    // same size and content, new mtime: quick says no, full compare says yes
    fs.writeFileSync(f, "hello");
    fs.utimesSync(f, new Date(), new Date(Date.now() + 5000));
    expect(await matchesStamp(f, stamp, { quick: true })).toBe(false);
    expect(await matchesStamp(f, stamp)).toBe(true);
    // same size, different content, new mtime
    fs.writeFileSync(f, "world");
    fs.utimesSync(f, new Date(), new Date(Date.now() + 9000));
    expect(await matchesStamp(f, stamp)).toBe(false);
  });

  it("fingerprint changes with a patch file mtime and ignores tests and fixtures", () => {
    const p = tempPaths();
    const dir = path.join(p.repo, "src/patch");
    const a = path.join(dir, "a.ts");
    fs.writeFileSync(a, "x");
    const before = patchFingerprint(p);
    expect(patchFingerprint(p)).toBe(before);
    fs.writeFileSync(path.join(dir, "a.test.ts"), "t");
    fs.mkdirSync(path.join(dir, "fixtures"));
    fs.writeFileSync(path.join(dir, "fixtures/f.ts"), "f");
    expect(patchFingerprint(p)).toBe(before);
    fs.utimesSync(a, new Date(), new Date(Date.now() + 5000));
    expect(patchFingerprint(p)).not.toBe(before);
  });

  it("fingerprint follows the legacy patches in the tweakcc dir", () => {
    const p = tempPaths();
    const before = patchFingerprint(p);
    fs.mkdirSync(path.join(p.legacyDir, "patches"), { recursive: true });
    const f = path.join(p.legacyDir, "patches/a.mjs");
    fs.writeFileSync(f, "1");
    const one = patchFingerprint(p);
    expect(one).not.toBe(before);
    fs.writeFileSync(path.join(p.legacyDir, "notes.txt"), "ignored");
    expect(patchFingerprint(p)).toBe(one);
    fs.utimesSync(f, new Date(), new Date(Date.now() + 5000));
    expect(patchFingerprint(p)).not.toBe(one);
  });

  it("fingerprint includes the optional external files when present", () => {
    const p = tempPaths();
    const before = patchFingerprint(p);
    fs.mkdirSync(path.join(p.tweakcc, "flow-icons"), { recursive: true });
    fs.writeFileSync(path.join(p.tweakcc, "flow-icons/map.json"), "{}");
    expect(patchFingerprint(p)).not.toBe(before);
  });
});
