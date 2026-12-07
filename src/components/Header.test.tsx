import { render } from "ink-testing-library";
import { color } from "../tokens/color.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Store, TurnState } from "@host";
import { createStore, fake, fireTitleChange, lastTree, resetHost, setPr } from "../host/testing.tsx";
import { Header } from "./Header.tsx";

const stock = () => null;
const settle = () => new Promise<void>((r) => setImmediate(r));
// Real timers run the rest, so ink's own rendering is not stuck behind fake ones.
const tick = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await settle();
};

const mount = (turn: Store<TurnState>) => render(<Header turn={turn} stock={stock} />);
const idle = () => createStore<TurnState>({ isLoading: false });
const rows = (frame: string | undefined) => (frame ?? "").split("\n");

beforeEach(() => {
  resetHost();
  // The tabs row has its own tests, in Tabs.test.tsx.
  fake.sessions = false;
  vi.spyOn(process, "cwd").mockReturnValue("/work/project");
  vi.stubEnv("HOME", "/home/me");
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Header", () => {
  it("draws one row with the breadcrumb", async () => {
    fake.title = "Fix login";
    fake.branch = "main";
    const app = mount(idle().store);
    await tick(0);
    const r = rows(app.lastFrame());
    expect(r).toHaveLength(1);
    expect(r[0]?.trimEnd()).toMatch(/^ project › Fix login │ \S main$/u);
    app.unmount();
  });

  it("shows the open PR after the branch, and follows it as it changes", async () => {
    fake.title = "Fix login";
    fake.branch = "main";
    setPr({ number: 42, url: "https://github.com/o/r/pull/42", reviewState: "pending" });
    const app = mount(idle().store);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toMatch(/^ project › Fix login │ \S main · PR #42$/u);
    setPr(null);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toMatch(/^ project › Fix login │ \S main$/u);
    setPr({ number: 7, url: "https://gitlab.com/o/r/-/merge_requests/7", kind: "mr" });
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toMatch(/^ project › Fix login │ \S main · MR !7$/u);
    app.unmount();
  });

  it("leaves out the branch part when the branch is empty", async () => {
    fake.title = "Fix login";
    const app = mount(idle().store);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe(" project › Fix login");
    app.unmount();
  });

  it("draws nothing below 15 rows", async () => {
    fake.rows = 14;
    const app = mount(idle().store);
    await tick(0);
    expect(app.lastFrame()?.trim() ?? "").toBe("");
    expect(lastTree()).toEqual([]);
    app.unmount();
  });

  it("cuts the directory at 20 and the title at 24 with an ellipsis", async () => {
    vi.spyOn(process, "cwd").mockReturnValue("/work/" + "d".repeat(30));
    fake.title = "t".repeat(40);
    const app = mount(idle().store);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe(` ${"d".repeat(19)}… › ${"t".repeat(23)}…`);
    app.unmount();
  });

  it("keeps a title of exactly 24 and a directory of exactly 20", async () => {
    vi.spyOn(process, "cwd").mockReturnValue("/work/" + "d".repeat(20));
    fake.title = "t".repeat(24);
    const app = mount(idle().store);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe(` ${"d".repeat(20)} › ${"t".repeat(24)}`);
    app.unmount();
  });

  it("shows ~ for the home directory, with or without a trailing slash", async () => {
    vi.spyOn(process, "cwd").mockReturnValue("/home/me/");
    const app = mount(idle().store);
    await tick(0);
    expect(rows(app.lastFrame())[0]).toContain(" ~ › ");
    app.unmount();
  });

  it("falls back to New chat", async () => {
    fake.title = "  \n ";
    const app = mount(idle().store);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe(" project › New chat");
    app.unmount();
  });

  it("collapses whitespace in the title", async () => {
    fake.title = "a \n  b";
    const app = mount(idle().store);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe(" project › a b");
    app.unmount();
  });

  it("follows title changes", async () => {
    fake.title = "First";
    const app = mount(idle().store);
    await tick(0);
    expect(rows(app.lastFrame())[0]).toContain("First");
    fake.title = "Second";
    fireTitleChange();
    await tick(0);
    expect(rows(app.lastFrame())[0]).toContain("Second");
    app.unmount();
  });

  it("refreshes every 5 seconds", async () => {
    fake.title = "First";
    const app = mount(idle().store);
    await tick(0);
    fake.title = "Second";
    fake.branch = "dev";
    await tick(4999);
    expect(rows(app.lastFrame())[0]).toContain("First");
    await tick(1);
    expect(rows(app.lastFrame())[0]).toMatch(/Second │ \S dev/u);
    app.unmount();
  });

  it("stops listening when it unmounts", async () => {
    const app = mount(idle().store);
    await tick(0);
    expect(fake.listeners.size).toBe(1);
    app.unmount();
    expect(fake.listeners.size).toBe(0);
  });

  describe("element tree", () => {
    it("matches the spec when idle", async () => {
      fake.title = "Fix login";
      fake.branch = "main";
      const app = mount(idle().store);
      await tick(0);
      expect(lastTree()).toEqual([
        { type: "Box", depth: 0, props: { flexDirection: "column", width: "100%", height: 1, backgroundColor: color.terminalBackground, opaque: true } },
        { type: "Box", depth: 1, props: { flexDirection: "row", paddingLeft: 1, width: "100%", height: 1 } },
        { type: "Text", depth: 2, props: { wrap: "truncate-end" } },
        { type: "Text", depth: 3, props: { color: "inactive" }, text: "project" },
        { type: "Text", depth: 3, props: { dimColor: true }, text: " › " },
        { type: "Text", depth: 3, props: {} },
        { type: "Text", depth: 4, props: { bold: true, color: "claude" }, text: "Fix login" },
        { type: "Text", depth: 3, props: { color: "subtle" }, text: " │ \u{104278} " },
        { type: "Text", depth: 3, props: { color: "text" }, text: "main" },
      ]);
      app.unmount();
    });

    it("matches the spec while busy", async () => {
      fake.title = "abcdef";
      const { store } = createStore<TurnState>({ isLoading: true });
      const app = mount(store);
      await tick(0);
      // Frame 0: the lit position is -2, so column 0 is 2 away (band), 1 is 3 away.
      const letters = lastTree().filter((r) => r.depth === 4);
      expect(letters.map((r) => r.text)).toEqual([..."abcdef"]);
      expect(letters.map((r) => r.props)).toEqual([
        { bold: true, color: "claudeShimmer" },
        { bold: true, color: "claude" },
        { bold: true, color: "claude" },
        { bold: true, color: "claude" },
        { bold: true, color: "claude" },
        { bold: true, color: "claude" },
      ]);
      app.unmount();
    });
  });

  describe("glimmer", () => {
    const colorsOf = () => lastTree().filter((r) => r.depth === 4).map((r) => ("color" in r.props ? r.props.color : "lit"));
    const litIndex = () => colorsOf().indexOf("lit");

    it("advances the lit column every 70 ms and wraps after length + 10 frames", async () => {
      fake.title = "abcde";
      const { store } = createStore<TurnState>({ isLoading: true });
      const app = mount(store);
      await tick(0);
      expect(litIndex()).toBe(-1);
      // pos = frame % 15 - 2, so the first lit column appears at frame 2.
      await tick(70 * 2);
      expect(litIndex()).toBe(0);
      await tick(69);
      expect(litIndex()).toBe(0);
      await tick(1);
      expect(litIndex()).toBe(1);
      await tick(70 * 3);
      expect(litIndex()).toBe(4);
      // Frame 14 is pos 12; frame 15 wraps to pos -2 and frame 17 lights column 0 again.
      await tick(70 * 9);
      expect(litIndex()).toBe(-1);
      await tick(70 * 2);
      expect(litIndex()).toBe(0);
      app.unmount();
    });

    it("colors by distance: lit none, within 2 shimmer, the rest base", async () => {
      fake.title = "abcdefgh";
      const { store } = createStore<TurnState>({ isLoading: true });
      const app = mount(store);
      await tick(70 * 6); // frame 6, pos 4
      expect(colorsOf()).toEqual([
        "claude",
        "claude",
        "claudeShimmer",
        "claudeShimmer",
        "lit",
        "claudeShimmer",
        "claudeShimmer",
        "claude",
      ]);
      app.unmount();
    });

    it("restarts from frame 0 on each busy turn and stops when idle", async () => {
      fake.title = "abcde";
      const t = createStore<TurnState>({ isLoading: true });
      const app = mount(t.store);
      await tick(70 * 4);
      expect(litIndex()).toBe(2);
      t.setState({ isLoading: false });
      await tick(0);
      expect(lastTree().filter((r) => r.depth === 4)).toEqual([
        { type: "Text", depth: 4, props: { bold: true, color: "claude" }, text: "abcde" },
      ]);
      t.setState({ isLoading: true });
      await tick(0);
      expect(litIndex()).toBe(-1);
      app.unmount();
    });
  });
});
