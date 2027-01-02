import type { ElementTable } from "claude-code";
import { iconOf, labelOf, noticeOf } from "../../src/features/tidy/tools/layout.ts";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { space } from "../../src/tokens/space.ts";
import { enabled } from "../shared.ts";

/** A finished background task as a tool row, or undefined when Claude should draw it. */
export function taskRow(
  { Box, Text }: ElementTable<"terminal">,
  text: string,
  props: Parameters<typeof noticeOf>[1],
) {
  const task = noticeOf(text, props);
  if (task.isBad || props.status !== "completed" || !task.label) return undefined;
  return Box({
    paddingLeft: enabled("insetMessages") ? space.messageInset : 0,
    children: Text({
      wrap: "truncate-end",
      children: [
        Text({ color: color.toolRail, children: glyph.railLast + glyph.railStem + " " }),
        Text({ color: color.toolIcon, children: iconOf(task.tag) }),
        Text({ color: color.toolLabel, children: labelOf(task.tag, task.label) }),
        Text({ color: color.toolNumber, children: "  " + task.tail }),
      ],
    }),
  });
}
