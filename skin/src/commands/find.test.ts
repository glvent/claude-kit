import { describe, expect, it } from "vitest";
import type { Paths } from "../paths.ts";
import { enclosing, find } from "./find.ts";

const around = (src: string, text: string) => {
  const hit = enclosing(src, src.indexOf(text));
  return hit && src.slice(hit.start, hit.end);
};

describe("enclosing", () => {
  const inner = 'async function b(){await x;return"é }"+/}/.test(`}${a}\n`)+"needle"}';
  const src = `var z=1;function a(){return 1}function c(){${inner}return b()}var q=function d(){return"two"},r=3;function e(){}`;

  it("returns the innermost function, past braces in strings, regexes and templates", () => {
    expect(around(src, "needle")).toBe(inner);
  });

  it("skips functions that end before the text", () => {
    expect(around(src, "return b()")).toBe(`function c(){${inner}return b()}`);
    expect(around(src, "r=3")).toBeNull();
  });

  it("stops at a comma, and finds a function by its own name", () => {
    expect(around(src, '"two"')).toBe('function d(){return"two"}');
    expect(around(src, "function a(")).toBe("function a(){return 1}");
  });
});

describe("find", () => {
  const set = {
    names: ["/$bunfs/root/chunk-aa.js", "/$bunfs/root/chunk-bb.js"],
    sources: ['function a(){return"text"}', 'function b(){return"text"}'],
  };
  const run = async (flags: Parameters<typeof find>[1]) => {
    const out: string[] = [];
    const code = await find({} as Paths, flags, (l) => out.push(l), async () => ({ set, version: "1.2.3" }));
    return { code, out: out.join("\n") };
  };

  it("prints every function with the text, or only those in one chunk", async () => {
    const all = await run({ texts: ["text"] });
    expect(all.code).toBe(0);
    expect(all.out).toContain(set.sources[0]);
    expect(all.out).toContain(set.sources[1]);
    expect((await run({ texts: ["text"], in: "bb" })).out).not.toContain(set.sources[0]);
  });

  it("returns 1 when a text is nowhere", async () => {
    const r = await run({ texts: ["text", "absent"] });
    expect(r.code).toBe(1);
    expect(r.out).toContain("absent: 0 hits");
  });
});
