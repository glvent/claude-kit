import { decodeBase64, fitImage, pngSize } from "../src/features/tidy/images/png.ts";
import type { ElementTable, EngineInterface } from "claude-code";
import { color } from "../src/tokens/color.ts";
import { glyph } from "../src/tokens/glyph.ts";

// In 2.1.357 a rendered text block uses its message UUID with the last
// segment replaced by the block index. Never match by prompt text alone.
export function rowKey(id: string) {
  return id.replace(/-[0-9a-f]{12}$/i, "");
}

// Claude draws one immutable row per attachment. Remove only redundant
// labels at the edges of a confirmed image prompt, preserving prose that
// names an image and prompts with ambiguous or repeated references.
export function withoutImageLabels(text: string, count: number) {
  if (!count) return text;
  const labels = text.match(/\[Image #\d+\]/g);
  if (labels?.length !== count || new Set(labels).size !== count) return text;
  const parts = text.split(/(\[Image #\d+\])/);
  const prose = parts.filter((part, index) => index % 2 === 0 && part.trim());
  return prose.length > 1 ? text : (prose[0] ?? "").trim();
}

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

// Read only a PNG header, after the user clicks its chip. The terminal
// decodes the file itself. No image data enters the conversation.
export function preview($: EngineInterface, path: string, s: { picture?: Picture }) {
  return async () => {
    try {
      const file = path.startsWith("~/") ? (await $.env.get("HOME")) + path.slice(1) : path;
      const stat = await $.fs.stat(file, { resolve: true });
      if (stat.kind !== "file" || !stat.realPath?.toLowerCase().endsWith(".png")) throw new Error("Missing PNG");
      const header = await $.fs.read(stat.realPath, { as: "bytes", length: 24 });
      const size = pngSize(decodeBase64(header.base64));
      if (!size) throw new Error("Invalid PNG");
      s.picture = { path: stat.realPath, ...size };
      await $.ui.open({ id: "skin-image", title: path.split("/").pop(), focus: true, placement: "full", closeOnEscape: true });
    } catch {
      $.ui.toast("Cannot preview this PNG.");
    }
  };
}

export function viewer({ Box, Text, Image }: ElementTable<"terminal">, picture: Picture, columns: number, rows: number) {
  const { path, w, h } = picture;
  const size = fitImage(w, h, { maxColumns: columns, maxRows: rows - 1 });
  return Box({
    flexDirection: "column",
    alignItems: "center",
    children: [
      Text({ color: color.viewerHint, wrap: "truncate-middle", children: path + "  " + w + " " + glyph.times + " " + h }),
      Image({ source: { file: path, format: "png" }, ...size, alt: path.split("/").pop() || "PNG preview" }),
    ],
  });
}
