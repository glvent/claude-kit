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
import { recordApplied, requireFreeSpace, smoke, swapIn, versionOf } from "./swap.ts";

function script(dir: string, body: string): string {
  const f = path.join(dir, `s${Math.random().toString(36).slice(2)}.sh`);
  fs.writeFileSync(f, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return f;
}
const stamp = { sha256: "abc", size: 7, mtimeMs: 42 };

describe("swap", () => {
  it("requireFreeSpace throws naming megabytes when short", () => {
    const p = tempPaths();
    expect(() => requireFreeSpace(p.home, 1)).not.toThrow();
    expect(() => requireFreeSpace(p.home, 2 ** 60)).toThrow(/need .* MB, have .* MB/);
  });

  it("versionOf reads the version and disables the autoupdater", async () => {
    const p = tempPaths();
    const ok = script(p.home, 'echo "2.1.3 (Claude Code) $DISABLE_AUTOUPDATER"');
    expect(await versionOf(ok)).toBe("2.1.3");
  });

  it("smoke fails on size, version and output", async () => {
    const p = tempPaths();
    const ok = script(p.home, 'echo "2.1.3 (Claude Code)"');
    expect(await smoke(ok, { minSize: 1, expectVersion: "2.1.3" })).toBe("2.1.3");
    await expect(smoke(ok, { minSize: 1e9 })).rejects.toThrow(/size check failed/);
    await expect(smoke(ok, { minSize: 1, expectVersion: "9.9.9" })).rejects.toThrow(/expected 9\.9\.9/);
    const bad = script(p.home, 'echo "hello"');
    await expect(smoke(bad, { minSize: 1 })).rejects.toThrow(/version check failed.*hello/);
    const crash = script(p.home, "exit 3");
    await expect(smoke(crash, { minSize: 1 })).rejects.toThrow(/version check failed/);
  });

  it("swapIn renames over the binary", () => {
    const p = tempPaths();
    fs.writeFileSync(p.binary, "old");
    fs.writeFileSync(p.nextBin, "new");
    swapIn(p, p.nextBin);
    expect(fs.readFileSync(p.binary, "utf8")).toBe("new");
    expect(fs.existsSync(p.nextBin)).toBe(false);
  });

  it("recordApplied updates an existing entry only", () => {
    const p = tempPaths();
    fs.writeFileSync(p.appliedJson, JSON.stringify({ binaries: {} }));
    expect(recordApplied(p, stamp)).toMatch(/no applied\.json entry/);
    expect(JSON.parse(fs.readFileSync(p.appliedJson, "utf8"))).toEqual({ binaries: {} });

    fs.writeFileSync(p.appliedJson, JSON.stringify({ binaries: { [p.binary]: { keep: 1 } } }));
    expect(recordApplied(p, stamp)).toBeNull();
    const text = fs.readFileSync(p.appliedJson, "utf8");
    expect(text.endsWith("}\n")).toBe(true);
    const entry = JSON.parse(text).binaries[p.binary];
    expect(entry).toMatchObject({ keep: 1, ...stamp });
    expect(Date.parse(entry.appliedAt)).not.toBeNaN();
  });

  it("recordApplied warns when applied.json is missing", () => {
    const p = tempPaths();
    expect(recordApplied(p, stamp)).toMatch(/applied\.json/);
  });
});
