import xterm from "@xterm/headless";
import type { Terminal } from "@xterm/headless";
import { loadPty } from "../pty.ts";
import { widthOf, take } from "../text/cells.ts";
import { glyph } from "../tokens/glyph.ts";
import { space } from "../tokens/space.ts";

// Native terminal output, observed on 2.1.357. These never match the
// "Context low" warning, an effort error or text in a command response.
const effort = /^(?:[○◐●◉◈]|effort:) (?:low|medium|high|xhigh|max)(?: · ultracode)? · \/effort$/u;
const compact = /^(?:\d{1,2}% until auto-compact|auto-compact next)$/;
// Missing credentials use the login reminder too. Keep explicit key,
// account, gateway and installation failures, even at this same position.
const overlays = new Set([
  "Not logged in · run /login",
  "Checking for updates…",
  "Updating…",
  "Auto-updating…",
  "✓ Update installed",
  "✓ Update installed · Restart to update",
  "✓ Update installed · /restart to apply",
  "✓ Update installed · restart to apply",
]);
const start = "\x1b[?2026h";
const end = "\x1b[?2026l";
const rule = "─";
const save = "\x1b7";
const restore = "\x1b8";

function channels(n: number) {
  return (n >> 16) + ";" + ((n >> 8) & 255) + ";" + (n & 255);
}

function rgb(n: number) {
  return "\x1b[0;38;2;" + channels(n) + "m";
}

// Only replace the chevron. The native single-row band already uses the
// sent prompt background and handles truncation, hover and click-to-scroll.
function pinnedChevron(term: Terminal, top: number) {
  const buf = term.buffer.active;
  const band = buf.getLine(0);
  if (!band || !/^❯ \S/u.test(band.translateToString(true))) return;
  const first = band.getCell(0);
  if (!first?.isBgRGB() || !first.isFgRGB() || first.isInverse()) return;
  const bg = first.getBgColor();
  // Native userMessageBackground and inactive pairs on dark and light.
  const inactive = bg === 0x323232 ? 0xa8a8a8 : bg === 0xf0f0f0 ? 0x5f5f5f : undefined;
  if (inactive === undefined) return;
  const jump = " Jump to bottom (click) ↓ ";
  const x = Math.round((term.cols - jump.length) / 2);
  const row = buf.getLine(top - 2);
  if (row?.translateToString(false, x, x + jump.length) !== jump || row.getCell(x)?.getBgColor() !== bg) return;
  for (let col = 1; col < term.cols; col++) {
    const cell = band.getCell(col);
    if (!cell?.isBgRGB() || cell.getBgColor() !== bg) return;
  }
  const at = "\x1b[1;1H";
  const background = "\x1b[48;2;" + channels(bg) + "m";
  return {
    hide: at + rgb(inactive) + background + glyph.prompt,
    undo: at + rgb(first.getFgColor()) + background + "❯",
  };
}

// Locate the real prompt between two full-width rules at the foot of
// the alternate screen. Unknown views and dialogs pass through unchanged.
function paint(term: Terminal, disabled: ReadonlySet<string>) {
  const buf = term.buffer.active;
  const { rows, cols } = term;
  if (buf.type !== "alternate" || cols < 44 || rows < 10) return;
  const row = (i: number) => buf.getLine(i)?.translateToString(true) ?? "";
  const line = rule.repeat(cols);
  let lower = rows - 1;
  while (lower >= Math.max(3, rows - 12) && row(lower) !== line) lower--;
  if (lower < Math.max(3, rows - 12)) return;
  let top = lower - 2;
  while (top >= 1 && !row(top).startsWith(rule.repeat(8))) top--;
  if (top < 1 || !/^❯[ \u00a0]/u.test(row(top + 1) + " ")) return;
  const bar = row(top);
  const title = /^─{8,} (.+) ─$/u.exec(bar)?.[1];
  if (bar !== line && (!title || widthOf(bar) !== cols)) return;
  const pin = disabled.has("stickyPrompt") ? undefined : pinnedChevron(term, top);
  let hide = pin?.hide ?? "";
  let undo = pin?.undo ?? "";
  function cover(y: number, x: number, text: string, replacement: string) {
    const cell = buf.getLine(y)?.getCell(x);
    if (!cell?.isBgDefault() || cell.isInverse() || /[\x00-\x1f\x7f-\x9f]/.test(text)) return;
    // The update checker may use dim text without an explicit foreground.
    if (!cell.isFgRGB() && !(cell.isFgDefault() && cell.isDim() && overlays.has(text))) return;
    const style = cell.isFgRGB() ? rgb(cell.getFgColor()) : "\x1b[0m";
    const at = "\x1b[" + (y + 1) + ";" + (x + 1) + "H" + style;
    hide += at + replacement;
    undo += at + (cell.isDim() ? "\x1b[2m" : "") + (cell.isBold() ? "\x1b[1m" : "") + text;
  }
  if (title && !disabled.has("sessionBanner")) {
    const label = take(title, space.titleMax);
    const duplicate = (s: string) =>
      s.includes(" " + glyph.crumb + " " + label + " " + glyph.titleDivider + " ") ||
      s.trimEnd().endsWith(" " + glyph.crumb + " " + label);
    const x = bar.indexOf(" ");
    const band = buf.getLine(top);
    const shown = duplicate(row(0)) || Array.from({ length: rows - lower - 1 }, (_, n) => row(lower + n + 1)).some(duplicate);
    if (shown && band?.getCell(x + 1)?.getFgColor() === band?.getCell(0)?.getFgColor()) {
      cover(top, x, " " + title + " ", rule.repeat(cols - x - 1));
    }
  }
  const notice = row(top - 1);
  const text = notice.trimStart();
  if (
    notice.length === cols - 2 &&
    notice.startsWith("  ") &&
    ((!disabled.has("effortHint") && effort.test(text)) ||
      (!disabled.has("compactNotice") && compact.test(text)) ||
      (!disabled.has("promptOverlay") && overlays.has(text)))
  ) {
    cover(top - 1, notice.length - text.length, text, " ".repeat(text.length));
  }
  if (hide) return { hide: save + hide + restore, undo: save + undo + restore };
}

// Claude updates individual cells. Keep an unmodified, scrollback-free
// mirror, undo our previous paint inside its next synchronized update and
// repaint just before the frame becomes visible. Never replay keystrokes,
// terminal replies, or escape sequences from the mirror.
export function promptFilter(cols: number, rows: number, disabled: ReadonlySet<string>) {
  const term = new xterm.Terminal({ cols, rows, scrollback: 0, allowProposedApi: true });
  // Initial frames can precede synchronized-output negotiation. 2.1.357
  // starts those with Home and ends with bottom-left then cursor position.
  // Keep a short lookbehind for PTY reads split inside an escape sequence.
  let recent = "";
  let undo = "";
  let sync = false;
  let drawing = false;
  const mirror = (s: string) => new Promise<void>((done) => term.write(s, done));
  return {
    async write(data: string) {
      const text = recent + data;
      let offset = recent.length;
      recent = text.slice(-40);
      let output = "";
      for (const m of text.matchAll(/\x1b\[\?(?:2026|1049)[hl]|\x1b\[H|\x1b\[(\d+);1H\x1b\[\d+;\d+H/g)) {
        const until = m.index + m[0].length;
        if (until <= offset) continue;
        if (m[0].startsWith("\x1b[?1049")) {
          undo = "";
          sync = drawing = false;
          continue;
        }
        const home = m[0] === "\x1b[H";
        if (sync && (home || m[1])) continue;
        if (m[1] && (!drawing || Number(m[1]) !== term.rows)) continue;
        const chunk = text.slice(offset, until);
        offset = until;
        if (m[0] === start || home) {
          output += chunk + undo;
          undo = "";
          sync = !home;
          drawing = true;
          term.write(chunk);
        } else {
          await mirror(chunk);
          const mask = drawing && paint(term, disabled);
          if (mask && chunk.endsWith(end)) output += chunk.slice(0, -end.length) + mask.hide + end;
          else output += chunk + (mask ? mask.hide : "");
          if (drawing) undo = mask ? mask.undo : "";
          drawing = sync = false;
        }
      }
      const rest = text.slice(offset);
      if (rest) term.write(rest);
      return output + rest;
    },
    resize(columns: number, lines: number) {
      undo = "";
      recent = "";
      sync = drawing = false;
      term.resize(columns, lines);
    },
    finish() {
      term.dispose();
    },
  };
}

export async function runFiltered(binary: string, args: string[], env: NodeJS.ProcessEnv, disabled: Set<string>) {
  const { stdin, stdout } = process;
  const raw = stdin.isRaw;
  const { columns: cols, rows } = stdout;
  const child = loadPty().spawn(binary, args, { cols, rows, env, name: env.TERM || "xterm-256color" });
  const filter = promptFilter(cols, rows, disabled);
  const forward = (bytes: Buffer) => child.write(bytes);
  const resize = () => {
    const { columns, rows } = stdout;
    if (!columns || !rows) return;
    output = output.then(() => filter.resize(columns, rows));
    child.resize(columns, rows);
  };
  const stop = () => child.kill("SIGTERM");
  let output = Promise.resolve();
  let failed = false;
  const exit = new Promise<number>((resolve) => {
    child.onExit(({ exitCode, signal }) => resolve(signal ? 128 + signal : exitCode));
    child.onData((data) => {
      output = output.then(async () => {
        let bytes = data;
        if (!failed) {
          try {
            bytes = await filter.write(data);
          } catch {
            failed = true;
          }
        }
        if (!stdout.write(bytes)) await new Promise<void>((done) => stdout.once("drain", done));
      });
    });
  });
  try {
    stdin.setRawMode(true);
    stdin.on("data", forward);
    stdout.on("resize", resize);
    process.on("SIGTERM", stop);
    process.on("SIGHUP", stop);
    process.on("SIGINT", stop);
    const code = await exit;
    stdout.off("resize", resize);
    await output;
    return code;
  } catch (error) {
    stop();
    throw error;
  } finally {
    stdin.off("data", forward);
    stdin.pause();
    stdin.setRawMode(raw);
    stdout.off("resize", resize);
    process.off("SIGTERM", stop);
    process.off("SIGHUP", stop);
    process.off("SIGINT", stop);
    filter.finish();
  }
}
