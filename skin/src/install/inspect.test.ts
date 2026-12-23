import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderRuntime } from "../runtime/render.ts";
import { ABI } from "../runtime/abi.ts";
import { bundleFit, readRuntime } from "./inspect.ts";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "claude-skin-inspect-"));

describe("readRuntime", () => {
  const runtime = renderRuntime({ slots: ["header", "prompt.bar"], host: ["Box", "Text"] });
  const wrap = (s: string) => `junk\0\0 var a=1;${s} more junk`;

  it("reads the arguments of a Latin-1 or UTF-16 copy", () => {
    const dir = tmp();
    for (const enc of ["latin1", "utf16le"] as const) {
      const file = path.join(dir, enc);
      fs.writeFileSync(file, Buffer.from(wrap(runtime), enc));
      expect(readRuntime(file)).toEqual({ abi: ABI, slots: ["header", "prompt.bar"], host: ["Box", "Text"] });
    }
  });

  it("is null for a binary with no runtime", () => {
    const file = path.join(tmp(), "bin");
    fs.writeFileSync(file, wrap("console.log(1);"));
    expect(readRuntime(file)).toBeNull();
  });
});

describe("bundleFit", () => {
  it("registers the bundle as the runtime would and collects what it leaves out", () => {
    const file = path.join(tmp(), "bundle.cjs");
    fs.writeFileSync(
      file,
      `exports.abi=7;exports.register=(api)=>{` +
        `if(api.slots.includes("a"))api.add("one","value","a",()=>1);else api.log("feature one left out; missing slots: a");` +
        `api.log("something else");};`,
    );
    expect(bundleFit(file, { slots: ["a"], host: [] })).toEqual({ abi: 7, leftOut: [], registered: ["one"] });
    expect(bundleFit(file, { slots: [], host: [] })).toEqual({
      abi: 7,
      leftOut: ["feature one left out; missing slots: a"],
      registered: [],
    });
  });
});
