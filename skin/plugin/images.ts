import { fitImage } from "../src/features/tidy/images/png.ts";
import type { ElementTable } from "claude-code";
import { color } from "../src/tokens/color.ts";

// Only explicit local PNG paths. A URL, a parent traversal, or an arbitrary
// string in a tool response must never cause a file read.
export function pictures(text: string) {
  const pattern = /(?<![\w.:/~/-])((?:~?\/|\.\/)?(?:[\w.@+-]+\/)*[\w@+-][\w.@+-]*\.png)(?![\w/?#-])/gi;
  return [...new Set(Array.from(text.matchAll(pattern), (m) => m[1]!))].filter((p) => !p.split("/").includes("..")).slice(0, 6);
}

export interface Picture {
  path: string;
  w: number;
  h: number;
}

export function viewer({ Box, Text, Image }: ElementTable<"terminal">, picture: Picture, columns: number, rows: number) {
  const { path, w, h } = picture;
  const size = fitImage(w, h, { maxColumns: columns, maxRows: rows - 1 });
  return Box({
    flexDirection: "column",
    alignItems: "center",
    children: [
      Text({ color: color.viewerHint, wrap: "truncate-middle", children: path + "  " + w + " × " + h }),
      Image({ source: { file: path, format: "png" }, ...size, alt: path.split("/").pop() || "PNG preview" }),
    ],
  });
}
