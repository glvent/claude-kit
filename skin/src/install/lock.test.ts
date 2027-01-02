import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { acquireLock, LockedError } from "./lock.ts";
import { tempPaths } from "./testing.ts";

describe("lock", () => {
  it("holds, refuses a second taker, and releases idempotently", () => {
    const p = tempPaths();
    const release = acquireLock(p);
    expect(fs.readFileSync(p.lock, "utf8")).toBe(String(process.pid));
    expect(() => acquireLock(p)).toThrow(LockedError);
    expect(() => acquireLock(p)).toThrow(String(process.pid));
    release();
    expect(fs.existsSync(p.lock)).toBe(false);
    release();
    acquireLock(p)();
  });

  it("replaces a lock whose pid is dead", () => {
    const p = tempPaths();
    fs.writeFileSync(p.lock, "2147483646");
    const release = acquireLock(p);
    expect(fs.readFileSync(p.lock, "utf8")).toBe(String(process.pid));
    release();
  });

  it("replaces a lock older than ten minutes even if the pid lives", () => {
    const p = tempPaths();
    fs.writeFileSync(p.lock, String(process.ppid));
    const old = new Date(Date.now() - 11 * 60 * 1000);
    fs.utimesSync(p.lock, old, old);
    const release = acquireLock(p);
    expect(fs.readFileSync(p.lock, "utf8")).toBe(String(process.pid));
    release();
  });
});
