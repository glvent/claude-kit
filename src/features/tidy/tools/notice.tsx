// A finished background task's notification row, drawn as a tool row on its
// run's rail: it comes after the run's calls, so it closes the rail. Its tool's
// icon, the task's description, and how long it ran where a call's outcome
// sits. A task that failed or was stopped is drawn as a failed call is. ctrl+o
// draws the engine's.
import { Box } from "@host";
import type { ReactNode } from "react";
import { color } from "../../../tokens/color.ts";
import type { RenderProps } from "../../feature.ts";
import type { UserMessageProps } from "../props.ts";
import { labelOf, noticeOf } from "./layout.ts";
import { columnsOf, rowSegs, segTexts, type Flags, type RowText } from "./row.tsx";

/** Whether tidy draws this UserMessage as a task notice. */
export const isNotice = (input: RenderProps<UserMessageProps>["input"]): boolean =>
  input.surface === "terminal" && !input.props.isExpanded && input.props.origin.kind === "task-notification" && input.props.task !== undefined;

/** The notice row. Only called when `isNotice(input)`. */
export function NoticeRow({ input, props }: RenderProps<UserMessageProps>): ReactNode {
  const n = noticeOf(props.text, props.task ?? {});
  const flags: Flags = { isRunning: false, isErrored: n.isBad, isInterrupted: props.task?.status === "killed" };
  const isBad = flags.isErrored || flags.isInterrupted;
  const row: RowText = {
    tag: n.tag,
    label: labelOf(n.tag, n.label),
    out: n.tail === "" ? [] : [{ text: n.tail, color: isBad ? color.toolError : color.toolNumber }],
  };
  const cols = columnsOf([row], "last", input.viewport?.columns);
  return (
    <Box key="notice" flexDirection="row" height={1} overflow="hidden">
      {segTexts(rowSegs(row, flags, "last", cols))}
    </Box>
  );
}
