import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { prepare } from "./env.ts";

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});
const prep = (...a: Parameters<typeof prepare>) => {
  const p = prepare(...a);
  roots.push(p.root);
  return p;
};
const json = (f: string) => JSON.parse(fs.readFileSync(f, "utf8"));

describe("prepare", () => {
  it("writes the isolated tree and config", () => {
    const p = prep({}, "9.9.9");
    for (const d of ["cfg", "cwd", "xdg/data", "xdg/state", "xdg/cache"])
      expect(fs.statSync(path.join(p.root, d)).isDirectory()).toBe(true);
    expect(path.basename(p.root)).toMatch(/^claude-skin-snap-/);
    expect(p.cwd).toBe(path.join(p.root, "cwd"));
    expect(json(path.join(p.root, "cfg/settings.json"))).toEqual({
      tui: "fullscreen", theme: "dark", spinnerTipsEnabled: false,
    });
    const c = json(path.join(p.root, "cfg/.claude.json"));
    expect(c.lastReleaseNotesSeen).toBe("9.9.9");
    expect(c.firstStartVersion).toBe("9.9.9");
    expect(c.customApiKeyResponses.approved).toEqual([p.env.ANTHROPIC_API_KEY!.slice(-20)]);
    expect(c.projects[fs.realpathSync(p.cwd)]).toEqual({ hasTrustDialogAccepted: true });
    expect(c.migrationVersion).toBe(15);
  });

  it("merges settings over the defaults", () => {
    const p = prep({ settings: { theme: "light", extra: 1 } }, "1.0.0");
    expect(json(path.join(p.root, "cfg/settings.json"))).toEqual({
      tui: "fullscreen", theme: "light", spinnerTipsEnabled: false, extra: 1,
    });
  });

  it("copies the seed over cfg and honours cwd", () => {
    const seed = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-seed-"));
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-cwd-"));
    roots.push(seed, cwd);
    fs.mkdirSync(path.join(seed, "sub"));
    fs.writeFileSync(path.join(seed, "sub/a.txt"), "hi");
    const p = prep({ seed, cwd }, "1.0.0");
    expect(fs.readFileSync(path.join(p.root, "cfg/sub/a.txt"), "utf8")).toBe("hi");
    expect(p.cwd).toBe(cwd);
  });

  it("builds the environment from scratch", () => {
    process.env.CLAUDE_CODE_SOMETHING = "leak";
    process.env.ANTHROPIC_BASE_URL = "leak";
    try {
      const p = prep({}, "1.0.0");
      const allowed = [
        "PATH", "HOME", "USER", "LOGNAME", "SHELL", "TMPDIR", "LANG", "TERM", "COLORTERM", "CLAUDE_CONFIG_DIR",
        "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME", "ANTHROPIC_API_KEY", "DISABLE_INSTALLATION_CHECKS",
        "DISABLE_AUTOUPDATER", "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC",
      ];
      expect(Object.keys(p.env).filter((k) => !allowed.includes(k))).toEqual([]);
      for (const k of ["LANG", "TERM", "CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY", "DISABLE_AUTOUPDATER"])
        expect(p.env[k]).toBeTruthy();
      expect(p.env.CLAUDE_CODE_SOMETHING).toBeUndefined();
      expect(p.env.ANTHROPIC_BASE_URL).toBeUndefined();
      expect(p.env.CLAUDE_CONFIG_DIR).toBe(path.join(p.root, "cfg"));
      expect(p.env.TERM).toBe("xterm-256color");
      expect(p.env.COLORTERM).toBe("truecolor");
    } finally {
      delete process.env.CLAUDE_CODE_SOMETHING;
      delete process.env.ANTHROPIC_BASE_URL;
    }
  });
});
