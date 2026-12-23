import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolvePaths, type Paths } from "../paths.ts";
import { sync } from "./sync.ts";

let tmp: string;
let paths: Paths;
let lines: string[];
const log = (l: string) => lines.push(l);

const config = (color: string) =>
  JSON.stringify(
    {
      settings: {
        inputPatternHighlighters: [{ name: "URLs", foregroundColor: color }],
        inputBox: { chevronIdleThemeColor: "rgb(240,168,74)", cursorColor: "rgb(240,168,74)" },
        userMessageDisplay: { format: " \\x1b[38;2;240;168;74m􀄺\\x1b[39m {} " },
      },
    },
    null,
    2,
  );

const put = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), "claude-skin-sync-"));
  lines = [];
  paths = resolvePaths({
    ...process.env,
    CLAUDE_SKIN_CLAUDE_DIR: path.join(tmp, "claude"),
    CLAUDE_SKIN_TWEAKCC_DIR: path.join(tmp, "tweakcc"),
    CLAUDE_SKIN_HOME: path.join(tmp, "home"),
  });
  put(path.join(paths.claudeDir, "settings.json"), '{"theme":"custom:clay"}');
  put(path.join(paths.claudeDir, "themes/clay.json"), '{"overrides":{"cyan_FOR_SUBAGENTS_ONLY":"#5ad4e6"}}');
  put(paths.tweakccConfig, config("rgb(1,1,1)"));
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const backups = () => fs.readdirSync(paths.tweakcc).filter((f) => f.startsWith("config.before-claude-skin-"));

describe("sync", () => {
  it("writes both targets, then reports them unchanged", async () => {
    expect(await sync(paths, { dryRun: false, log })).toBe(0);
    expect(lines).toContain(`sync: ${paths.tweakccConfig}: written`);
    expect(lines).toContain(`sync: ${paths.tokensSh}: written`);
    expect(lines).toContain("  inputPatternHighlighters[\"URLs\"].foregroundColor: rgb(1,1,1) -> rgb(125,207,255)");
    expect(lines).toContain("sync: run `tweakcc --apply` so the binary takes the new config");
    expect(fs.readFileSync(paths.tokensSh, "utf8")).toContain("CLAUDE_SKIN_EFFORT_LOW='90;212;230'");
    expect(fs.readdirSync(paths.tweakcc).filter((f) => f.endsWith(".tmp"))).toEqual([]);
    expect(backups()).toHaveLength(1);
    expect(backups()[0]).toMatch(/^config\.before-claude-skin-\d{8}T\d{6}\.json$/);

    lines = [];
    expect(await sync(paths, { dryRun: false, log })).toBe(0);
    expect(lines).toEqual([
      `sync: ${paths.tweakccConfig}: unchanged`,
      `sync: ${paths.tokensSh}: unchanged`,
    ]);
    expect(backups()).toHaveLength(1);
  });

  it("writes nothing under --dry-run, not even the backup", async () => {
    const before = config("rgb(1,1,1)");
    expect(await sync(paths, { dryRun: true, log })).toBe(0);
    expect(lines).toContain(`sync: ${paths.tweakccConfig}: would write`);
    expect(lines).toContain(`sync: ${paths.tokensSh}: would write`);
    expect(fs.existsSync(paths.home)).toBe(false);
    expect(fs.readFileSync(paths.tweakccConfig, "utf8")).toBe(before);
    expect(backups()).toEqual([]);
  });

  it("makes no backup when config.json is already current", async () => {
    put(paths.tweakccConfig, config("rgb(125,207,255)"));
    await sync(paths, { dryRun: false, log });
    expect(backups()).toEqual([]);
    expect(lines).toContain(`sync: ${paths.tweakccConfig}: unchanged`);
  });

  it("skips targets that are not there", async () => {
    fs.rmSync(paths.tweakccConfig);
    expect(await sync(paths, { dryRun: false, log })).toBe(0);
    expect(lines).toContain(`sync: ${paths.tweakccConfig}: skipped (no config.json)`);
    expect(fs.existsSync(paths.tokensSh)).toBe(true);
  });

  it("returns 1 for a failing target while the others still write", async () => {
    put(paths.tweakccConfig, "{ not: formatted }");
    expect(await sync(paths, { dryRun: false, log })).toBe(1);
    expect(lines.some((l) => l.startsWith(`sync: ${paths.tweakccConfig}: failed: `))).toBe(true);
    expect(fs.existsSync(paths.tokensSh)).toBe(true);
  });
});
