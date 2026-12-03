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
import type { Report } from "../types.ts";
import { summarize, writePatchError, writeReport } from "./report.ts";

function report(over: Partial<Report> = {}): Report {
  return {
    at: "2026-01-01T00:00:00.000Z",
    command: "apply",
    binary: "/b",
    base: "/base",
    adoptedBase: false,
    strict: false,
    out: null,
    installed: true,
    changedModules: ["a", "b"],
    features: [
      { name: "f1", status: "applied", patches: ["p"] },
      { name: "f2", status: "skipped", reason: "anchor gone", patches: ["q"] },
    ],
    passes: 1,
    warnings: ["careful"],
    durationMs: 2500,
    ...over,
  };
}
const skipped = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `s${i}`, status: "skipped" as const, reason: `r${i}`, patches: [] }));

describe("report", () => {
  it("writeReport makes the directory and pretty prints", () => {
    const p = tempPaths();
    const f = path.join(p.home, "deep/report.json");
    writeReport(f, report());
    expect(fs.readFileSync(f, "utf8")).toContain('\n  "at"');
  });

  it("writePatchError: error, skipped list, and removal", () => {
    const p = tempPaths();
    writePatchError(p, report({ error: "boom" }));
    expect(fs.readFileSync(p.patchError, "utf8")).toBe("claude-skin: boom\n");

    writePatchError(p, report({ features: skipped(5) }));
    expect(fs.readFileSync(p.patchError, "utf8").trimEnd().split("\n")).toEqual([
      "claude-skin skipped 5 feature(s):",
      "  s0: r0",
      "  s1: r1",
      "  s2: r2",
      "  and 2 more",
    ]);

    writePatchError(p, report({ features: [] }));
    expect(fs.existsSync(p.patchError)).toBe(false);
    expect(() => writePatchError(p, report({ features: [] }))).not.toThrow();
  });

  it("summarize prints skips, warnings and one result line", () => {
    expect(summarize(report())).toEqual([
      "skipped f2: anchor gone",
      "careful",
      "claude-skin: 1/2 features, 2 modules changed, installed in 2.5s",
    ]);
    expect(summarize(report({ out: "/o", warnings: [] })).at(-1)).toContain("wrote /o");
    const c = summarize(report({ command: "check", installed: false, warnings: [] })).at(-1)!;
    expect(c).toContain("checked");
    expect(c).not.toContain("installed");
    expect(summarize(report({ error: "bad" })).at(-1)).toBe("claude-skin: failed: bad");
  });
});
