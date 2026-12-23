import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Paths } from "../paths.ts";
import type { State } from "../types.ts";

const readState = vi.fn<() => State>();
const matchesStamp = vi.fn(async () => true);
const patchFingerprint = vi.fn(() => "fp");
const apply = vi.fn(async (_p: Paths, _o: { log: (l: string) => void }) => 0);
const build = vi.fn(async () => 0);
const builtFingerprint = vi.fn<() => string | null>(() => "bf");
const bundleFingerprint = vi.fn(() => "bf");

vi.mock("../install/state.ts", () => ({ readState, matchesStamp, patchFingerprint }));
vi.mock("./apply.ts", () => ({ apply }));
vi.mock("./build.ts", () => ({ build, builtFingerprint, bundleFingerprint }));

const { up, styleApply, styleBuild } = await import("./up.ts");
const { summarize } = await import("../install/report.ts");
const plain = { color: false, tty: false };

const paths = { binary: "/bin/claude" } as Paths;
const stamp = { sha256: "x", size: 1, mtimeMs: 1 };
const state = (o: Partial<State> = {}): State => ({
  version: 1, binary: "/bin/claude", installed: stamp, base: stamp, patchFingerprint: "fp", held: false, ...o,
});

beforeEach(() => {
  vi.clearAllMocks();
  matchesStamp.mockResolvedValue(true);
  builtFingerprint.mockReturnValue("bf");
  build.mockResolvedValue(0);
});

describe("up", () => {
  it("leaves a held binary alone and says why", async () => {
    readState.mockReturnValue(state({ held: true }));
    const log = vi.fn();
    expect(await up(paths, { log, style: plain })).toBe(0);
    expect(log.mock.calls.map(([l]) => l)).toEqual([
      "",
      "  ! patches   held by `tweakcc --restore` · run `tweakcc --apply` to patch again",
      "",
    ]);
    expect(apply).not.toHaveBeenCalled();
  });

  it("is silent and does not apply when up to date", async () => {
    readState.mockReturnValue(state());
    const log = vi.fn();
    expect(await up(paths, { log, style: plain })).toBe(0);
    expect(log).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    expect(matchesStamp).toHaveBeenCalledWith("/bin/claude", stamp, { quick: true });
  });

  it.each([
    ["the binary changed", () => matchesStamp.mockResolvedValue(false), state()],
    ["the patches changed", () => {}, state({ patchFingerprint: "old" })],
    ["another binary was recorded", () => {}, state({ binary: "/other" })],
  ])("re-applies when %s", async (_n, arrange, s) => {
    readState.mockReturnValue(s);
    arrange();
    const log = vi.fn();
    apply.mockResolvedValueOnce(1);
    expect(await up(paths, { log, style: plain })).toBe(1);
    expect(log).toHaveBeenCalledWith("  … patches   applying · combined apply");
    expect(apply).toHaveBeenCalledWith(paths, { strict: false, out: null, log: expect.any(Function) });
  });

  it("does not build when the bundle is current", async () => {
    readState.mockReturnValue(state());
    await up(paths, { log: vi.fn(), style: plain });
    expect(build).not.toHaveBeenCalled();
  });

  it("builds only the bundle when it is stale or missing on a current install", async () => {
    for (const built of ["old", null]) {
      readState.mockReturnValue(state());
      builtFingerprint.mockReturnValue(built);
      const log = vi.fn();
      expect(await up(paths, { log, style: plain })).toBe(0);
      expect(build).toHaveBeenLastCalledWith(paths, { log: expect.any(Function) });
    }
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not build when held", async () => {
    readState.mockReturnValue(state({ held: true }));
    builtFingerprint.mockReturnValue(null);
    await up(paths, { log: vi.fn(), style: plain });
    expect(build).not.toHaveBeenCalled();
  });

  it("lets the combined apply stage a stale bundle before publishing either file", async () => {
    readState.mockReturnValue(state({ patchFingerprint: "old" }));
    builtFingerprint.mockReturnValue(null);
    apply.mockResolvedValueOnce(1);
    expect(await up(paths, { log: vi.fn(), style: plain })).toBe(1);
    expect(build).not.toHaveBeenCalled();
    expect(apply).toHaveBeenCalledOnce();
  });

  it("returns 1 after a failed build even when nothing needs applying", async () => {
    readState.mockReturnValue(state());
    builtFingerprint.mockReturnValue(null);
    build.mockResolvedValue(1);
    expect(await up(paths, { log: vi.fn(), style: plain })).toBe(1);
    expect(apply).not.toHaveBeenCalled();
  });

  it("prints apply's result in place of the waiting row on a terminal", async () => {
    readState.mockReturnValue(state({ patchFingerprint: "old" }));
    apply.mockImplementationOnce(async (_p: Paths, o: { log: (l: string) => void }) => {
      o.log("skipped tidyTools: anchor not found");
      o.log("claude-skin: 57/58 features, 12 modules changed, installed in 18.2s");
      return 3;
    });
    const lines: string[] = [];
    expect(await up(paths, { log: (l) => lines.push(l), style: { color: false, tty: true } })).toBe(3);
    expect(lines).toEqual([
      "",
      "  … patches   applying · combined apply",
      "\x1b[1A\x1b[2K  ✓ patches   applied · 18.2s",
      "    ! tidyTools  anchor not found",
      "",
    ]);
  });
});

describe("styleApply", () => {
  const report = (o: object) =>
    ({ command: "apply", out: null, durationMs: 18200, changedModules: ["a", "b"], warnings: ["custom-patches differ"], features: [
      { name: "a", status: "applied" }, { name: "b", status: "skipped", reason: "anchor not found" },
    ], ...o }) as never;

  it("reads summarize's own lines", () => {
    expect(styleApply(summarize(report({})), plain)).toEqual([
      "  ✓ patches   applied · 18.2s",
      "    ! b  anchor not found",
      "    ! custom-patches differ",
    ]);
    expect(styleApply(summarize(report({ error: "boom", warnings: [] })), plain)).toEqual([
      "  ✗ patches   failed · see the apply report",
      "              boom",
      "    ! b  anchor not found",
    ]);
  });

  it("colors the mark and dims the details", () => {
    expect(styleApply(["claude-skin: 1/1 features, 1 module changed, installed in 2.0s"], { color: true, tty: true })).toEqual([
      "  \x1b[32m✓\x1b[0m patches   applied\x1b[2m · 2.0s\x1b[0m",
    ]);
  });
});

describe("styleBuild", () => {
  it("reads build's lines", () => {
    expect(styleBuild(["claude-skin: built /x/bundle.cjs (107.6 KB, 60 ms)"], 0, plain)).toEqual(["  ✓ bundle    rebuilt · 60ms"]);
    expect(styleBuild(["src/a.ts:1:2: Expected"], 1, plain)).toEqual(["  ✗ bundle    build failed", "              src/a.ts:1:2: Expected"]);
    expect(styleBuild(["claude-skin: build failed: boom"], 1, plain)).toEqual(["  ✗ bundle    build failed", "              boom"]);
  });

  it("puts each sentence of an error on its own line, paths from ~", () => {
    const err = `${process.env.HOME}/bin/claude changed while applying. Run \`tweakcc --apply -y\`.`;
    expect(styleApply([`claude-skin: failed: ${err}`], plain)).toEqual([
      "  ✗ patches   failed · see the apply report",
      "              ~/bin/claude changed while applying.",
      "              Run `tweakcc --apply -y`.",
    ]);
  });
});
