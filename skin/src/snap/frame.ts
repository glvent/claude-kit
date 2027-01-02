import type { Terminal } from "@xterm/headless";
import type { Run } from "./snap.ts";

const ESCAPES: Record<string, string> = { r: "\r", n: "\n", t: "\t", e: "\x1b", "\\": "\\" };

/** Turns `\r \n \t \e \xNN \\` in a CLI string into the bytes they name. */
export function decodeKeys(s: string): string {
  return s.replace(/\\(x[0-9a-fA-F]{2}|[rnte\\])/g, (_, c: string) =>
    c.startsWith("x") ? String.fromCharCode(Number.parseInt(c.slice(1), 16)) : (ESCAPES[c] as string),
  );
}

/** The bytes of a left click on the first place `text` is on screen. */
export function clickOn(term: Terminal, text: string): string {
  const buf = term.buffer.active;
  for (let y = 0; y < term.rows; y++) {
    const line = buf.getLine(buf.baseY + y);
    for (let x = 0; line && x < term.cols; x++) {
      if (!line.translateToString(false, x).startsWith(text)) continue;
      const at = `${x + 1};${y + 1}`;
      return `\x1b[<0;${at}M\x1b[<0;${at}m`;
    }
  }
  throw new Error(`nothing to click: ${text} is not on screen`);
}

type Cell = {
  getChars(): string;
  getWidth(): number;
  isFgRGB(): boolean;
  isFgPalette(): boolean;
  isBgRGB(): boolean;
  isBgPalette(): boolean;
  getFgColor(): number;
  getBgColor(): number;
  isBold(): number;
  isDim(): number;
  isItalic(): number;
  isUnderline(): number;
  isInverse(): number;
  isStrikethrough(): number;
};

function hex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0");
}

function styleOf(c: Cell): Omit<Run, "t"> {
  const s: Omit<Run, "t"> = {};
  if (c.isFgRGB()) s.fg = hex(c.getFgColor());
  else if (c.isFgPalette()) s.fg = `p${c.getFgColor()}`;
  if (c.isBgRGB()) s.bg = hex(c.getBgColor());
  else if (c.isBgPalette()) s.bg = `p${c.getBgColor()}`;
  if (c.isBold()) s.bold = true;
  if (c.isDim()) s.dim = true;
  if (c.isItalic()) s.italic = true;
  if (c.isUnderline()) s.underline = true;
  if (c.isInverse()) s.inverse = true;
  if (c.isStrikethrough()) s.strike = true;
  return s;
}

const sameStyle = (a: Omit<Run, "t">, b: Omit<Run, "t">) => JSON.stringify(a) === JSON.stringify(b);

/** The visible screen as right-trimmed text rows and per-row style runs. */
export function frameOf(term: Terminal): { text: string[]; runs: Run[][] } {
  const buf = term.buffer.active;
  const text: string[] = [];
  const runs: Run[][] = [];
  for (let y = 0; y < term.rows; y++) {
    const line = buf.getLine(buf.baseY + y);
    const row: Run[] = [];
    if (line) {
      for (let x = 0; x < term.cols; x++) {
        const cell = line.getCell(x) as unknown as Cell | undefined;
        if (!cell) break;
        // Width 0 is the second half of a wide character.
        if (cell.getWidth() === 0) continue;
        const style = styleOf(cell);
        const ch = cell.getChars() || " ";
        const last = row[row.length - 1];
        if (last && sameStyle(styleOf2(last), style)) last.t += ch;
        else row.push({ t: ch, ...style });
      }
    }
    // Drop trailing unstyled blanks; a styled blank (a background bar) stays.
    while (row.length > 0) {
      const last = row[row.length - 1] as Run;
      if (Object.keys(last).length === 1 && last.t.trim() === "") row.pop();
      else {
        if (Object.keys(last).length === 1) last.t = last.t.trimEnd();
        break;
      }
    }
    runs.push(row);
    text.push(row.map((r) => r.t).join("").trimEnd());
  }
  while (text.length > 0 && text[text.length - 1] === "") {
    text.pop();
    runs.pop();
  }
  return { text, runs };
}

function styleOf2(r: Run): Omit<Run, "t"> {
  const { t: _t, ...rest } = r;
  return rest;
}
