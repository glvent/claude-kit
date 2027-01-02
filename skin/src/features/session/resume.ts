// The /resume picker: one row per session, its title at the left and its
// metadata dim at the right, striped, edge to edge in the modal, under a
// filled search bar and over a hint row of short labels behind a dim rule.
import { color } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import type { BundleFeature } from "../feature.ts";

type Log = {
  modified: string | number | Date;
  isArchived?: boolean;
  sessionKind?: string;
  gitBranch?: string;
  tag?: string;
  agentSetting?: string;
  prNumber?: number;
};

type Kind = { isGroupHeader?: boolean; isChild?: boolean; forkCount?: number };

type Row = {
  title: (narrower: number) => string;
  meta: string;
  snippet: string | null;
  width: number;
  kind: Kind | undefined;
  repeat: boolean;
  text: { width: (s: string) => number; truncate: (s: string, n: number) => string; dim: (s: string) => string };
};

const UNITS: [number, string][] = [
  [31536e3, "y"],
  [2592e3, "mo"],
  [604800, "w"],
  [86400, "d"],
  [3600, "h"],
  [60, "m"],
];

/** "3w", "5h", "now". */
export const age = (when: Log["modified"], now = Date.now()): string => {
  const seconds = Math.max(0, (now - new Date(when).getTime()) / 1e3);
  for (const [n, unit] of UNITS) if (seconds >= n) return `${Math.floor(seconds / n)}${unit}`;
  return "now";
};

/** A branch over 24 characters keeps its first 11 and last 12. */
const branch = (name: string): string => (name.length > 24 ? `${name.slice(0, 11)}${glyph.ellipsis}${name.slice(-12)}` : name);

/** "3w, archived, bg, main, #tag, @agent, #12", joined by the metadata separator. */
export const meta = (log: Log, now?: number): string => {
  const parts = [age(log.modified, now)];
  if (log.isArchived) parts.push("archived");
  if (log.sessionKind === "bg") parts.push("bg");
  if (log.gitBranch) parts.push(branch(log.gitBranch));
  if (log.tag) parts.push(`#${log.tag}`);
  if (log.agentSetting) parts.push(`@${log.agentSetting}`);
  if (log.prNumber) parts.push(`#${log.prNumber}`);
  return parts.join(` ${glyph.metaSeparator} `);
};

const ANSI = /\x1b\[[0-9;]*m/g;

/**
 * The title, then the metadata (or the search snippet) dim at the right. The
 * right side takes at most 45% of the row. A title the row above shares is
 * dim too.
 */
export const row = ({ title, meta, snippet, width, kind, repeat, text }: Row): string => {
  const { isGroupHeader = false, isChild = false, forkCount = 0 } = kind ?? {};
  const inner = width - (isGroupHeader && forkCount > 0 ? 2 : isChild ? 4 : 0);
  const cap = Math.max(8, Math.floor(inner * 0.45));
  let right = (snippet ?? meta ?? "").trim();
  if (text.width(right) > cap) right = text.truncate(right.replace(ANSI, "").replace(/\s+/g, " "), cap);
  const rightWidth = text.width(right);
  let left = title(rightWidth + 2);
  if (repeat) left = text.dim(left);
  return left + " ".repeat(Math.max(2, inner - text.width(left) - rightWidth)) + text.dim(right);
};

const LABELS: Record<string, string> = {
  "only show current repo": "this repo",
  "show all projects": "all repos",
  "only show current branch": "this branch",
  "show all branches": "all branches",
  "only show current worktree": "this tree",
  "show all worktrees": "all trees",
};

const terse = { format: { style: "compact" }, terse: true };

export const resume = (): BundleFeature => ({
  name: "resume",
  host: [],
  value: {
    "resume.meta": (_, ctx) => meta((ctx as { log: Log }).log),
    "resume.project": (stock) => (stock as string).split("/").pop(),
    "resume.forks": (_, ctx) => ` +${(ctx as { count: number }).count}`,
    "resume.artifacts": (_, ctx) => {
      const { icon, count } = ctx as { icon: string; count: number };
      return ` ${icon}${count}`;
    },
    // One terminal row per session, in the compact layout, across the whole
    // dialog less the row pointer's two columns.
    "resume.rowHeight": () => 1,
    "resume.layout": () => "compact",
    "resume.width": (_, ctx) => (ctx as { columns: number }).columns,
    "resume.rowWidth": (_, ctx) => Math.max(1, (ctx as { width: number }).width - 2),
    // The modal insets its body; lay out in the terminal's width and reach
    // into the modal's padding.
    "resume.columns": (_, ctx) => (ctx as { terminal: number }).terminal,
    "resume.search": () => ({ backgroundColor: color.promptBackground, paddingX: 1, paddingY: 1 }),
    "resume.keyFormat": () => terse,
    "resume.ctrlFormat": () => ({ format: { style: "compact", charCase: "upper" }, terse: true }),
    "resume.label": (stock) => LABELS[stock as string] ?? stock,
    "resume.hintRows": (stock) => (stock as number) + 1,
    "list.stripe": (_, ctx) => {
      const { index, modelPickerFocus } = ctx as { index: number; modelPickerFocus?: boolean };
      return modelPickerFocus ? color.modelPickerFocus : index % 2 === 0 ? color.resumeStripe : undefined;
    },
  },
  props: {
    "modelPicker.options": (stock, ctx) => {
      const options = (stock as { options: { value: string; [key: string]: unknown }[] }).options;
      const { focusedValue } = ctx as { focusedValue?: string | null };
      return {
        ...(stock as object),
        options: options.map((option) => ({
          ...option,
          stripe: true,
          __csModelPickerFocus: option.value === focusedValue,
        })),
      };
    },
    "resume.row": (_, ctx) => ({ stripe: true, label: row(ctx as Row) }),
    "resume.dialog": (stock) => ({ ...(stock as object), insetX: 0 }),
    "resume.frame": (stock, ctx) => {
      const { columns, terminal } = ctx as { columns: number; terminal: number };
      return { ...(stock as object), marginX: (columns - terminal) / 2 };
    },
    "resume.closeHint": (stock) => ({ ...(stock as object), terse: true }),
    "resume.enterHint": (stock) => ({ ...(stock as object), ...terse }),
    // A dim rule above the hint row.
    "resume.hintRow": (stock) => ({
      ...(stock as object),
      borderStyle: "single",
      borderTop: true,
      borderBottom: false,
      borderLeft: false,
      borderRight: false,
      borderDimColor: true,
    }),
  },
  gate: {
    "resume.italic": () => false,
    "resume.typeHint": () => false,
  },
});
