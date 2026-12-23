import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { begin } from "./integrate.ts";
import { isolated } from "./commands/apply.ts";
import { build, bundleFingerprint } from "./commands/build.ts";
import { bundleFit } from "./install/inspect.ts";
import { patchFingerprint, readState } from "./install/state.ts";
import { resolvePaths, type Paths } from "./paths.ts";

let root: string;
let paths: Paths;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "tweakcc-fork-"));
  const binary = path.join(root, "claude");
  fs.writeFileSync(binary, "working");
  vi.stubEnv("CLAUDE_SKIN_HOME", path.join(root, "skin"));
  vi.stubEnv("CLAUDE_SKIN_PATCH_ERROR", path.join(root, "patch-error"));
  paths = resolvePaths({ ...process.env, CLAUDE_SKIN_BINARY: binary, CLAUDE_SKIN_TWEAKCC_DIR: root });
  fs.writeFileSync(paths.baseBin, "pristine");
  fs.writeFileSync(paths.tweakccConfig, JSON.stringify({ settings: {} }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("integrated native apply", () => {
  it("reads the final stamp from tweakcc and disregards pre-migration state", () => {
    fs.mkdirSync(paths.home);
    fs.writeFileSync(paths.stateJson, JSON.stringify({ version: 1, binary: "old", held: false }));
    expect(readState(paths).binary).toBeNull();
    const entry = { skinFingerprint: "combined", sha256: "final", size: 7, mtimeMs: 1 };
    fs.writeFileSync(paths.appliedJson, JSON.stringify({ binaries: { [paths.binary]: entry } }));
    expect(readState(paths)).toMatchObject({ binary: paths.binary, installed: entry, patchFingerprint: "combined", held: false });
  });

  it("separates skin changes, native settings and apply metadata", () => {
    const native = patchFingerprint(paths);
    const look = bundleFingerprint(paths);
    fs.writeFileSync(paths.tweakccConfig, JSON.stringify({ settings: {}, lastModified: "today", changesApplied: true }));
    expect(patchFingerprint(paths)).toBe(native);
    expect(bundleFingerprint(paths)).toBe(look);
    fs.writeFileSync(paths.tweakccConfig, JSON.stringify({ settings: {}, skin: { disabledFeatures: ["header"] } }));
    expect(patchFingerprint(paths)).toBe(native);
    expect(bundleFingerprint(paths)).not.toBe(look);
    fs.writeFileSync(paths.tweakccConfig, JSON.stringify({ settings: { misc: { autoClosePairs: true } } }));
    expect(patchFingerprint(paths)).not.toBe(native);
    expect(bundleFingerprint(paths)).toBe(look);
  });

  it("reads the skin switches from config.json when compiling the bundle", async () => {
    const embedded = { slots: [], host: [] };
    expect(await build(paths, { log: vi.fn() })).toBe(0);
    expect(bundleFit(paths.bundle, embedded).leftOut.some(line => line.startsWith("feature header "))).toBe(true);
    fs.writeFileSync(paths.tweakccConfig, JSON.stringify({ skin: { disabledFeatures: ["header"] } }));
    expect(await build(paths, { log: vi.fn() })).toBe(0);
    expect(bundleFit(paths.bundle, embedded).leftOut.some(line => line.startsWith("feature header "))).toBe(false);
  });

  it("protects the current install and cleans staging files after a failed smoke test", async () => {
    const txn = begin(paths.binary, paths.baseBin, "2.1.337", root);
    fs.writeFileSync(paths.bundle, "working bundle");
    expect(() => begin(paths.binary, paths.baseBin, "2.1.337", root)).toThrow(/holds/);
    const repack = vi.fn(async (output: string) => { fs.writeFileSync(output, "bad"); });
    await expect(txn.install(repack)).rejects.toThrow(/size check failed/);
    txn.close(new Error("size check failed"));
    expect(repack).toHaveBeenCalledTimes(1);
    expect(fs.readFileSync(paths.binary, "utf8")).toBe("working");
    expect(fs.readFileSync(paths.bundle, "utf8")).toBe("working bundle");
    expect(fs.existsSync(paths.lock)).toBe(false);
    expect(fs.existsSync(paths.nextBin)).toBe(false);
    expect(JSON.parse(fs.readFileSync(paths.reportJson, "utf8"))).toMatchObject({ installed: false, error: "size check failed" });
  });

  it("isolates preview mutations and removes the scratch directory on failure", () => {
    let scratch = "";
    expect(() => isolated(paths, paths.baseBin, trial => {
      scratch = trial.binary;
      expect(fs.readFileSync(scratch, "utf8")).toBe("pristine");
      fs.writeFileSync(scratch, "new");
      fs.writeFileSync(path.join(trial.tweakcc, "config.json"), "changed");
      throw new Error("abort preview");
    })).toThrow("abort preview");
    expect(fs.existsSync(scratch)).toBe(false);
    expect(fs.readFileSync(paths.baseBin, "utf8")).toBe("pristine");
    expect(JSON.parse(fs.readFileSync(paths.tweakccConfig, "utf8"))).toEqual({ settings: {} });
  });
});
