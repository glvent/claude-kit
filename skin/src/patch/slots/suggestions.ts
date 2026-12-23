// The slash command and file suggestion list under the prompt: how many rows
// it lists, whether a row may take two lines, and which end of a long name a
// row cuts.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/**
 * `value` slot `suggestions.rows`, ctx `{ rows }` (the terminal's height):
 * the list's row budget in fullscreen, where stock caps it at 5. Outside
 * fullscreen the budget stays stock.
 *
 * `gate` slot `suggestions.wrap`: whether a row may take a second line for
 * its description. The flag gates the row-height map, so closed, every row
 * takes one line.
 */
export function slotSuggestionRows(src: string): string | null {
  if (src.includes('__claudeSkin.value("suggestions.rows",')) return src;
  const budget = one(
    src,
    re(`(ID=ID\\?)(ID)(:Math\\.max\\(1,Math\\.min\\(Math\\.max\\(6,Math\\.floor\\((ID)/2\\)\\),\\4-3\\)\\))`),
    "suggestion rows",
  );
  if (!budget) return null;
  // 2.1.332 derives the flag from a trimmed copy of the budget and puts the
  // cursor offset between the two.
  const wrap = re(`,(ID)=(ID>=2),(?=(?:ID=ID-ID,)?ID=ID\\.map\\(\\(ID(?:,ID)?\\)=>\\1[?&])`);
  const n = src.match(new RegExp(wrap.source, "g"))?.length ?? 0;
  if (n !== 1) throw new Error(`suggestion rows: ${n} matches for the wrap flag`);
  const at = budget.index as number;
  const [all, head, stock, rest, rows] = budget;
  return (src.slice(0, at) + `${head}__claudeSkin.value("suggestions.rows",${stock},{rows:${rows}})${rest}` + src.slice(at + all.length)).replace(
    wrap,
    (_, flag, cond) => `,${flag}=__claudeSkin.show("suggestions.wrap")&&${cond},`,
  );
}

/**
 * `value` slot `suggestion.path`, ctx `{ text }`: whether a row's long name
 * is a path, which loses its front rather than its end. Stock counts any
 * "/", which catches every slash command. A "\\" still counts as a path
 * outside the slot.
 */
export function slotSuggestionPath(src: string): string | null {
  if (src.includes('__claudeSkin.value("suggestion.path",')) return src;
  const m = one(src, re(`(ID)\\.includes\\("/"\\)(\\|\\|\\1\\.includes\\("\\\\\\\\"\\)\\?ID\\(\\1,ID\\):ID\\(\\1,ID\\))`), "suggestion path");
  if (!m) return null;
  const at = m.index as number;
  const [all, text, rest] = m;
  return `${src.slice(0, at)}__claudeSkin.value("suggestion.path",${text}.includes("/"),{text:${text}})${rest}${src.slice(at + all.length)}`;
}

export const patches = [slotSuggestionRows, slotSuggestionPath];

export const features: Feature[] = [
  { name: "suggestions", patches: ["slotSuggestionRows"], unique: true, slots: ["suggestions.rows", "suggestions.wrap"] },
  { name: "slashName", patches: ["slotSuggestionPath"], unique: true, slots: ["suggestion.path"] },
];
