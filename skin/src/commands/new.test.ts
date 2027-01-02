import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import type { Paths } from "../paths.ts";
import { badName, cutFixture, scaffold } from "./new.ts";

let repo: string;
let out: string[];
const run = (kind: "feature" | "component" | "slot", name: string, anchor: string | null = null) =>
  scaffold({ repo } as Paths, {
    kind,
    name,
    anchor,
    log: (l) => out.push(l),
    modules: async () => ({ set: { names: ["a.js", "b.js"], sources: ["let x=1;", `${"p".repeat(700)}ANCHOR(q)${"s".repeat(700)}`] }, version: "9.9.9" }),
  });

beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-new-"));
  out = [];
});

describe("badName", () => {
  it("wants camelCase features and slot groups, PascalCase components", () => {
    expect(badName("feature", "prompt/promptRow")).toBeNull();
    expect(badName("slot", "prompt/PromptRow")).toMatch(/camelCase/);
    expect(badName("component", "prompt/PromptRow")).toBeNull();
    expect(badName("component", "prompt/prompt-row")).toMatch(/PascalCase/);
  });

  it("wants an area, and shared only for slots", () => {
    expect(badName("feature", "promptRow")).toMatch(/<area>\/<name>/);
    expect(badName("feature", "shared/promptRow")).toMatch(/<area>/);
    expect(badName("slot", "shared/promptRow")).toBeNull();
    expect(badName("component", "prompt/../PromptRow")).toMatch(/<area>/);
  });
});

describe("cutFixture", () => {
  const set = { names: ["a.js", "b.js"], sources: ["xAx", "yBy BB"] };

  it("cuts around the one hit", () => {
    expect(cutFixture(set, "A", 1)).toEqual({ module: "a.js", excerpt: "xAx" });
  });

  it("refuses an anchor that is missing, repeated, or in two modules", () => {
    expect(() => cutFixture(set, "Z")).toThrow(/no module/);
    expect(() => cutFixture(set, "B")).toThrow(/more than once/);
    expect(() => cutFixture({ names: ["a", "b"], sources: ["Q", "Q"] }, "Q")).toThrow(/2 modules/);
  });
});

describe("scaffold", () => {
  it("writes a feature and its test, and says where to register it", async () => {
    expect(await run("feature", "prompt/promptRow")).toBe(0);
    expect(fs.readFileSync(path.join(repo, "src/features/prompt/promptRow.ts"), "utf8")).toContain('name: "promptRow"');
    expect(fs.existsSync(path.join(repo, "src/features/prompt/promptRow.test.ts"))).toBe(true);
    expect(out.at(-1)).toMatch(/^register in claude-skin\.config\.ts/);
  });

  it("writes a component with its test and preview", async () => {
    expect(await run("component", "prompt/PromptRow")).toBe(0);
    for (const f of ["PromptRow.tsx", "PromptRow.test.tsx", "PromptRow.preview.tsx"])
      expect(fs.existsSync(path.join(repo, "src/components/prompt", f))).toBe(true);
  });

  it("writes a slot group with a fixture cut from the stock module", async () => {
    expect(await run("slot", "prompt/promptRow", "ANCHOR(q)")).toBe(0);
    const fixture = JSON.parse(fs.readFileSync(path.join(repo, "src/patch/fixtures/slots/prompt/promptRow.json"), "utf8"));
    expect(fixture.version).toBe("9.9.9");
    expect(fixture.slots.promptRow.module).toBe("b.js");
    expect(fixture.slots.promptRow.excerpt).toHaveLength(600 + 9 + 600);
    expect(fs.readFileSync(path.join(repo, "src/patch/slots/prompt/promptRow.ts"), "utf8")).toContain('new RegExp("ANCHOR\\\\(q\\\\)")');
  });

  it("writes nothing over an existing file, nor for a bad name or anchor", async () => {
    fs.mkdirSync(path.join(repo, "src/features/prompt"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src/features/prompt/promptRow.test.ts"), "mine");
    expect(await run("feature", "prompt/promptRow")).toBe(1);
    expect(fs.existsSync(path.join(repo, "src/features/prompt/promptRow.ts"))).toBe(false);
    expect(await run("feature", "prompt/PromptRow")).toBe(2);
    expect(await run("slot", "prompt/other", "nowhere")).toBe(1);
    expect(out).toContain("claude-skin: --anchor is in no module of the stock binary");
  });
});
