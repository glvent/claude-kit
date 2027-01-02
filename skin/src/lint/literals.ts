// The rule that keeps the look in the tokens: what draws the look holds no
// color or glyph literals. The literals test enforces it and `doctor` reports it.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

type Check = [name: string, pattern: RegExp];

const glyphs: Check[] = [["non-ASCII character", /[^\x00-\x7f]/]];
const colors: Check[] = [
  ["hex color", /#[0-9a-fA-F]{3,8}\b/],
  ["rgb( color", /\brgb\(/],
  ["string literal as color", /\b(?:color|backgroundColor)\s*[=:]\s*(?:["'`]|\{\s*["'`])/],
];

/** The names of the checks `source` breaks. */
export const violations = (source: string, checks = [...glyphs, ...colors]): string[] => checks.filter(([, re]) => re.test(source)).map(([name]) => name);

/** The directories the rule covers. `src/plugin` matches Claude Code's own symbols, so it may hold glyphs. */
const COVERED: [dir: string, checks: Check[]][] = [
  ["src/components", [...glyphs, ...colors]],
  ["src/features", [...glyphs, ...colors]],
  ["plugin", [...glyphs, ...colors]],
  ["src/plugin", colors],
];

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
  COVERED.flatMap(([dir, checks]) =>
    sources(join(repo, dir)).flatMap((file) =>
      violations(readFileSync(file, "utf8"), checks).map((v) => `${relative(repo, file)}: ${v}`),
    ),
  );
