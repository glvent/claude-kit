import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolvePaths } from "../paths.ts";
import { optionsFor, plugin } from "./build.ts";
import { compileRules, highlights, pairEdit, type Edit } from "./input.ts";
import { latestInstalled } from "./launch.ts";

const dirs: string[] = [];
function temp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tweakcc-hook-test-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { force: true, recursive: true });
});

function typing(text: string, cursor: number, inputText: string): Edit {
  return { text, cursor, start: cursor, end: cursor, inputText, key: { key: inputText } };
}

describe("Claude plugin edits", () => {
  it.each(["()", "[]", "{}", "''", '""', "``"])("inserts, advances and deletes %s", (pair) => {
    expect(pairEdit(typing("", 0, pair[0]!))).toEqual({ inputText: pair, end: 0, advance: -1 });
    expect(pairEdit(typing(pair, 1, pair[1]!))).toEqual({ inputText: pair[1], end: 2, advance: 0 });
    expect(pairEdit({ ...typing(pair, 1, ""), key: { key: "Backspace" }, start: 0 })).toEqual({
      inputText: "",
      end: 2,
      advance: 0,
    });
  });

  it("leaves pasted text, apostrophes, shortcuts and words unchanged", () => {
    for (const event of [
      typing("won", 3, "'"),
      typing("猫", 0, "["),
      typing("", 0, "([{"),
      { ...typing("", 0, "{"), key: undefined },
      { ...typing("", 0, "["), key: { key: "[", ctrl: true } },
    ])
      expect(pairEdit(event)).toBeUndefined();
  });

  it("matches each command without changing offsets or painting disabled rules", () => {
    const rules = compileRules([
      { regex: "/[a-z]+", styling: ["bold"] },
      { regex: "x", enabled: false },
    ]);
    expect(highlights("/a x /b", rules)).toEqual([
      { start: 0, end: 2, bold: true },
      { start: 5, end: 7, bold: true },
    ]);
  });
});

describe("Claude plugin installation", () => {
  it("chooses the highest executable release, including app bundle links", () => {
    const dir = temp();
    fs.writeFileSync(path.join(dir, "2.1.9"), "", { mode: 0o700 });
    fs.symlinkSync("2.1.9", path.join(dir, "2.1.100"));
    fs.symlinkSync("missing", path.join(dir, "2.1.200"));
    fs.writeFileSync(path.join(dir, "2.1.300"), "", { mode: 0o600 });
    fs.mkdirSync(path.join(dir, "2.1.400"));
    expect(latestInstalled(dir)).toBe(path.join(dir, "2.1.100"));
  });

  it("bundles only visual settings and leaves Claude's registration syntax intact", async () => {
    const dir = temp();
    const paths = resolvePaths({ TWEAKCC_CONFIG_DIR: dir });
    fs.writeFileSync(
      paths.tweakccConfig,
      JSON.stringify({
        skin: { disabledFeatures: ["tidySpinner", "header"] },
        settings: { misc: { autoClosePairs: true }, private: "not-for-hooks" },
      }),
    );
    const opts = optionsFor(paths);
    const root = await plugin(paths, path.join(dir, "plugin"), opts);
    const entry = path.join(root, "hooks/register.js");
    const code = fs.readFileSync(entry, "utf8");
    expect(code).toContain("function register(on)");
    expect(code).not.toMatch(/not-for-hooks|node:fs|process\.env/);
    const { register } = await import(/* @vite-ignore */ pathToFileURL(entry).href);
    const on = vi.fn();
    register(on);
    const components = on.mock.calls.filter(([event]) => event === "ui.render").map(([, matcher]) => matcher.component);
    expect(components).toContain("CodeBlock");
    expect(components).not.toContain("Spinner");
    expect(components).not.toContain("Welcome");
    const edit = on.mock.calls.find(([event]) => event === "prompt.edit")![1];
    const next = vi.fn(async (e: Edit) => ({ text: e.inputText, cursor: e.inputText.length }));
    expect(await edit({}, typing("", 0, "("), next)).toMatchObject({ text: "()", cursor: 1 });
    expect(await edit({}, typing("", 0, "("), async () => ({ text: "other mod", cursor: 2 }))).toMatchObject({
      text: "other mod",
      cursor: 2,
    });
    const tools = on.mock.calls.find(([, matcher]) => matcher.component === "ToolGroup")![2];
    const stock = vi.fn(() => "stock");
    for (const props of [
      { isCallsOnly: false },
      { isExpanded: true, isCallsOnly: true },
      { isCallsOnly: true, calls: [{ isErrored: true }] },
    ])
      expect(await tools({}, { props }, stock)).toBe("stock");
  });
});
