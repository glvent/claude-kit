import type { ElementTable } from "claude-code";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { space } from "../../src/tokens/space.ts";
import { take, widthOf } from "../../src/text/cells.ts";

export interface Heading {
  directory: string;
  title: string;
  branch: string;
  agent?: string | null;
}

export function heading({ Text }: ElementTable<"terminal">, session: Heading, columns: number) {
  const crumb = " " + glyph.crumb + " ";
  const divider = " " + glyph.titleDivider + " " + glyph.gitBranch + " ";
  const dir = take(session.directory, Math.min(space.directoryMax, Math.floor(columns / 3)));
  const title = take((session.agent || session.title || "New chat").replace(/\s+/g, " ").trim(), space.titleMax);
  const room = columns - widthOf(dir + crumb + title + divider);
  const branch = room >= 4 && session.branch ? take(session.branch, room) : "";
  return Text({
    wrap: "truncate-end",
    children: [
      Text({ color: color.directory, children: dir }),
      Text({ dimColor: true, children: crumb }),
      Text({ color: color.title, bold: true, children: title }),
      ...(branch
        ? [Text({ color: color.branchDivider, children: divider }), Text({ color: color.branch, children: branch })]
        : []),
    ],
  });
}
