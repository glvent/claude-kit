import { describe, expect, it } from "vitest";
import { quietReload, reloading } from "./quietReload.ts";

describe("quietReload", () => {
  it("is named as the config lists it", () => {
    expect(quietReload().name).toBe("quietReload");
  });

  it("hides the resume hint only during a /reload", () => {
    const gate = (r: boolean) => quietReload({ reloading: () => r }).gate?.["exit.resumeHint"] as (s: boolean, c: unknown) => boolean;
    expect(gate(true)(true, undefined)).toBe(false);
    expect(gate(false)(true, undefined)).toBe(true);
    expect(gate(false)(false, undefined)).toBe(false);
  });
});

describe("reloading", () => {
  const seen: string[] = [];
  const exists = (p: string) => (seen.push(p), p.endsWith("/123-45"));

  it("looks for the wrapper's handoff file", () => {
    expect(reloading({ HOME: "/h", CLAUDE_RELOAD_TOKEN: "123-45" }, exists)).toBe(true);
    expect(seen.at(-1)).toBe("/h/.claude/state/reload/123-45");
    expect(reloading({ HOME: "/h", CLAUDE_RELOAD_TOKEN: "9" }, exists)).toBe(false);
  });

  it("is false without a token, or with one that is a path", () => {
    expect(reloading({ HOME: "/h" }, exists)).toBe(false);
    expect(reloading({ HOME: "/h", CLAUDE_RELOAD_TOKEN: "../123-45" }, exists)).toBe(false);
  });
});
