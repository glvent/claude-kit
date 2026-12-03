import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { activeTheme } from "./theme.ts";

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), "claude-skin-theme-"));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const put = (rel: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
};

describe("activeTheme", () => {
  it("has an empty name when settings.json is missing", () => {
    expect(activeTheme(dir)).toEqual({ name: "", colors: {} });
  });
  it("reads the overrides of a custom theme", () => {
    put("settings.json", '{"theme":"custom:clay","other":1}');
    put("themes/clay.json", '{"name":"Clay","overrides":{"claude":"#6a9bcc","n":3}}');
    expect(activeTheme(dir)).toEqual({ name: "custom:clay", colors: { claude: "#6a9bcc" } });
  });
  it("gives no colors for a built-in theme", () => {
    put("settings.json", '{"theme":"dark"}');
    expect(activeTheme(dir)).toEqual({ name: "dark", colors: {} });
  });
  it("gives no colors for a missing or malformed theme file", () => {
    put("settings.json", '{"theme":"custom:clay"}');
    expect(activeTheme(dir).colors).toEqual({});
    put("themes/clay.json", "{nope");
    expect(activeTheme(dir).colors).toEqual({});
  });
  it("gives no name for a malformed settings.json", () => {
    put("settings.json", "{nope");
    expect(activeTheme(dir)).toEqual({ name: "", colors: {} });
  });
  it("does not follow a theme name out of the themes dir", () => {
    put("settings.json", '{"theme":"custom:../settings"}');
    expect(activeTheme(dir).colors).toEqual({});
  });
});
