import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Paths } from "../paths.ts";
import type { State } from "../types.ts";

const readState = vi.fn<() => State>();
const matchesStamp = vi.fn(async () => true);
const patchFingerprint = vi.fn(() => "fp");
const apply = vi.fn(async () => 0);
const build = vi.fn(async () => 0);
const builtFingerprint = vi.fn<() => string | null>(() => "bf");
const bundleFingerprint = vi.fn(() => "bf");

vi.mock("../install/state.ts", () => ({ readState, matchesStamp, patchFingerprint }));
vi.mock("./apply.ts", () => ({ apply }));
vi.mock("./build.ts", () => ({ build, builtFingerprint, bundleFingerprint }));

const { up } = await import("./up.ts");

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
    expect(await up(paths, { log })).toBe(0);
    expect(log).toHaveBeenCalledWith("claude-skin: held by `claude-skin restore`; run `claude-skin apply` to patch again");
    expect(apply).not.toHaveBeenCalled();
  });

  it("is silent and does not apply when up to date", async () => {
    readState.mockReturnValue(state());
    const log = vi.fn();
    expect(await up(paths, { log })).toBe(0);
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
    expect(await up(paths, { log })).toBe(1);
    expect(log).toHaveBeenCalledWith("\x1b[2mRe-applying claude-skin patches (about 20s)...\x1b[0m");
    expect(apply).toHaveBeenCalledWith(paths, { strict: false, out: null, log });
  });

  it("does not build when the bundle is current", async () => {
    readState.mockReturnValue(state());
    await up(paths, { log: vi.fn() });
    expect(build).not.toHaveBeenCalled();
  });

  it("builds when the bundle is stale or missing, before checking the apply state", async () => {
    for (const built of ["old", null]) {
      readState.mockReturnValue(state());
      builtFingerprint.mockReturnValue(built);
      const log = vi.fn();
      expect(await up(paths, { log })).toBe(0);
      expect(build).toHaveBeenLastCalledWith(paths, { log });
    }
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not build when held", async () => {
    readState.mockReturnValue(state({ held: true }));
    builtFingerprint.mockReturnValue(null);
    await up(paths, { log: vi.fn() });
    expect(build).not.toHaveBeenCalled();
  });

  it("still applies after a failed build, and returns 1", async () => {
    readState.mockReturnValue(state({ patchFingerprint: "old" }));
    builtFingerprint.mockReturnValue(null);
    build.mockResolvedValue(1);
    expect(await up(paths, { log: vi.fn() })).toBe(1);
    expect(apply).toHaveBeenCalled();
  });

  it("returns 1 after a failed build even when nothing needs applying", async () => {
    readState.mockReturnValue(state());
    builtFingerprint.mockReturnValue(null);
    build.mockResolvedValue(1);
    expect(await up(paths, { log: vi.fn() })).toBe(1);
    expect(apply).not.toHaveBeenCalled();
  });
});
