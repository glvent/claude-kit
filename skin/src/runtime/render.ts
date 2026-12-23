// Turns runtime.js into the text `claude-skin apply` injects into the binary.
import fs from "node:fs";
import { transformSync } from "esbuild";
import { ABI } from "./abi.ts";

const MARK = "/*claude-skin:runtime*/";

/** `slots` and `host` are what this apply put in the binary; the bundle checks its features against them. */
export function renderRuntime(opts: { slots: string[]; host: string[] }): string {
  const source = fs.readFileSync(new URL("./runtime.js", import.meta.url), "utf8");
  let { code } = transformSync(source, { loader: "js", format: "esm", target: "esnext", minify: true, charset: "ascii" });
  // Filled in as text after minifying: esbuild's `define` hoists an array into
  // a top-level `var`, and that can redeclare a name of the host module.
  const values = {
    __CLAUDE_SKIN_ABI__: String(ABI),
    __CLAUDE_SKIN_SLOTS__: JSON.stringify([...new Set(opts.slots)].sort()),
    __CLAUDE_SKIN_HOST__: JSON.stringify([...new Set(opts.host)].sort()),
  };
  for (const [name, value] of Object.entries(values)) {
    if (code.split(name).length !== 2) throw new Error(`runtime.js must name ${name} exactly once`);
    code = code.replace(name, () => value);
  }
  code = code.trim();
  if (!code.startsWith("globalThis.__claudeSkin??=(") || !code.endsWith(");"))
    throw new Error("the minified runtime is not one expression statement");
  return `${MARK}${code}\n`;
}

/** Whether a module already carries the runtime. */
export const hasRuntime = (src: string): boolean => src.includes(MARK);
