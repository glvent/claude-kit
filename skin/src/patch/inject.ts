// Adds code to a host module. Injected code sits before the module's trailing
// `export{…}` statement, so the module's bindings are in scope and the export
// list stays last, where other patches look for it.
import { id } from "./rewrite.ts";

/**
 * Inserts `code` before the trailing export statement, or appends it when the
 * module has none. The statement need not start a line: the 6 MB session chunk
 * has it mid-line.
 */
export function beforeExport(src: string, code: string): string {
  const at = src.lastIndexOf("export{");
  if (at < 0 || !/^export\{[^}]*\};?\s*$/.test(src.slice(at))) return `${src}\n${code}`;
  return src.slice(0, at) + code + src.slice(at);
}

/** The one match of `re` in a module, or null. More than one is an anchor that no longer identifies anything. */
export function one(src: string, re: RegExp, what: string): RegExpMatchArray | null {
  const all = [...src.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))];
  if (all.length > 1) throw new Error(`${what}: ${all.length} matches in one module`);
  return all[0] ?? null;
}

const marker = (feature: string): string => `/*claude-skin:${feature}*/`;

/**
 * Code that exposes module locals on `globalThis.__claudeSkinHost`, each through a
 * getter, so a binding the module assigns late (in a lazy init wrapper) reads
 * right. It declares nothing, so it cannot shadow a local it reads.
 */
export function bindings(pairs: Record<string, string>): string {
  const entries = Object.entries(pairs);
  for (const [name, local] of entries)
    if (!new RegExp(`^${id}$`).test(local)) throw new Error(`${name}: ${JSON.stringify(local)} is not an identifier`);
  return entries
    .map(
      ([name, local]) =>
        `Object.defineProperty(globalThis.__claudeSkinHost??={},${JSON.stringify(name)},{get:()=>${local},configurable:!0,enumerable:!0});`,
    )
    .join("");
}

/**
 * A patch that binds host internals in the module that defines them. `find`
 * returns binding name to module local, or null in every other module.
 */
export function hostPatch(
  name: string,
  feature: string,
  find: (src: string) => Record<string, string> | null,
): (src: string) => string | null {
  const patch = (src: string): string | null => {
    const mark = marker(`${feature}:${name}`);
    if (src.includes(mark)) return src;
    const pairs = find(src);
    return pairs === null ? null : beforeExport(src, `${mark};${bindings(pairs)}\n`);
  };
  // The engine names a patch by its function name.
  return Object.defineProperty(patch, "name", { value: name });
}
