import type { ElementTable, RenderElement, ToolGroupCall } from "claude-code";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { plural, summarize, type Summary } from "../../src/features/tidy/tools/summary.ts";
import {
  FOLDED_BODY_LINES,
  MAX_BODY_LINES,
  MAX_RUN_ROWS,
  clip,
  iconOf,
  labelOf,
  windowOf,
  movedStart,
} from "../../src/features/tidy/tools/layout.ts";

type UI = ElementTable<"terminal">;
type Toggle = (id: string) => void;

function details({ Box, Text, Button, Code }: UI, s: Summary, id: string, width: number, full: boolean, toggle: Toggle) {
  const head = s.head.map((line) => line.text).join("\n");
  const lines = s.bodyCode?.source.split("\n") ?? s.body.map((line) => line.text);
  const limit = full ? MAX_BODY_LINES : Math.min(MAX_BODY_LINES, Math.max(1, FOLDED_BODY_LINES - s.head.length - 1));
  const source = lines.slice(0, limit).join("\n").slice(0, 16000);
  const hidden = lines.length - limit;
  const truncated = lines.length > MAX_BODY_LINES || source.length === 16000 || head.length > 4000;
  const children: RenderElement[] = [];
  if (head) children.push(Text({ color: color.foldDim, children: head.slice(0, 4000) }));
  if (head && source) children.push(Text({ color: color.toolRail, children: glyph.rule.repeat(Math.max(1, width - 2)) }));
  if (source)
    children.push(
      s.bodyCode && (s.bodyCode.format !== "diff" || hidden <= 0) ? Code({ ...s.bodyCode, source }) : Text({ children: source }),
    );
  if (hidden > 0 || full)
    children.push(
      Button({
        key: id + "-more",
        plain: true,
        label: full ? glyph.runOpen + " fold" : glyph.runFolded + " " + plural(hidden, "more line"),
        onPress: () => toggle(id + "-more"),
      }),
    );
  if (truncated && (full || hidden <= 0))
    children.push(Text({ dimColor: true, children: glyph.ellipsis + " ctrl+o for transcript" }));
  return Box({ flexDirection: "column", backgroundColor: color.promptBackground, paddingX: 1, children });
}

// Successful calls only. Errors, interruptions and mixed groups retain every
// native notice and control. Each expanded child has its own fold state.
export function tools(
  ui: UI,
  calls: readonly ToolGroupCall[],
  group: string,
  width: number,
  inset: number,
  open: Set<string>,
  pages: Map<string, number>,
  refresh: () => void,
) {
  const { Box, Button, Text } = ui;
  const toggle = (id: string) => {
    if (!open.delete(id)) open.add(id);
    refresh();
  };
  const many = calls.length > 1;
  const rows: RenderElement[] = [];
  const room = Math.max(10, width - 2 * inset - (many ? 3 : 0));
  const expanded = open.has(group);
  if (many)
    rows.push(
      Button({
        key: "group",
        plain: true,
        onPress: () => toggle(group),
        children: [
          Text({ color: color.toolIcon, children: glyph.toolRun + " " }),
          Text({ color: color.toolCount, children: plural(calls.length, "tool call") }),
          Text({ color: color.toolArrow, children: " " + (expanded ? glyph.runOpen : glyph.runFolded) }),
        ],
      }),
    );
  if (!many || expanded) {
    const stored = pages.get(group) ?? -1;
    const { start, end } = windowOf(stored, calls.length);
    const page = (by: number, label: string) =>
      Button({
        key: label,
        plain: true,
        label,
        onPress: () => {
          pages.set(group, movedStart(stored, calls.length, by));
          refresh();
        },
      });
    if (start) rows.push(page(-MAX_RUN_ROWS, glyph.pageUp + " " + start + " earlier"));
    for (let i = start; i < end; i++) {
      const call = calls[i]!;
      const id = many ? group + "-" + i : group;
      const s = summarize(call.tool, call.input, call.output, false);
      const label = labelOf(s.tag, s.label.replace(/\s+/g, " ")) || s.tag;
      const rail = (i === calls.length - 1 ? glyph.railLast : glyph.railBranch) + glyph.railStem + " ";
      rows.push(
        Button({
          key: "call-" + i,
          plain: true,
          onPress: () => toggle(id),
          children: [
            ...(many ? [Text({ color: color.toolRail, children: rail })] : []),
            Text({ color: color.toolIcon, children: iconOf(s.tag) }),
            Text({ color: color.toolLabel, children: clip(label, Math.max(1, room - (s.stat ? 14 : 2))) }),
            ...(s.stat
              ? [
                  Text({ color: color.statAdded, children: "  +" + s.stat.added }),
                  Text({ color: color.statRemoved, children: " " + glyph.removed + s.stat.removed }),
                ]
              : []),
          ],
        }),
      );
      if (open.has(id))
        rows.push(
          Box({
            paddingLeft: many ? 3 : 0,
            flexDirection: "column",
            children: details(ui, s, "call-" + id, room, open.has("call-" + id + "-more"), toggle),
          }),
        );
    }
    if (end < calls.length) rows.push(page(MAX_RUN_ROWS, glyph.pageDown + " " + (calls.length - end) + " more"));
  }
  return Box({ marginTop: 1, paddingX: inset, flexDirection: "column", children: rows });
}
