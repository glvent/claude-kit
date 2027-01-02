import type { ElementTable, EngineInterface, PromptBox } from "claude-code";
import { take, widthOf } from "../../src/text/cells.ts";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { space } from "../../src/tokens/space.ts";

interface Choice {
  label: string;
  detail: string;
  insert: string;
}

export interface Completions {
  box: PromptBox;
  start: number;
  files: boolean;
  directory: string;
  query: string;
  items: Choice[];
  index: number;
  visible: boolean;
  empty?: boolean;
}

// A single prefix belongs to Claude until Ctrl+X S expands it. The double
// prefix has no native matches and can stay in the editor during filtering.
export function completion(box: PromptBox, source: "typing" | "shortcut"): Completions | undefined {
  const { text, cursor } = box;
  if (/\S/.test(text[cursor] ?? "") || /[\r\n]/.test(text)) return;
  const token = text.slice(0, cursor).match(/(?:^|\s)(\S+)$/u)?.[1];
  if (!token) return;
  const start = cursor - token.length;
  const files = token.startsWith("@");
  const prefix = files ? "@" : "/";
  if (!token.startsWith(prefix) || (!files && start !== 0)) return;
  const doubled = token.startsWith(prefix + prefix);
  if (doubled !== (source === "typing")) return;
  const value = token.slice(doubled ? 2 : 1);
  if (files ? /^(?:\/|@)|[\\"]|(?:^|\/)\.\.(?:\/|$)/.test(value) : !/^[\p{L}\p{N}_:.-]*$/u.test(value)) return;
  const directory = value.slice(0, value.lastIndexOf("/") + 1);
  const query = value.slice(directory.length).toLowerCase();
  return { box: { text, cursor }, start, files, directory, query, items: [], index: 0, visible: false };
}

// Read only the directory named in the token. No recursive project scan,
// shell commands, file contents or saved list of the user's files.
export async function choices($: EngineInterface, menu: Completions) {
  const { files, directory, query } = menu;
  const items: Choice[] = [];
  if (files) {
    const entries = await $.fs.list(directory || ".");
    for (const entry of entries) {
      if (entry.kind === "other" || entry.isLink || /[\x00-\x1f\x7f-\x9f"\\]/u.test(entry.name)) continue;
      if (entry.name.startsWith(".") && !query.startsWith(".")) continue;
      const label = entry.name + (entry.kind === "dir" ? "/" : "");
      const path = directory + label;
      const insert = /\s/u.test(path) ? '@"' + path + '"' : "@" + path;
      items.push({ label, detail: "", insert: insert + (entry.kind === "dir" ? "" : " ") });
    }
  } else {
    for (const c of await $.command.list()) {
      if (c.name.startsWith("__") || c.description.startsWith("(removed)") || /[\s\x00-\x1f\x7f-\x9f]/u.test(c.name)) continue;
      items.push({ label: "/" + c.name, detail: c.description.replace(/\s+/gu, " ").trim(), insert: "/" + c.name + " " });
    }
  }
  const matches = items.flatMap((item) => {
    const name = item.label.slice(files ? 0 : 1).toLowerCase();
    const position = name.indexOf(query);
    if (position < 0 && !item.detail.toLowerCase().includes(query)) return [];
    return [{ item, rank: name === query ? 0 : position === 0 ? 1 : position > 0 ? 2 : 3 }];
  });
  matches.sort((a, b) => a.rank - b.rank || a.item.label.localeCompare(b.item.label));
  return matches.map(({ item }) => item);
}

export function replacement(menu: Completions, index: number) {
  const { text, cursor } = menu.box;
  const insert = menu.items[index]!.insert;
  const prefix = text.slice(0, menu.start) + (text[cursor] ? insert.trimEnd() : insert);
  return { text: prefix + text.slice(cursor), cursor: prefix.length };
}

function clip(text: string, width: number) {
  return widthOf(text) <= width ? text : take(text, width - 1) + glyph.ellipsis;
}

export function suggestionRows(
  { Box, Button, Text }: ElementTable<"terminal">,
  menu: Completions,
  columns: number,
  rows: number,
  choose: (index: number) => void,
) {
  const count = Math.min(rows, space.suggestionRows, menu.items.length);
  const start = Math.max(0, Math.min(menu.index - Math.floor(count / 2), menu.items.length - count));
  const window = menu.items.slice(start, start + count);
  const width = columns - 4;
  const names = menu.files ? width : Math.min(Math.floor(width / 2), Math.max(...window.map((item) => widthOf(item.label))));
  return Box({
    flexDirection: "column",
    children: window.map((item, i) => {
      const index = start + i;
      const selected = index === menu.index;
      const label = clip(item.label, names);
      return Button({
        key: "suggestion-" + index,
        plain: true,
        onPress: () => choose(index),
        children: Box({
          height: 1,
          width: columns - 1,
          backgroundColor: selected ? color.promptBackground : undefined,
          children: [
            Text({ children: selected ? " " + glyph.prompt + " " : "   " }),
            Text({ color: menu.files ? color.fileMention : color.commandName, bold: selected, children: label }),
            ...(menu.files
              ? []
              : [
                  Text({
                    dimColor: true,
                    wrap: "truncate-end",
                    children: " ".repeat(names - widthOf(label) + 2) + clip(item.detail, width - names - 2),
                  }),
                ]),
          ],
        }),
      });
    }),
  });
}
