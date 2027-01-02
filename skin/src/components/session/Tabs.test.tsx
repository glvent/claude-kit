import { render } from "ink-testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveSession, TurnState } from "@host";
import { click, createStore, fake, press, resetHost } from "../../host/testing.tsx";
import { header as headerFeature } from "../../features/session/header.tsx";
import { tabs as tabsFeature } from "../../features/session/tabs.ts";
import { Header, headerHeight } from "./Header.tsx";
import { glyph } from "../../tokens/glyph.ts";
import { Tabs, ownJob, sessionTabs, switchMessage, switchTarget, tabKey, tabsShown } from "./Tabs.tsx";

const settle = () => new Promise<void>((r) => setImmediate(r));
const tick = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await settle();
};
const rows = (frame: string | undefined) => (frame ?? "").split("\n");

const bg = (jobId: string, startedAt: number, extra: Partial<LiveSession> = {}): LiveSession => ({
  pid: startedAt,
  sessionId: `s-${jobId}`,
  kind: "bg",
  jobId,
  name: `task ${jobId}`,
  status: "idle",
  startedAt,
  ...extra,
});

const asWorker = (job = "bbbb2222") => {
  vi.stubEnv("CLAUDE_CODE_SESSION_KIND", "bg");
  vi.stubEnv("CLAUDE_BG_BACKEND", "daemon");
  vi.stubEnv("CLAUDE_JOB_DIR", `/home/me/.claude/jobs/${job}`);
};

beforeEach(() => {
  resetHost();
  vi.stubEnv("CLAUDE_CODE_SESSION_KIND", "");
  vi.spyOn(process, "cwd").mockReturnValue("/work/project");
  vi.stubEnv("HOME", "/home/me");
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("session helpers", () => {
  it("knows its job only as a daemon background session", () => {
    expect(ownJob()).toBeUndefined();
    asWorker("abcd1234");
    expect(ownJob()).toBe("abcd1234");
    vi.stubEnv("CLAUDE_BG_BACKEND", "tmux");
    expect(ownJob()).toBeUndefined();
  });

  it("shows tabs only with the session bindings", () => {
    expect(tabsShown()).toBe(true);
    asWorker();
    expect(tabsShown()).toBe(true);
    fake.sessions = false;
    expect(tabsShown()).toBe(false);
  });

  it("hides tabs in a background session the daemon does not run", () => {
    vi.stubEnv("CLAUDE_CODE_SESSION_KIND", "bg");
    expect(tabsShown()).toBe(false);
  });

  it("round-trips a switch through the code the agents view strips", () => {
    const msg = switchMessage("abcd1234");
    expect(msg).toBe("EKICKED: Switch to session abcd1234");
    expect(switchTarget(msg.replace(/^EKICKED:\s*/, ""))).toBe("abcd1234");
    expect(switchTarget("Session opened in another window")).toBeUndefined();
    expect(switchTarget(undefined)).toBeUndefined();
  });

  it("keeps background sessions and this one, oldest first, without spare workers", () => {
    const all = [bg("c", 3), { ...bg("i", 0), kind: "interactive" }, bg("a", 1), { ...bg("x", 2), jobId: undefined }, bg("s", 2, { spare: true }), { ...bg("me", 4), kind: "interactive" }];
    expect(sessionTabs(all, 4).map((s) => s.jobId)).toEqual(["a", "c", "me"]);
  });

  it("reads Meta+digit and the Option characters of a Mac keyboard", () => {
    expect(tabKey("1", { meta: true })).toBe(0);
    expect(tabKey("9", { meta: true })).toBe(8);
    expect(tabKey("1", {})).toBeUndefined();
    expect(tabKey("0", { meta: true })).toBeUndefined();
    expect(tabKey("¡", {})).toBe(0);
    expect(tabKey("™", {})).toBe(1);
  });
});

describe("Tabs", () => {
  it("draws one tab per background session, numbered, with this one marked", async () => {
    fake.live = [bg("aaaa1111", 1, { name: "fix login" }), bg("bbbb2222", 2, { name: "docs" })];
    const app = render(<Tabs job="bbbb2222" />);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe("  1 fix login   2 docs");
    app.unmount();
  });

  it("puts an icon before a busy or waiting session", async () => {
    fake.live = [bg("aaaa1111", 1, { name: "build", status: "busy" }), bg("bbbb2222", 2, { name: "ask", status: "waiting" })];
    const app = render(<Tabs job="bbbb2222" />);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe(`  1 ${glyph.tabBusy} build   2 ${glyph.tabWaiting} ask`);
    app.unmount();
  });

  it("switches by key, and only consumes a key that names a tab", async () => {
    fake.live = [bg("aaaa1111", 1), bg("bbbb2222", 2)];
    const app = render(<Tabs job="bbbb2222" />);
    await tick(0);
    expect(press("1", { meta: true })).toBe(true);
    expect(fake.detached).toEqual(["EKICKED: Switch to session aaaa1111"]);
    // Its own tab: consumed, no detach.
    expect(press("2", { meta: true })).toBe(true);
    expect(press("3", { meta: true })).toBe(false);
    expect(press("1")).toBe(false);
    expect(fake.detached).toHaveLength(1);
    app.unmount();
  });

  it("switches on a click", async () => {
    fake.live = [bg("aaaa1111", 1), bg("bbbb2222", 2)];
    const app = render(<Tabs job="bbbb2222" />);
    await tick(0);
    click(0);
    click(1);
    expect(fake.detached).toEqual(["EKICKED: Switch to session aaaa1111"]);
    app.unmount();
  });

  it("follows sessions as they start and end", async () => {
    fake.live = [bg("aaaa1111", 1)];
    const app = render(<Tabs job="aaaa1111" />);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe("  1 task aaaa1111");
    fake.live = [bg("aaaa1111", 1), bg("cccc3333", 3)];
    await tick(2000);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe("  1 task aaaa1111   2 task cccc3333");
    app.unmount();
  });

  it("shortens titles to fit the terminal", async () => {
    fake.columns = 40;
    fake.live = [bg("a", 1, { name: "a very long session title" }), bg("b", 2), bg("c", 3)];
    const app = render(<Tabs job="a" />);
    await tick(0);
    const first = rows(app.lastFrame())[0] ?? "";
    expect(first.trimEnd().length).toBeLessThanOrEqual(40);
    expect(first).toContain("…");
    app.unmount();
  });
});

describe("Tabs in a plain session", () => {
  const me = (startedAt: number): LiveSession => ({ pid: process.pid, sessionId: "session-1", kind: "interactive", startedAt });

  it("marks this session's tab and names it a new chat until it has a title", async () => {
    fake.live = [bg("aaaa1111", 1, { name: "fix login" }), me(2)];
    const app = render(<Tabs />);
    await tick(0);
    expect(rows(app.lastFrame())[0]?.trimEnd()).toBe("  1 fix login   2 New chat");
    app.unmount();
  });

  it("moves to the background and opens the tab's session, by key or click", async () => {
    fake.live = [bg("aaaa1111", 1), me(2), bg("cccc3333", 3)];
    const app = render(<Tabs />);
    await tick(0);
    expect(press("1", { meta: true })).toBe(true);
    expect(press("2", { meta: true })).toBe(true);
    click(2);
    expect(fake.attached).toEqual(["aaaa1111", "cccc3333"]);
    expect(fake.detached).toEqual([]);
    app.unmount();
  });

  it("does nothing outside the REPL, where there is no gesture", async () => {
    fake.attached = null;
    fake.live = [bg("aaaa1111", 1), me(2)];
    const app = render(<Tabs />);
    await tick(0);
    expect(press("1", { meta: true })).toBe(true);
    expect(fake.detached).toEqual([]);
    app.unmount();
  });
});

describe("Header with tabs", () => {
  const idle = () => createStore<TurnState>({ isLoading: false }).store;

  it("adds the tabs row above the title in a background session", async () => {
    asWorker("bbbb2222");
    fake.title = "Fix login";
    fake.live = [bg("aaaa1111", 1, { name: "other" }), bg("bbbb2222", 2, { name: "Fix login" })];
    expect(headerHeight()).toBe(2);
    const app = render(<Header turn={idle()} stock={() => null} />);
    await tick(0);
    const r = rows(app.lastFrame());
    expect(r).toHaveLength(2);
    expect(r[0]?.trimEnd()).toBe("  1 other   2 Fix login");
    expect(r[1]?.trimEnd()).toBe(" project › Fix login");
    app.unmount();
  });

  it("adds the tabs row in a plain session too", () => {
    expect(headerHeight()).toBe(2);
  });

  it("leaves the row out when the header feature turns tabs off", async () => {
    const off = headerFeature({ tabs: false });
    expect((off.value?.["header.rows"] as () => number)()).toBe(1);
    expect((headerFeature().value?.["header.rows"] as () => number)()).toBe(2);
    fake.title = "Fix login";
    fake.live = [bg("aaaa1111", 1, { name: "other" })];
    const Fill = off.fill?.header as typeof Header;
    const app = render(<Fill turn={idle()} stock={() => null} />);
    await tick(0);
    const r = rows(app.lastFrame());
    expect(r).toHaveLength(1);
    expect(r[0]?.trimEnd()).toBe(" project › Fix login");
    app.unmount();
  });

  it("is the plain header without the bindings", () => {
    fake.sessions = false;
    expect(headerHeight()).toBe(1);
    asWorker();
    fake.sessions = false;
    expect(headerHeight()).toBe(1);
  });
});

describe("tabs feature", () => {
  const target = tabsFeature().value?.["tabs.target"] as (stock: unknown, ctx: unknown) => unknown;

  it("names the job of a switch message, and leaves any other message to the list", () => {
    expect(target(undefined, { msg: "Switch to session abcd1234" })).toBe("abcd1234");
    expect(target(undefined, { msg: "Session opened in another window" })).toBeUndefined();
    expect(target(undefined, {})).toBeUndefined();
  });
});
