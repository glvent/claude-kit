import { Text } from "@host";
import type { FillProps } from "../../features/feature.ts";
import { glyph } from "../../tokens/glyph.ts";

export type TaskNoticeProps = {
  /** The notification's text on one line, as in `Agent "Fix tests" finished`. */
  summary: string;
  /** The theme key stock gives the task's status: `success`, `error`, `warning` or `text`. */
  color: string;
  /** The formatted run time, or null. */
  duration: string | null;
  /** The ` - delivered to Claude as ...` text, or null. */
  note: string | null;
};

export type TaskParts = { kind: string; description: string; outcome: string };

/**
 * A summary cut into its kind, its quoted description and what happened:
 * `Background agent "Fix tests" was stopped` gives `Agent`, `Fix tests` and
 * `was stopped`. Undefined when the summary has no quoted description.
 */
export const taskParts = (summary: string): TaskParts | undefined => {
  const m = /^([A-Z][\w ]*?) "(.+?)"(?: (.*))?$/.exec(summary);
  if (!m) return undefined;
  const kind = (m[1] as string).replace(/^Background /, "");
  return { kind: kind.charAt(0).toUpperCase() + kind.slice(1), description: m[2] as string, outcome: m[3] ?? "" };
};

/** The tool icon a kind of task shares with its tool's rows. */
export const taskIcon = (kind: string): string =>
  /agent|teammate/i.test(kind) ? glyph.tool.Agent : /command|shell|bash/i.test(kind) ? glyph.tool.Bash : glyph.toolOther;

/**
 * A finished background task as a tool row: the task's tool icon in its
 * status color, the kind, then dim the description, the outcome and the run
 * time. A failed or stopped task's outcome keeps the status color. A summary
 * with no quoted description keeps the stock row.
 */
export function TaskNotice({ summary, color, duration, note, stock }: TaskNoticeProps & FillProps) {
  const parts = taskParts(summary);
  if (!parts) return stock();
  const tone = color === "text" ? undefined : color;
  const isBad = color === "error" || color === "warning";
  const tail = [parts.outcome, duration].filter(Boolean).join(` ${glyph.metaSeparator} `);
  return (
    <Text wrap="truncate-end">
      <Text color={tone} dimColor={tone === undefined}>{`${taskIcon(parts.kind)} `}</Text>
      <Text>{`${parts.kind}  `}</Text>
      <Text dimColor>{parts.description}</Text>
      {tail ? (
        <Text color={isBad ? tone : undefined} dimColor={!isBad}>{` ${glyph.metaSeparator} ${tail}`}</Text>
      ) : null}
      {note ? <Text dimColor>{note}</Text> : null}
    </Text>
  );
}
