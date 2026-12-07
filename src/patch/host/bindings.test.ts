import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { REACT_HOOKS, features, patches } from "./bindings.ts";

// Text cut from around each anchor in Claude Code 2.1.332, with the names that build gave things.
type Captured = { module: string; excerpt: string; bound: Record<string, string> };
const captured = JSON.parse(fs.readFileSync(new URL("../fixtures/host/2.1.332.json", import.meta.url), "utf8")) as {
  bindings: Record<string, Captured>;
};
const patch = (name: string) => patches.find((p) => p.name === name) as (src: string) => string | null;
const boundBy = (patched: string): Record<string, string> =>
  Object.fromEntries(
    [...patched.matchAll(/Object\.defineProperty\(globalThis\.__claudeSkinHost\?\?=\{\},"(\w+)",\{get:\(\)=>([$\w]+),/g)].map((m) => [m[1], m[2]]),
  );

// The finders added after 2.1.335, cut from 2.1.337.
const captured337 = JSON.parse(fs.readFileSync(new URL("../fixtures/host/2.1.337.json", import.meta.url), "utf8")) as {
  bindings: Record<string, Captured>;
};
// Each patch's latest excerpt that the 2.1.332 set lacks.
const everyCapture: Record<string, Captured> = { ...captured337.bindings, ...captured.bindings };

describe("host binding finders on 2.1.332", () => {
  it("has a captured excerpt for every patch", () => {
    expect(Object.keys(everyCapture).sort()).toEqual(patches.map((p) => p.name).sort());
  });

  for (const [name, c] of Object.entries(captured.bindings)) {
    it(`${name} binds ${Object.keys(c.bound).join(", ")}`, () => {
      const patched = patch(name)(c.excerpt) as string;
      expect(boundBy(patched)).toEqual(c.bound);
      // Before the export list, which stays last, and nothing else in the module moves.
      expect(patched.endsWith("\nexport{x};\n")).toBe(true);
      expect(patched.replace(/\/\*claude-skin:[^*]+\*\/;.*\n(?=export\{x\};\n$)/, "")).toBe(c.excerpt);
    });

    it(`${name} leaves other modules and its own result alone`, () => {
      expect(patch(name)("var a=1;\nexport{a};\n")).toBeNull();
      const patched = patch(name)(c.excerpt) as string;
      expect(patch(name)(patched)).toBe(patched);
    });
  }

  it("binds the names this build is known to use", () => {
    const all = Object.assign({}, ...Object.values(captured.bindings).map((c) => c.bound)) as Record<string, string>;
    expect(all).toMatchObject({ useState: "y", useEffect: "H", Component: "c", jsx: "k", jsxs: "k", Fragment: "x", Text: "n", Box: "g" });
    expect(all).toMatchObject({ useTerminalSize: "Ge", sessionTitle: "I2", sessionId: "B", onTitleChange: "RGt", gitBranch: "Zm", useStore: "Le" });
  });

  it("each feature lists exactly the names its patches bind", () => {
    for (const f of features) {
      const names = f.patches.flatMap((p) => Object.keys((everyCapture[p] as Captured).bound));
      expect([...names].sort(), f.name).toEqual([...(f.host ?? [])].sort());
      expect(f.unique, f.name).toBe(true);
    }
  });

  it("offers every bound React name to components", async () => {
    const react = captured.bindings.hostReact as Captured;
    // src/host/react.ts reads the bindings as it loads, as it does inside the bundle.
    (globalThis as { __claudeSkinHost?: object }).__claudeSkinHost ??= {};
    const offered = await import("../../host/react.ts");
    expect(Object.keys(offered).sort()).toEqual(Object.keys(react.bound).sort());
    for (const hook of REACT_HOOKS) expect(react.bound[hook], hook).toBeDefined();
  });
});

// The finders whose anchors 2.1.335 reshaped, cut from that build.
const captured335 = JSON.parse(fs.readFileSync(new URL("../fixtures/host/2.1.335.json", import.meta.url), "utf8")) as {
  bindings: Record<string, Captured>;
};

describe("host binding finders on 2.1.335", () => {
  for (const [name, c] of Object.entries(captured335.bindings)) {
    it(`${name} binds ${Object.keys(c.bound).join(", ")}`, () => {
      const patched = patch(name)(c.excerpt) as string;
      expect(boundBy(patched)).toEqual(c.bound);
      expect(patched.replace(/\/\*claude-skin:[^*]+\*\/;.*\n(?=export\{x\};\n$)/, "")).toBe(c.excerpt);
    });
  }

  it("binds the names this build is known to use", () => {
    const all = Object.assign({}, ...Object.values(captured335.bindings).map((c) => c.bound)) as Record<string, string>;
    expect(all).toEqual({ Text: "n", useStore: "Fe", useAppState: "Z", usePreInput: "Ra" });
  });
});

describe("host binding finders when the host changes", () => {
  const react = (captured.bindings.hostReact as Captured).excerpt;

  it("fails rather than bind part of React", () => {
    const noMemo = react.replace(/compare:e===void 0\?null:e/, "compare:e");
    expect(() => patch("hostReact")(noMemo)).toThrow("react memo not found");
    const noLayout = react.replace(".H.useLayoutEffect(", ".H.useLayoutEffect2(");
    expect(() => patch("hostReact")(noLayout)).toThrow("react useLayoutEffect not found");
  });

  it("does not take a second definition of the same shape", () => {
    const twice = (captured.bindings.hostTitleChange as Captured).excerpt.replace(
      "\nexport{x};",
      "function zz(e){return q().sessionTitleChanged.subscribe(e)}\nexport{x};",
    );
    expect(() => patch("hostTitleChange")(twice)).toThrow("onTitleChange: 2 matches in one module");
  });

  it("does not bind a property or a longer name that ends like the anchor", () => {
    const git = (captured.bindings.hostGitBranch as Captured).excerpt;
    expect(patch("hostGitBranch")(git.replace("Zm=async(e,n)=>", "a.Zm=async(e,n)=>"))).toBeNull();
    const patched = patch("hostGitBranch")(git.replace("Zm=async(e,n)=>", "$Zm=async(e,n)=>")) as string;
    expect(boundBy(patched)).toEqual({ gitBranch: "$Zm" });
  });

  it("finds useStore in the object-literal form earlier builds had", () => {
    const old = "function Le(n,i){let t=Se(Eee),u=I(null);if(u.current===null)u.current={select:i,last:null,source:null};return u}\nexport{Le};\n";
    expect(boundBy(patch("hostStore")(old) as string)).toEqual({ useStore: "Le" });
  });

  it("skips a module where the literal is there and the shape is not", () => {
    expect(patch("hostTitleChange")("function a(e){return b().sessionTitleChanged.subscribe(e,1)}\nexport{a};\n")).toBeNull();
  });
});

describe("host binding finders on 2.1.337", () => {
  for (const [name, c] of Object.entries(captured337.bindings)) {
    it(`${name} binds ${Object.keys(c.bound).join(", ")}`, () => {
      const patched = patch(name)(c.excerpt) as string;
      expect(boundBy(patched)).toEqual(c.bound);
      expect(patched.replace(/\/\*claude-skin:[^*]+\*\/;.*\n(?=export\{x\};\n$)/, "")).toBe(c.excerpt);
    });

    it(`${name} leaves other modules and its own result alone`, () => {
      expect(patch(name)("var a=1;\nexport{a};\n")).toBeNull();
      const patched = patch(name)(c.excerpt) as string;
      expect(patch(name)(patched)).toBe(patched);
    });
  }
});
