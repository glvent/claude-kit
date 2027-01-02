// `tweakcc skin find`: prints the stock functions that hold a text, so a patch
// can be written without slicing the minified binary by hand.
import { transformSync, type TransformFailure } from "esbuild";
import { moduleBase } from "../patch/imports.ts";
import type { Paths } from "../paths.ts";
import type { ModuleSet } from "../types.ts";
import { stockModules } from "./new.ts";

// Longest function to look for the end of.
const LONGEST = 100_000;
// Characters around a hit that is in no named function.
const LOOSE = 2000;
// Hits of one text printed in full; the rest are listed.
const SHOWN = 3;

/** Where the function starting at `start` ends, or -1. */
function functionEnd(src: string, start: number): number {
  // After `0?` only `:` may follow a function, so the parser stops at whatever comes next.
  const text = `0?${src.slice(start, start + LONGEST)}`;
  try {
    transformSync(text, { logLevel: "silent" });
  } catch (e) {
    const at = (e as TransformFailure).errors[0]?.location;
    if (!at) return -1;
    const lines = text.split("\n");
    const before = lines.slice(0, at.line - 1).reduce((n, l) => n + l.length + 1, 0);
    // esbuild counts columns in bytes.
    const column = Buffer.from(lines[at.line - 1] ?? "").subarray(0, at.column).toString().length;
    const end = text.slice(0, before + column).trimEnd().length;
    if (text[end - 1] === "}") return start + end - 2;
  }
  return -1;
}

/** The innermost named function around `at`. */
export function enclosing(src: string, at: number): { start: number; end: number } | null {
  const near = src.slice(Math.max(0, at - LONGEST), at + "async function ".length);
  const offset = Math.max(0, at - LONGEST);
  const starts = [...near.matchAll(/(?<![$\w.])(?:async )?function\*? ?[$\w]+\(/g)].map((m) => offset + m.index).filter((s) => s <= at);
  for (const start of starts.reverse()) {
    const end = functionEnd(src, start);
    if (end > at) return { start, end };
  }
  return null;
}

export type FindFlags = { texts: string[]; in?: string; chars?: number };

export async function find(
  paths: Paths,
  flags: FindFlags,
  log: (line: string) => void,
  modules: () => Promise<{ set: ModuleSet; version: string }> = () => stockModules(paths),
): Promise<number> {
  const { set, version } = await modules();
  const chars = flags.chars ?? 12_000;
  log(`Claude Code ${version}`);
  let missing = 0;
  const printed = new Set<string>();
  for (const text of flags.texts) {
    const hits = set.sources.flatMap((src, i) => {
      const name = moduleBase(set.names[i] as string);
      if (flags.in !== undefined && !name.includes(flags.in)) return [];
      const found: { name: string; src: string; at: number }[] = [];
      for (let at = src.indexOf(text); at >= 0; at = src.indexOf(text, at + text.length)) found.push({ name, src, at });
      return found;
    });
    log(`\n## ${text}: ${hits.length} ${hits.length === 1 ? "hit" : "hits"}`);
    if (hits.length === 0) missing++;
    for (const { name, src, at } of hits.slice(0, SHOWN)) {
      const fn = enclosing(src, at);
      const { start, end } = fn ?? { start: Math.max(0, at - LOOSE / 2), end: Math.min(src.length, at + LOOSE / 2) };
      const from = end - start <= chars ? start : Math.max(start, Math.min(Math.floor(at - chars / 2), end - chars));
      const to = Math.min(end, from + chars);
      const key = `${name}:${from}`;
      log(`\n-- ${name}:${at}, ${fn ? `in a function of ${end - start} characters` : "in no named function"}${to - from < end - start ? `, showing ${to - from}` : ""}`);
      log(printed.has(key) ? "(printed above)" : src.slice(from, to));
      printed.add(key);
    }
    if (hits.length > SHOWN) log("\n-- more, narrow with --in <chunk>");
    for (const { name, src, at } of hits.slice(SHOWN, SHOWN + 20)) log(`${name}:${at}  ${src.slice(Math.max(0, at - 40), at + text.length + 40).replace(/\s+/g, " ")}`);
    if (hits.length > SHOWN + 20) log(`and ${hits.length - SHOWN - 20} others`);
  }
  return missing > 0 ? 1 : 0;
}
