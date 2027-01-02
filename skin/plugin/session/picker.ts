import type { ElementTable } from "claude-code";
import { meta } from "../../src/features/session/resume.ts";
import type { Recent } from "../../src/plugin/recent.ts";
import { take, widthOf } from "../../src/text/cells.ts";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";

export interface Picker {
  sessions: Recent[];
  query: string;
  now: number;
}

function matches(sessions: Recent[], query: string) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return sessions.filter((s) => {
    const label = [s.title, s.gitBranch, s.tag, s.agentSetting, s.id].join(" ").toLowerCase();
    return words.every((w) => label.includes(w));
  });
}

export function picker(
  { Box, Button, Input, Text }: ElementTable<"terminal">,
  data: Picker,
  columns: number,
  change: (value: string) => void,
  choose: (id: string) => void,
) {
  const { sessions, query, now } = data;
  const results = matches(sessions, query);
  const width = Math.max(1, columns - 3);
  const rows = results.map((s, i) => {
    const right = take(meta(s, now), Math.floor(width * 0.45));
    const title = take(s.title, width - widthOf(right) - 2);
    return Button({
      key: s.id,
      plain: true,
      onPress: () => choose(s.id),
      children: Box({
        backgroundColor: i % 2 === 0 ? color.resumeStripe : undefined,
        children: [
          Text({
            dimColor: i > 0 && results[i - 1]?.title === s.title,
            children: title + " ".repeat(Math.max(2, width - widthOf(title) - widthOf(right))),
          }),
          Text({ dimColor: true, children: right }),
        ],
      }),
    });
  });
  return Box({
    flexDirection: "column",
    children: [
      Box({
        backgroundColor: color.promptBackground,
        paddingX: 1,
        children: Input({
          key: "search",
          autoFocus: true,
          placeholder: "Search sessions",
          value: query,
          submitLabel: "resume",
          onInput: change,
          onSubmit: (value) => {
            const first = matches(sessions, value)[0];
            if (first) choose(first.id);
          },
        }),
      }),
      Box({
        flexDirection: "column",
        overflowY: "scroll",
        children: rows.length ? rows : Text({ dimColor: true, children: " No matching sessions" }),
      }),
      Box({
        children: [
          Button({ key: "native", plain: true, label: "All sessions", onPress: () => choose("native") }),
          Text({
            dimColor: true,
            wrap: "truncate-end",
            children:
              "  " +
              [results.length + " of " + sessions.length, "Up/Down select", "Enter resume", "Esc close"].join(
                " " + glyph.metaSeparator + " ",
              ),
          }),
        ],
      }),
    ],
  });
}
