import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { meta, resume, row } from "./resume.ts";

// The legacy patch's own row helpers, cut from its output on the picker.
const { legacy } = JSON.parse(fs.readFileSync(new URL("../../patch/fixtures/slots/session/resume.json", import.meta.url), "utf8")).slots.picker;
const helpers = (legacy as string).match(/function __rsAgo\([^]*?(?=function Fro\()/)?.[0] as string;

// Host stand-ins: the width counts code units without ANSI, truncate marks its cut, dim brackets.
const text = {
  width: (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "").length,
  truncate: (s: string, n: number) => `${s.slice(0, n - 1)}~`,
  dim: (s: string) => `<${s}>`,
};
const titleOf = (log: { title: string }) => log.title;
const old = new Function("oe", "Ct", "ybe", "Re", `${helpers}return{__rsMeta,__rsRow}`)(text.width, text.truncate, titleOf, { dim: text.dim }) as {
  __rsMeta: (log: object) => string;
  __rsRow: (title: (n: number) => string, right: string, w: number, o: object | undefined, log: object, prev: object | null) => string;
};

const NOW = Date.now();
const logs = [
  { modified: NOW - 5_000 },
  { modified: NOW - 3 * 3600e3, gitBranch: "main", tag: "wip" },
  { modified: NOW - 9 * 86400e3, isArchived: true, sessionKind: "bg", gitBranch: "feature/a-very-long-branch-name-here", prNumber: 42 },
  { modified: NOW - 400 * 86400e3, agentSetting: "reviewer" },
];

describe("meta", () => {
  it("is the legacy patch's metadata", () => {
    for (const log of logs) expect(meta(log, NOW)).toBe(old.__rsMeta(log));
  });
});

describe("row", () => {
  const title = (s: string, w: number) => (n: number) => s.slice(0, Math.max(0, w - n));
  const cases = [
    { name: "Fix the login redirect", meta: "3h · main", snippet: null, width: 80, kind: undefined },
    { name: "Child", meta: "2d", snippet: "found it in \x1b[1mauth.ts\x1b[22m   here", width: 60, kind: { isChild: true } },
    { name: "Group", meta: "1w · a-very-long-branch-name-that-goes-on", snippet: null, width: 40, kind: { isGroupHeader: true, forkCount: 2 } },
    { name: "Narrow", meta: "now", snippet: null, width: 10, kind: undefined },
  ];

  it("is the legacy patch's row, with and without a repeated title", () => {
    for (const c of cases)
      for (const repeat of [false, true]) {
        const log = { title: c.name };
        const prev = repeat ? { title: c.name } : { title: "other" };
        const got = row({ title: title(c.name, c.width), meta: c.meta, snippet: c.snippet, width: c.width, kind: c.kind, repeat, text });
        expect(got).toBe(old.__rsRow(title(c.name, c.width), c.snippet ?? c.meta, c.width, c.kind, log, prev));
      }
  });
});

describe("resume", () => {
  const f = resume();

  it("makes each row a striped label, with no description", () => {
    const ctx = { title: () => "T", meta: "now", snippet: null, width: 20, kind: undefined, repeat: false, text };
    expect(f.props?.["resume.row"]?.({ label: "x", description: "y", dimDescription: true }, ctx)).toEqual({ stripe: true, label: row(ctx) });
  });

  it("shortens the toggle hints and leaves others alone", () => {
    const label = f.value?.["resume.label"];
    expect(label?.("show all projects", undefined)).toBe("all repos");
    expect(label?.("only show current worktree", undefined)).toBe("this tree");
    expect(label?.("something new", undefined)).toBe("something new");
  });

  it("lays out one row per session across the terminal", () => {
    expect(f.value?.["resume.rowHeight"]?.(4, undefined)).toBe(1);
    expect(f.value?.["resume.width"]?.(96, { columns: 100 })).toBe(100);
    expect(f.value?.["resume.rowWidth"]?.(92, { width: 100 })).toBe(98);
    expect(f.value?.["resume.columns"]?.(96, { terminal: 100 })).toBe(100);
    expect(f.props?.["resume.frame"]?.({}, { columns: 96, terminal: 100 })).toEqual({ marginX: -2 });
    expect(f.props?.["resume.dialog"]?.({ color: "permission" }, undefined)).toEqual({ color: "permission", insetX: 0 });
  });

  it("stripes even rows only", () => {
    expect(f.value?.["list.stripe"]?.(undefined, { index: 2 })).toBe("composerSidebarBackground");
    expect(f.value?.["list.stripe"]?.(undefined, { index: 3 })).toBeUndefined();
  });

  it("fills the search bar with the prompt's color", () => {
    expect(f.value?.["resume.search"]?.(undefined, undefined)).toEqual({ backgroundColor: "userMessageBackground", paddingX: 1, paddingY: 1 });
  });

  it("drops italics and the typing hint", () => {
    expect(f.gate?.["resume.italic"]?.(true, undefined)).toBe(false);
    expect(f.gate?.["resume.typeHint"]?.(true, undefined)).toBe(false);
  });

  it("shortens forks, artifacts and the project path", () => {
    expect(f.value?.["resume.forks"]?.(" (+2 other sessions)", { count: 2 })).toBe(" +2");
    expect(f.value?.["resume.artifacts"]?.("  @ 3", { icon: "@", count: 3 })).toBe(" @3");
    expect(f.value?.["resume.project"]?.("/a/b/claude-skin", undefined)).toBe("claude-skin");
  });
});
