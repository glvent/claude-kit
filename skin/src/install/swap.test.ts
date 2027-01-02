import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { requireFreeSpace, smoke, swapIn, versionOf } from "./swap.ts";
import { tempPaths } from "./testing.ts";

function script(dir: string, body: string): string {
  const f = path.join(dir, `s${Math.random().toString(36).slice(2)}.sh`);
  fs.writeFileSync(f, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return f;
}


describe("swap", () => {
  it("requireFreeSpace throws naming megabytes when short", () => {
    const p = tempPaths();
    expect(() => requireFreeSpace(p.home, 1)).not.toThrow();
    expect(() => requireFreeSpace(p.home, 2 ** 60)).toThrow(/need .* MB, have .* MB/);
  });

  it("versionOf reads the version and disables the autoupdater", async () => {
    const p = tempPaths();
    const ok = script(p.home, 'echo "2.1.3 (Claude Code) $DISABLE_AUTOUPDATER"');
    expect(await versionOf(ok)).toBe("2.1.3");
  });

  it("smoke fails on size, version and output", async () => {
    const p = tempPaths();
    const ok = script(p.home, 'echo "2.1.3 (Claude Code)"');
    expect(await smoke(ok, { minSize: 1, expectVersion: "2.1.3" })).toBe("2.1.3");
    await expect(smoke(ok, { minSize: 1e9 })).rejects.toThrow(/size check failed/);
    await expect(smoke(ok, { minSize: 1, expectVersion: "9.9.9" })).rejects.toThrow(/expected 9\.9\.9/);
    const bad = script(p.home, 'echo "hello"');
    await expect(smoke(bad, { minSize: 1 })).rejects.toThrow(/version check failed.*hello/);
    const crash = script(p.home, "exit 3");
    await expect(smoke(crash, { minSize: 1 })).rejects.toThrow(/version check failed/);
  });

  it("swapIn renames over the binary", () => {
    const p = tempPaths();
    fs.writeFileSync(p.binary, "old");
    fs.writeFileSync(p.nextBin, "new");
    swapIn(p, p.nextBin);
    expect(fs.readFileSync(p.binary, "utf8")).toBe("new");
    expect(fs.existsSync(p.nextBin)).toBe(false);
  });
});
