import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Paths } from "../paths.ts";
import type { Report, State } from "../types.ts";
import { ABI } from "../runtime/abi.ts";
import { renderRuntime } from "../runtime/render.ts";
import { renderShell } from "../sync/shell.ts";
import { color } from "../tokens/color.ts";

const matchesStamp = vi.fn(async () => true);
const patchFingerprint = vi.fn(() => "fp");
const builtFingerprint = vi.fn<() => string | null>(() => "bf");
const bundleFingerprint = vi.fn(() => "bf");
const readState = vi.fn<() => State>();
vi.mock("../install/state.ts", () => ({ readState, matchesStamp, patchFingerprint }));
vi.mock("./build.ts", () => ({ builtFingerprint, bundleFingerprint }));

const { diagnose, logSince } = await import("./doctor.ts");

const repo = path.resolve(new URL("../..", import.meta.url).pathname);
let dir: string;
let paths: Paths;
const stamp = { sha256: "x", size: 1, mtimeMs: Date.parse("2026-01-02T00:00:00Z") };
const state = (o: Partial<State> = {}): State => ({
  version: 1, binary: "", installed: stamp, base: stamp, patchFingerprint: "fp", held: false, ...o,
});
const report = (o: Partial<Report> = {}): Report => ({
  at: "2026-01-02T00:00:00.000Z", command: "apply", binary: "", base: "", adoptedBase: false, strict: false, out: null,
  installed: true, changedModules: [], features: [{ name: "a", status: "applied", patches: ["p"] }], passes: 1, warnings: [], durationMs: 1, ...o,
});
const bundle = (abi: number) =>
  `exports.abi=${abi};exports.register=(api)=>{if(api.slots.includes("x"))api.add("one","value","x",()=>1);else api.log("feature one left out; missing slots: x")};`;

beforeEach(() => {
  vi.clearAllMocks();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-doctor-"));
  paths = {
    repo,
    binary: path.join(dir, "claude"),
    bundle: path.join(dir, "bundle.cjs"),
    reportJson: path.join(dir, "report.json"),
    runtimeLog: path.join(dir, "runtime.log"),
    tokensSh: path.join(dir, "tokens.sh"),
    claudeDir: dir,
  } as Paths;
  readState.mockReturnValue(state({ binary: paths.binary }));
  fs.writeFileSync(paths.binary, `head ${renderRuntime({ slots: ["x"], host: [] })} tail`);
  fs.writeFileSync(paths.bundle, bundle(ABI));
  fs.writeFileSync(paths.reportJson, JSON.stringify(report()));
});

const lines = async () => (await diagnose(paths)).map((f) => `${f.level} ${f.what}: ${f.detail}`);

describe("diagnose", () => {
  it("passes a binary and bundle that fit", async () => {
    const got = await lines();
    expect(got).toContain(`ok binary: runtime ABI ${ABI}, 1 slots, 0 host bindings`);
    expect(got).toContain("ok bundle: 1 features register");
    expect(got.filter((l) => l.startsWith("fail") || l.startsWith("warn"))).toEqual([]);
  });

  it("warns when the status line's colors are not the tokens'", async () => {
    fs.writeFileSync(paths.tokensSh, renderShell(color, { name: "", colors: {} }));
    expect(await lines()).toContain("ok status line: its colors match the tokens");
    fs.appendFileSync(paths.tokensSh, "CLAUDE_SKIN_OLD='1;2;3'\n");
    expect((await lines()).some((l) => l.startsWith("warn status line:"))).toBe(true);
  });

  it("fails a binary with no runtime and a missing bundle", async () => {
    fs.writeFileSync(paths.binary, "stock");
    fs.rmSync(paths.bundle);
    const got = await lines();
    expect(got.some((l) => l.startsWith("fail binary:") && l.includes("no claude-skin runtime"))).toBe(true);
    expect(got.some((l) => l.startsWith("fail bundle:") && l.includes("tweakcc skin build"))).toBe(true);
  });

  it("fails a bundle with another ABI, and warns of one older than its sources", async () => {
    fs.writeFileSync(paths.bundle, bundle(ABI + 1));
    builtFingerprint.mockReturnValue("old");
    const got = await lines();
    expect(got).toContain("warn bundle: older than its sources; run `tweakcc skin build`");
    expect(got.some((l) => l.startsWith(`fail bundle: ABI ${ABI + 1}`))).toBe(true);
  });

  it("warns of features the bundle leaves out, skipped features, and a stale binary", async () => {
    fs.writeFileSync(paths.binary, renderRuntime({ slots: ["y"], host: [] }));
    fs.writeFileSync(paths.reportJson, JSON.stringify(report({ features: [{ name: "a", status: "skipped", reason: "p: gone", patches: ["p"] }] })));
    matchesStamp.mockResolvedValue(false);
    const got = await lines();
    expect(got).toContain("warn bundle: feature one left out; missing slots: x");
    expect(got).toContain("warn last run: skipped a: p: gone");
    expect(got.some((l) => l.startsWith("warn binary: changed since the last combined apply"))).toBe(true);
  });

  it("shows runtime log entries since the install, but not left-out lines", async () => {
    fs.writeFileSync(
      paths.runtimeLog,
      [
        "2026-01-01T00:00:00.000Z before the install",
        "2026-01-03T00:00:00.000Z feature one left out; missing slots: x",
        "2026-01-03T00:00:01.000Z feature b is off until restart: slot s: Error: boom",
        "    at f (x.js:1:1)",
      ].join("\n"),
    );
    const got = await lines();
    expect(got.filter((l) => l.startsWith("warn runtime log"))).toEqual([
      `warn runtime log: 1 entries since the install, in ${paths.runtimeLog}; the latest:`,
      "warn runtime log: feature b is off until restart: slot s: Error: boom",
    ]);
  });
});

describe("logSince", () => {
  it("joins continuation lines to their entry", () => {
    const file = path.join(dir, "log");
    fs.writeFileSync(file, "2026-01-03T00:00:00.000Z a\n  b\n2026-01-04T00:00:00.000Z c\n");
    expect(logSince(file, 0).map((e) => e.message)).toEqual(["a\n  b", "c"]);
    expect(logSince(path.join(dir, "none"), 0)).toEqual([]);
  });
});
