// The rule that keeps the look in the tokens: components and features hold no
// color or glyph literals. The literals test enforces it and `doctor` reports it.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const checks: [string, RegExp][] = [
  ["non-ASCII character", /[^\x00-\x7f]/],
  ["hex color", /#[0-9a-fA-F]{3,8}\b/],
  ["rgb( color", /\brgb\(/],
  ["string literal as color", /\b(?:color|backgroundColor)\s*[=:]\s*(?:["'`]|\{\s*["'`])/],
];

/** The names of the checks `source` breaks. */
export const violations = (source: string): string[] => checks.filter(([, re]) => re.test(source)).map(([name]) => name);

/** The directories under `src` the rule covers. */
export const COVERED = ["components", "features"];

const sources = (dir: string): string[] => {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return /\.tsx?$/.test(e.name) && !/\.(?:test|preview)\.tsx?$/.test(e.name) ? [path] : [];
  });
};

/** `<path relative to repo>: <check>` for every break under the covered directories of `repo`. */
export const scan = (repo: string): string[] =>
  COVERED.flatMap((d) => sources(join(repo, "src", d))).flatMap((file) =>
    violations(readFileSync(file, "utf8")).map((v) => `${relative(repo, file)}: ${v}`),
  );
