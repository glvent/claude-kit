// What a binary and a bundle say about each other, read without running
// Claude Code: the runtime copy `apply` injected, and which bundle features
// the runtime would leave out of that binary.
import fs from "node:fs";
import { createRequire } from "node:module";
import type { Bundle } from "../runtime/api.ts";

/** What the runtime in a binary was built with. */
export type Embedded = { abi: number; slots: string[]; host: string[] };

const MARK = "/*claude-skin:runtime*/";
// The runtime ends with its three arguments: `})(1,["header",...],["Box",...]);`.
const ARGS = /\}\)\((\d+),(\[(?:"[^"\\]*",?)*\]),(\[(?:"[^"\\]*",?)*\])\);/;
// The minified runtime is a few kilobytes; its arguments follow within this many characters.
const SPAN = 64 * 1024;

/**
 * The runtime `apply` put in `file`, or null when there is none. Every copy
 * carries the same arguments, so the first one is read. Modules are stored as
 * Latin-1 or UTF-16, and the runtime is ASCII, so either encoding finds it.
 */
export function readRuntime(file: string): Embedded | null {
  const bin = fs.readFileSync(file);
  for (const enc of ["latin1", "utf16le"] as const) {
    const at = bin.indexOf(Buffer.from(MARK, enc));
    if (at === -1) continue;
    const width = enc === "latin1" ? 1 : 2;
    const m = ARGS.exec(bin.subarray(at, at + SPAN * width).toString(enc));
    if (!m) continue;
    return { abi: Number(m[1]), slots: JSON.parse(m[2] as string), host: JSON.parse(m[3] as string) };
  }
  return null;
}

export type Fit = {
  /** The bundle's ABI. */
  abi: number;
  /** The runtime's log line for each feature it would leave out, as `feature <name> left out; ...`. */
  leftOut: string[];
  /** Features it would register. */
  registered: string[];
};

/**
 * Loads `bundle` as the runtime does and registers it against `slots` and
 * `host`, recording what it logs. The bundle reads host components when it
 * loads, so this runs under an empty `__claudeSkinHost` when there is none.
 */
export function bundleFit(bundle: string, embedded: Pick<Embedded, "slots" | "host">): Fit {
  const g = globalThis as { __claudeSkinHost?: object };
  g.__claudeSkinHost ??= {};
  const require = createRequire(bundle);
  delete require.cache[require.resolve(bundle)];
  const loaded = require(bundle) as Bundle;
  delete require.cache[require.resolve(bundle)];
  const leftOut: string[] = [];
  const registered = new Set<string>();
  loaded.register({
    abi: loaded.abi,
    slots: embedded.slots,
    host: embedded.host,
    log: (line) => {
      if (line.startsWith("feature ")) leftOut.push(line);
    },
    add: (feature) => {
      registered.add(feature);
    },
  });
  return { abi: loaded.abi, leftOut, registered: [...registered] };
}
