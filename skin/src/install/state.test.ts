import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { emptyState, matchesStamp, patchFingerprint, readState, stampOf, writeState } from "./state.ts";
import { tempPaths } from "./testing.ts";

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

  it("fingerprint includes the optional external files when present", () => {
    const p = tempPaths();
    const before = patchFingerprint(p);
    fs.mkdirSync(path.join(p.tweakcc, "flow-icons"), { recursive: true });
    fs.writeFileSync(path.join(p.tweakcc, "flow-icons/map.json"), "{}");
    expect(patchFingerprint(p)).not.toBe(before);
  });
});
