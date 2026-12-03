import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createGate } from "./gate.ts";

const dirs: string[] = [];
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-gate-test-"));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe("syntax gate", () => {
  it("passes a valid module with bare imports", async () => {
    const gate = createGate({ tmpDir: tmp() });
    const out = await gate(new Map([["a", 'import{x}from"/$bunfs/root/chunk-x.js";export const y=x+1;']]));
    expect(out.size).toBe(0);
  });

  it("reports a SyntaxError line for a broken module", async () => {
    const gate = createGate({ tmpDir: tmp() });
    const out = await gate(new Map([["ok", "export const a=1;"], ["bad", "export const a = {;"]]));
    expect([...out.keys()]).toEqual(["bad"]);
    expect(out.get("bad")).toMatch(/^SyntaxError/);
  });

  it("catches an error after 1 MB of padding on one line", async () => {
    const gate = createGate({ tmpDir: tmp() });
    const src = `export const p="${"x".repeat(1_000_000)}";function f(){return (}`;
    const out = await gate(new Map([["big", src]]));
    expect(out.get("big")).toMatch(/^SyntaxError/);
    expect(out.get("big")!.length).toBeLessThan(1000);
  });

  it("leaves no temp files behind", async () => {
    const dir = tmp();
    const gate = createGate({ tmpDir: dir, concurrency: 2 });
    await gate(new Map([["a", "export const a=1;"], ["b", "let ="], ["c", "export const c=3;"]]));
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});
