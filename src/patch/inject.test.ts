import { describe, expect, it } from "vitest";
import { beforeExport, bindings, hostPatch, one } from "./inject.ts";

describe("beforeExport", () => {
  it("inserts before a trailing export", () => {
    expect(beforeExport("var a=1;\nexport{a,b};\n", "X;")).toBe("var a=1;\nX;export{a,b};\n");
  });

  it("works when the export is mid-line after other code", () => {
    expect(beforeExport("var a=1;export{a};", "X;")).toBe("var a=1;X;export{a};");
  });

  it("appends after a newline when there is no export", () => {
    expect(beforeExport("var a=1;", "X;")).toBe("var a=1;\nX;");
  });

  it("appends when the last export is followed by more code", () => {
    const src = "export{a};\nvar b=2;";
    expect(beforeExport(src, "X;")).toBe(`${src}\nX;`);
  });
});

describe("one", () => {
  it("returns the single match", () => {
    expect(one("a1 b", /a\d/, "x")?.[0]).toBe("a1");
  });

  it("returns null when nothing matches", () => {
    expect(one("abc", /z/, "x")).toBeNull();
  });

  it("throws on more than one match, naming the count", () => {
    expect(() => one("a1 a2", /a\d/, "anchor")).toThrow("anchor: 2 matches in one module");
  });

  it("counts matches of a regex without the g flag", () => {
    expect(() => one("a1 a2 a3", /a\d/, "anchor")).toThrow("anchor: 3 matches in one module");
    expect(one("a1 a2", /a(1)/, "x")?.[1]).toBe("1");
  });
});

describe("bindings", () => {
  it("emits one defineProperty per pair", () => {
    const code = bindings({ A: "a", B: "b$" });
    expect(code).toBe(
      'Object.defineProperty(globalThis.__claudeSkinHost??={},"A",{get:()=>a,configurable:!0,enumerable:!0});' +
        'Object.defineProperty(globalThis.__claudeSkinHost??={},"B",{get:()=>b$,configurable:!0,enumerable:!0});',
    );
  });

  it.each(["a.b", "a;b", "", "1 2"])("rejects local %j", (local) => {
    expect(() => bindings({ X: local })).toThrow("is not an identifier");
  });

  it("yields a live getter and declares nothing", () => {
    const g = globalThis as { __claudeSkinHost?: Record<string, unknown> };
    const host = () => g.__claudeSkinHost;
    delete g.__claudeSkinHost;
    try {
      const fn = new Function(`let local=1;${bindings({ T: "local" })};return (v)=>{local=v}`);
      const set = fn() as (v: number) => void;
      expect(host()?.T).toBe(1);
      set(7);
      expect(host()?.T).toBe(7);
      expect(Object.keys(host() ?? {})).toEqual(["T"]);
      // Declares nothing: no top-level declaration keywords.
      expect(bindings({ T: "local" })).not.toMatch(/\b(var|let|const|function|class)\b/);
    } finally {
      delete g.__claudeSkinHost;
    }
  });
});

describe("hostPatch", () => {
  const src = "var a=1;\nexport{a};\n";

  it("returns null when find returns null", () => {
    expect(hostPatch("p", "f", () => null)(src)).toBeNull();
  });

  it("inserts the marker and bindings before the export", () => {
    const out = hostPatch("p", "f", () => ({ A: "a" }))(src);
    expect(out).toBe(`var a=1;\n/*claude-skin:f:p*/;${bindings({ A: "a" })}\nexport{a};\n`);
  });

  it("returns the identical string on patched source", () => {
    const patch = hostPatch("p", "f", () => ({ A: "a" }));
    const once = patch(src) as string;
    expect(patch(once)).toBe(once);
  });

  it("is named after the given name", () => {
    expect(hostPatch("myPatch", "f", () => null).name).toBe("myPatch");
  });
});
