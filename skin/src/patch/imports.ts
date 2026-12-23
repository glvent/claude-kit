// Finds the local names a module imports its helpers under. Minified names
// change between Claude Code builds, so a patch that calls a helper names it
// by the shape of its definition in the chunk that exports it.
import type { PatchContext } from "../types.ts";

const IMPORT = /import\{([^}]*)\}from"\/\$bunfs\/root\/([^"]+)"/g;
// A definition: `function name(`, or `name=function`, `name=async`, `name=(`.
const DEF = /function ([$\w]+)\(|(?<![$\w.])([$\w]+)=(?:function\b|async\b|\()/g;
// Characters a test sees from a definition's start. The longest helper shape
// in patches/header.mjs spans two short functions, well under this.
const WINDOW = 2000;

export const moduleBase = (name: string): string => name.split("/").pop() as string;

// `sources(chunk)` returns a chunk's current source by its file name
// ("chunk-ab12cd34.js"), or undefined.
export function importResolver(sources: (chunk: string) => string | undefined): PatchContext["imported"] {
  const exportsOf = new Map<string, Map<string, string>>();
  const defsOf = new Map<string, Map<string, number[]>>();
  // Where each definition starts in a chunk, by name: one pass per chunk. A
  // test reads a short window at each definition instead of the whole chunk,
  // which took a run from ~28s to a few seconds.
  const definitions = (chunk: string, src: string): Map<string, number[]> => {
    let map = defsOf.get(chunk);
    if (!map) {
      map = new Map();
      for (const m of src.matchAll(DEF)) {
        const name = (m[1] ?? m[2]) as string;
        const at = Math.max(0, (m.index ?? 0) - 1);
        const list = map.get(name);
        if (list) list.push(at);
        else map.set(name, [at]);
      }
      defsOf.set(chunk, map);
    }
    return map;
  };
  const exported = (chunk: string, src: string): Map<string, string> => {
    let map = exportsOf.get(chunk);
    if (!map) {
      map = new Map();
      for (const [, list] of src.matchAll(/export\{([^}]*)\}/g))
        for (const item of (list as string).split(",")) {
          const [local, name = local] = item.split(" as ") as [string, string?];
          map.set(name as string, local);
        }
      exportsOf.set(chunk, map);
    }
    return map;
  };
  // `test(text, name)` gets the name escaped for a RegExp, as the exporting
  // chunk defines it, and the chunk's text from one character before one of
  // that name's definitions, WINDOW characters long. Returns the importing
  // module's local names.
  return (src, test) => {
    const hits: string[] = [];
    for (const [, list, path] of src.matchAll(IMPORT)) {
      const chunk = moduleBase(path as string);
      const dep = sources(chunk);
      if (dep === undefined) continue;
      const map = exported(chunk, dep);
      for (const item of (list as string).split(",")) {
        const [name, local = name] = item.split(" as ") as [string, string?];
        const def = map.get(name as string);
        if (def === undefined) continue;
        const escaped = def.replace(/\$/g, "\\$");
        const starts = definitions(chunk, dep).get(def) ?? [];
        if (starts.some((at) => test(dep.slice(at, at + WINDOW), escaped))) hits.push(local as string);
      }
    }
    return hits;
  };
}
