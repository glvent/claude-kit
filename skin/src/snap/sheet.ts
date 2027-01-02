// One HTML page of captured screens, for looking at the whole look at once.
import { color } from "../tokens/color.ts";
import type { Screen } from "./compare.ts";
import type { Run } from "./snap.ts";

export type Shot = { scene: string; title: string; size: string; version: string; screen: Screen; /** The reference, when the capture differs from it. */ before?: Screen };

const escape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Palette entries 0 to 15 as most dark terminals draw them.
const ansi = "#1e1e1e #f2716a #8ccf7e #e0c27a #8db8f6 #ba9cef #7fcbde #d0d0d0 #707070 #ff8f88 #a8e39b #f5d993 #a9caff #d0b8ff #9be0f0 #ffffff".split(" ");
const css = (c: string | undefined): string | undefined => (c?.startsWith("p") ? (ansi[Number(c.slice(1))] ?? "inherit") : c);

function span(run: Run): string {
  let fg = css(run.fg);
  let bg = css(run.bg);
  if (run.inverse) [fg, bg] = [bg ?? "var(--back)", fg ?? "var(--text)"];
  const lines = [run.underline && "underline", run.strike && "line-through"].filter(Boolean).join(" ");
  const style = [
    fg && `color:${fg}`,
    bg && `background:${bg}`,
    run.bold && "font-weight:700",
    run.italic && "font-style:italic",
    run.dim && "opacity:.6",
    lines && `text-decoration:${lines}`,
  ].filter(Boolean);
  return style.length ? `<span style="${style.join(";")}">${escape(run.t)}</span>` : escape(run.t);
}

/** Runs of blank rows shrink to one, so a mostly empty screen stays short. */
function rows(screen: Screen): string {
  const blank = (row: Run[] | undefined) => !row || row.every((r) => !r.bg && r.t.trim() === "");
  return screen
    .filter((row, i) => !(blank(row) && blank(screen[i - 1])))
    .map((row) => `<div>${row.map(span).join("") || " "}</div>`)
    .join("");
}

export function sheet(shots: Shot[]): string {
  const groups = Map.groupBy(shots, (s) => `${s.title}, ${s.size}`);
  const figure = (label: string, screen: Screen) => `<figure><figcaption>${escape(label)}</figcaption><pre>${rows(screen)}</pre></figure>`;
  const body = [...groups].map(
    ([title, list]) =>
      `<section><h2>${escape(title)}</h2><div class="shots">${list
        .flatMap((s) => (s.before ? [figure(`${s.version}, before`, s.before), figure(`${s.version}, after`, s.screen)] : [figure(s.version, s.screen)]))
        .join("")}</div></section>`,
  );
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Claude Code screens</title>
<style>
:root { --back: ${color.terminalBackground}; --text: #d0d0d0; }
body { margin: 24px; background: #0c0c0c; color: var(--text); font: 14px system-ui, sans-serif; }
h2 { font-size: 15px; font-weight: 600; margin: 32px 0 8px; }
.shots { display: flex; gap: 16px; overflow-x: auto; }
figure { margin: 0; flex: none; }
figcaption { color: #8a8a8a; margin-bottom: 6px; }
pre { margin: 0; padding: 12px; border-radius: 8px; background: var(--back); font: 12px/1.35 "JetBrains Mono", "Pi Icons", "Flow Icons Dawn", monospace; }
pre div { min-height: 1.35em; }
</style>
${body.join("\n")}
</html>
`;
}
