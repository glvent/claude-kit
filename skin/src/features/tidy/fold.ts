// Folding long text to a few screen lines: sent prompts and code blocks.
import { chunk } from "../../text/cells.ts";

/** How many lines a folded prompt or code block keeps. */
export const MAX_FOLDED_LINES = 5;

// The tags the engine wraps around each paste, one per line:
// `<pasted_content id="f8c4">` and `</pasted_content id="f8c4">`.
const PASTE_TAG = /^[ \t]*<\/?pasted_content id="[0-9a-f]+">[ \t]*(?:\n|$)/gm;

/** A prompt as the user wrote it: the paste tags dropped, and no blank lines or trailing spaces at either end. */
export const unwrap = (text: string): string =>
  text
    .replace(PASTE_TAG, "")
    .replace(/^(?:[ \t]*\n)+/, "")
    .replace(/\s+$/, "");

export type Cut = { text: string; total: number; hidden: number };

/**
 * The first `max` screen lines of `text` at `width` cells, and how many lines
 * the whole text takes. Blank runs fold to one blank line, and a blank line
 * never ends the cut: the engine trims those, which would show fewer lines.
 */
export const cut = (text: string, width: number, max = MAX_FOLDED_LINES): Cut => {
  const w = Math.max(1, width);
  const rows = text
    .replace(/\s+$/, "")
    .split("\n")
    .flatMap((line) => chunk(line, w));
  const total = rows.length;
  if (total <= max) return { text, total, hidden: 0 };

  const kept: string[] = [];
  for (const row of rows) {
    if (kept.length === max) break;
    const isBlank = row.trim() === "";
    // A blank line goes in only with room left for text after it.
    if (isBlank && (kept.length === 0 || kept.length >= max - 1 || kept.at(-1)?.trim() === "")) continue;
    kept.push(row);
  }
  while (kept.length > 0 && kept.at(-1)?.trim() === "") kept.pop();
  return { text: kept.join("\n"), total, hidden: total - kept.length };
};

/** `1 more line`, `7 more lines`. */
export const moreLines = (n: number): string => `${n} more ${n === 1 ? "line" : "lines"}`;
