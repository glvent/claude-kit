import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { render } from "ink-testing-library";
import { Text } from "ink";
import React from "react";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ABI } from "./abi.ts";
import { renderRuntime } from "./render.ts";

type G = Record<string, any>;
const g = globalThis as unknown as G;
type Runtime = {
  fill(name: string, props: object, stock: () => unknown): any;
  props(name: string, stock: unknown, ctx?: unknown): any;
  value(name: string, stock: unknown, ctx?: unknown): any;
  show(name: string, ctx?: unknown): boolean;
};

const SLOTS = ["header", "v", "p", "g"];
const HOST = ["Component", "jsx", "Undef", "Throws"];
const OK = `exports.abi = ${ABI}; exports.register = (api) => { globalThis.__seenApi = api; api.add("f", "value", "header.rows", (stock) => stock + 1); };`;

let dir: string;
let counter = 0;
const saved = { home: process.env.CLAUDE_SKIN_HOME, kill: process.env.CLAUDE_SKIN };

const logLines = () => {
  const file = path.join(dir, "runtime.log");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
};
const bundle = (src: string) => fs.writeFileSync(path.join(dir, "bundle.cjs"), src);

/** Evaluates the real rendered runtime in a fresh module and returns it. */
async function boot(): Promise<Runtime> {
  delete g.__claudeSkin;
  const file = path.join(dir, `rt${counter}.mjs`);
  fs.writeFileSync(file, renderRuntime({ slots: SLOTS, host: HOST }));
  await import(`${pathToFileURL(file).href}?n=${counter++}`);
  return g.__claudeSkin;
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-rt-"));
  process.env.CLAUDE_SKIN_HOME = dir;
  delete process.env.CLAUDE_SKIN;
  delete g.__claudeSkin;
  delete g.__seenApi;
  delete g.__loaded;
  delete g.__testFill;
  g.__claudeSkinHost = {};
});

afterEach(() => {
  for (const [k, v] of [["CLAUDE_SKIN_HOME", saved.home], ["CLAUDE_SKIN", saved.kill]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  delete g.__claudeSkin;
  delete g.__claudeSkinHost;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("no bundle", () => {
  it("draws stock everywhere and logs once", async () => {
    const rt = await boot();
    expect(rt.value("v", 5)).toBe(5);
    expect(rt.props("p", { a: 1 })).toEqual({ a: 1 });
    expect(rt.show("g")).toBe(true);
    expect(rt.fill("header", {}, () => "stock")).toBe("stock");
    rt.value("v", 5);
    rt.show("g");
    const lines = logLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("no bundle at");
  });
});

describe("kill switch", () => {
  it("CLAUDE_SKIN=0 never loads the bundle and writes no log", async () => {
    bundle(`globalThis.__loaded = true; ${OK}`);
    process.env.CLAUDE_SKIN = "0";
    const rt = await boot();
    expect(rt.value("header.rows", 1)).toBe(1);
    expect(rt.show("g")).toBe(true);
    expect(rt.fill("header", {}, () => "stock")).toBe("stock");
    expect(g.__loaded).toBeUndefined();
    expect(fs.existsSync(path.join(dir, "runtime.log"))).toBe(false);
  });
});

describe("failures at load", () => {
  it("ABI mismatch gives stock and a log line", async () => {
    bundle(`exports.abi = 999; exports.register = (api) => api.add("f","value","header.rows",(s)=>s+1);`);
    const rt = await boot();
    expect(rt.value("header.rows", 1)).toBe(1);
    expect(logLines().join("\n")).toContain("bundle has ABI 999");
  });

  it("a bundle that throws when loaded gives stock", async () => {
    bundle(`throw new Error("boom at load");`);
    const rt = await boot();
    expect(rt.value("header.rows", 1)).toBe(1);
    expect(rt.show("g")).toBe(true);
    expect(logLines().join("\n")).toContain("bundle failed to load");
  });

  it("a register that throws drops slots registered before the throw", async () => {
    bundle(`exports.abi = ${ABI}; exports.register = (api) => { api.add("f","value","header.rows",(s)=>s+1); api.add("f","gate","g",()=>false); throw new Error("late"); };`);
    const rt = await boot();
    expect(rt.value("header.rows", 1)).toBe(1);
    expect(rt.show("g")).toBe(true);
    expect(rt.fill("header", {}, () => "stock")).toBe("stock");
    expect(logLines().join("\n")).toContain("bundle failed to load");
  });
});

describe("register", () => {
  it("receives abi, slots, host, log and add", async () => {
    bundle(OK);
    const rt = await boot();
    rt.value("header.rows", 1);
    const api = g.__seenApi;
    expect(Object.keys(api).sort()).toEqual(["abi", "add", "host", "log", "slots"]);
    expect(api.abi).toBe(ABI);
    expect(api.slots).toEqual([...SLOTS].sort());
    expect(typeof api.log).toBe("function");
    expect(typeof api.add).toBe("function");
  });

  it("lists only host names whose getter yields a value", async () => {
    Object.defineProperty(g.__claudeSkinHost, "Component", { get: () => class {}, enumerable: true, configurable: true });
    g.__claudeSkinHost.jsx = () => null;
    g.__claudeSkinHost.Undef = undefined;
    Object.defineProperty(g.__claudeSkinHost, "Throws", { get: () => { throw new Error("not yet"); }, configurable: true });
    bundle(OK);
    const rt = await boot();
    rt.value("header.rows", 1);
    expect(g.__seenApi.host).toEqual(["Component", "jsx"]);
  });

  it("log appends a line to runtime.log", async () => {
    bundle(`exports.abi = ${ABI}; exports.register = (api) => api.log("hello from bundle");`);
    const rt = await boot();
    rt.value("x", 0);
    expect(logLines().join("\n")).toContain("hello from bundle");
  });
});

describe("value and props", () => {
  it("call the registered function with (stock, ctx) and return its result", async () => {
    bundle(`exports.abi = ${ABI}; exports.register = (api) => {
      api.add("f","value","v",(s, c) => [s, c]);
      api.add("f","props","p",(s, c) => ({ ...s, c }));
    };`);
    const rt = await boot();
    expect(rt.value("v", 1, "ctx")).toEqual([1, "ctx"]);
    expect(rt.props("p", { a: 1 }, "ctx")).toEqual({ a: 1, c: "ctx" });
  });

  it("a throw returns stock, logs once, and turns the whole feature off", async () => {
    bundle(`exports.abi = ${ABI}; exports.register = (api) => {
      api.add("f","value","v",() => { throw new Error("bad"); });
      api.add("f","props","p",(s) => ({ changed: true }));
      api.add("f","gate","g",() => false);
      api.add("other","value","header.rows",(s) => s + 1);
    };`);
    const rt = await boot();
    expect(rt.value("v", 3)).toBe(3);
    expect(rt.value("v", 3)).toBe(3);
    const off = logLines().filter((l) => l.includes("is off until restart"));
    expect(off).toHaveLength(1);
    expect(off[0]).toContain("feature f is off until restart: slot v:");
    expect(rt.props("p", { a: 1 })).toEqual({ a: 1 });
    expect(rt.show("g")).toBe(true);
    expect(rt.value("header.rows", 1)).toBe(2);
    expect(logLines().filter((l) => l.includes("is off until restart"))).toHaveLength(1);
  });
});

describe("show", () => {
  it("is false only when the gate returns exactly false", async () => {
    bundle(`exports.abi = ${ABI}; exports.register = (api) => {
      api.add("a","gate","g",(s, c) => c);
    };`);
    const rt = await boot();
    expect(rt.show("g", false)).toBe(false);
    for (const v of [true, 0, null, undefined, "", "no"]) expect(rt.show("g", v)).toBe(true);
    expect(rt.show("unknown")).toBe(true);
  });
});

describe("fill", () => {
  beforeEach(() => {
    g.__claudeSkinHost = { Component: React.Component, jsx };
  });

  const registerFill = () => bundle(`exports.abi = ${ABI}; exports.register = (api) => { api.add("f","fill","header",(p) => globalThis.__testFill(p)); };`);
  const settle = () => new Promise<void>((r) => setImmediate(r));

  it("renders the component with the props plus a stock function", async () => {
    registerFill();
    let seen: any;
    g.__testFill = (p: any) => {
      seen = p;
      return jsx(Text, { children: `turn ${p.turn}` });
    };
    const rt = await boot();
    const app = render(rt.fill("header", { turn: 1 }, () => jsx(Text, { children: "STOCK" })));
    await settle();
    expect(app.lastFrame()).toBe("turn 1");
    expect(seen.turn).toBe(1);
    expect(typeof seen.stock).toBe("function");
    app.unmount();
  });

  it("shows the stock element when the component throws, then returns stock() directly", async () => {
    registerFill();
    g.__testFill = () => {
      throw new Error("render boom");
    };
    const rt = await boot();
    const stockEl = jsx(Text, { children: "STOCK" });
    const app = render(rt.fill("header", { turn: 1 }, () => stockEl));
    await settle();
    expect(app.lastFrame()).toBe("STOCK");
    expect(logLines().filter((l) => l.includes("feature f is off until restart: slot header:"))).toHaveLength(1);
    app.unmount();
    expect(rt.fill("header", { turn: 2 }, () => stockEl)).toBe(stockEl);
  });
});

describe("render", () => {
  type Render = (input: any, draw: unknown, submittedBy: unknown, run: (i: any, d: unknown, s: unknown) => unknown) => any;
  const settle = () => new Promise<void>((r) => setImmediate(r));
  const input = { surface: "terminal", component: "Row", requestId: "r1", props: { text: "hi" } };
  // The engine's hook: it calls React hooks, so it must run inside a component.
  const run = (i: any) => {
    const [n] = React.useState(1);
    return jsx(Text, { children: `stock ${i.props.text} ${n}` });
  };

  beforeEach(() => {
    g.__claudeSkinHost = { Component: React.Component, jsx };
  });

  it("runs the engine's hook inline when no fill names the component", async () => {
    bundle(`exports.abi = ${ABI}; exports.register = (api) => { api.add("f","fill","render.Other",() => null); };`);
    const rt = (await boot()) as unknown as { render: Render };
    const seen: unknown[] = [];
    const out = rt.render(input, "draw", "by", (...args) => (seen.push(args), "inline"));
    expect(out).toBe("inline");
    expect(seen).toEqual([[input, "draw", "by"]]);
  });

  it("draws the fill with the input, its props and a stock that takes a new input", async () => {
    bundle(`exports.abi = ${ABI}; exports.register = (api) => { api.add("f","fill","render.Row",(p) => globalThis.__testFill(p)); };`);
    let seen: any;
    g.__testFill = (p: any) => {
      seen = p;
      return p.stock({ ...p.input, props: { text: p.props.text.toUpperCase() } });
    };
    const rt = (await boot()) as unknown as { render: Render };
    const app = render(rt.render(input, "draw", "by", run));
    await settle();
    expect(app.lastFrame()).toBe("stock HI 1");
    expect(seen.input).toBe(input);
    expect(seen.props).toBe(input.props);
    app.unmount();
  });

  it("draws stock when the fill throws, and keeps the boundary so hook order holds", async () => {
    bundle(`exports.abi = ${ABI}; exports.register = (api) => { api.add("f","fill","render.Row",() => { throw new Error("row boom"); }); };`);
    const rt = (await boot()) as unknown as { render: Render };
    const app = render(rt.render(input, "draw", "by", run));
    await settle();
    expect(app.lastFrame()).toBe("stock hi 1");
    expect(logLines().filter((l) => l.includes("feature f is off until restart: slot render.Row:"))).toHaveLength(1);
    app.unmount();
    // Still an element, not the hook run inline.
    expect(React.isValidElement(rt.render(input, "draw", "by", run))).toBe(true);
  });
});

describe("the runtime source", () => {
  it("never reads import.meta, which can segfault Bun's compiled binary after its module has run", () => {
    const src = fs.readFileSync(new URL("./runtime.js", import.meta.url), "utf8");
    const code = src.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
    expect(code).not.toContain("import.meta");
  });
});
