// A finished background task's notification row, drawn as a tool row: its
// tool's icon and tag, the task's description dim, and how long it ran on the
// right where an edit's count sits. A task that failed is drawn as an errored
// call is. ctrl+o draws the engine's.
import { Box, Text } from "@host";
import type { ReactNode } from "react";
import { widthOf } from "../../../text/cells.ts";
import { color } from "../../../tokens/color.ts";
import type { RenderProps } from "../../feature.ts";
import type { UserMessageProps } from "../props.ts";
import { ICON_CELLS, INDENT, SLACK, TAIL, clip, iconOf, noticeOf, tagWidthOf } from "./layout.ts";

/** Whether tidy draws this UserMessage as a task notice. */
export const isNotice = (input: RenderProps<UserMessageProps>["input"]): boolean =>
  input.surface === "terminal" && !input.props.isExpanded && input.props.origin.kind === "task-notification" && input.props.task !== undefined;

/** The notice row. Only called when `isNotice(input)`. */
export function NoticeRow({ input, props }: RenderProps<UserMessageProps>): ReactNode {
  const n = noticeOf(props.text, props.task ?? {});
  const tagWidth = tagWidthOf([n.tag]);
  const tag = n.tag + " ".repeat(Math.max(0, tagWidth - widthOf(n.tag)));
  const tail = `  ${n.tail.padStart(TAIL)}`;
  const columns = input.viewport?.columns;
  // Inside a run the row sits `INDENT` cells in.
  const room = columns === undefined ? undefined : columns - INDENT - ICON_CELLS - tagWidth - 2 - widthOf(tail) - SLACK;
  const bad = n.isBad ? color.toolError : undefined;
  return (
    <Box key="notice" flexDirection="row" height={1} overflow="hidden">
      <Box flexGrow={1} flexShrink={1} height={1} overflow="hidden">
        <Text color={color.foldDim}>{iconOf(n.tag)}</Text>
        <Text color={bad}>{`${tag}  `}</Text>
        <Text color={bad ?? color.foldDim}>{clip(n.label, room)}</Text>
      </Box>
      <Box flexShrink={0}>
        <Text color={bad ?? color.foldDim}>{tail}</Text>
      </Box>
    </Box>
  );
}
