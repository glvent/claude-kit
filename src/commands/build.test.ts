import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { resolvePaths, type Paths } from "../paths.ts";
import { ABI } from "../runtime/abi.ts";
import { build, builtFingerprint, bundleFingerprint } from "./build.ts";

let tmp: string;
let paths: Paths;

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), "claude-skin-build-"));
  paths = resolvePaths({ ...process.env, CLAUDE_SKIN_HOME: path.join(tmp, "home") });
});
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
afterEach(() => {
  delete (globalThis as { __claudeSkinHost?: unknown }).__claudeSkinHost;
});

describe("build", () => {
  it("writes one CJS bundle that starts with the fingerprint banner", async () => {
    const log = vi.fn();
    expect(await build(paths, { log })).toBe(0);
    const text = fs.readFileSync(paths.bundle, "utf8");
    expect(text.split("\n")[0]).toBe(`// claude-skin bundle ${bundleFingerprint(paths)}`);
    expect(text).not.toContain("react.transitional.element");
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]?.[0]).toContain(paths.bundle);
    expect(fs.readdirSync(paths.home).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("exports abi and register against a host", async () => {
    await build(paths, { log: () => {} });
    (globalThis as { __claudeSkinHost?: unknown }).__claudeSkinHost = {};
    const mod = createRequire(import.meta.url)(paths.bundle) as { abi: number; register: unknown };
    expect(mod.abi).toBe(ABI);
    expect(typeof mod.register).toBe("function");
  });

  it("reports a fingerprint equal to the source's after a build", async () => {
    expect(builtFingerprint({ ...paths, bundle: path.join(tmp, "none.cjs") })).toBeNull();
    await build(paths, { log: () => {} });
    expect(builtFingerprint(paths)).toBe(bundleFingerprint(paths));
  });

  it("returns null for a file without the banner", () => {
    const file = path.join(tmp, "plain.cjs");
    fs.writeFileSync(file, "module.exports = 1;\n");
    expect(builtFingerprint({ ...paths, bundle: file })).toBeNull();
  });

  it("fingerprint changes when a source file's stats change", async () => {
    const before = bundleFingerprint(paths);
    const file = path.join(paths.repo, "src/config.ts");
    const s = fs.statSync(file);
    try {
      fs.utimesSync(file, s.atime, new Date(s.mtimeMs + 5000));
      expect(bundleFingerprint(paths)).not.toBe(before);
    } finally {
      fs.utimesSync(file, s.atime, s.mtime);
    }
  });
});
