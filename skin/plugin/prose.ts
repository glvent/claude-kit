// Preserve Claude's Markdown renderer for rich content. Terminal Text runs
// give plain paragraphs, paths and swatches their individual skin colors.
import type { ElementTable, RenderElement } from "claude-code";
import { color, parseColor } from "../src/tokens/color.ts";
import { colorOf, swatchInk } from "../src/features/swatch.ts";
import type { PluginOptions } from "../src/plugin/build.ts";

const rich = /(?:^|\n)(?: {2}|[\t>#*+]|-{3,}|\d+\. )|[<>\[\]|*_~\\]|:\/\/|``/;
const spans =
  /`[^`\n]+`|(?<![\w&#/])#(?:[a-f\d]{8}|[a-f\d]{6}|[a-f\d]{3,4})(?![\w-])|(?:\.\.?\/|~\/|\/)?(?:[\w.@+-]+\/)+[\w@+-]+\.[\w.-]+/gi;
const hex = /^#(?:[a-f\d]{8}|[a-f\d]{6}|[a-f\d]{3,4})$/i;
const dark = parseColor(color.swatchDark)!;
const light = parseColor(color.swatchLight)!;

export function prose(ui: ElementTable<"terminal">, text: string, first: boolean, opts: PluginOptions): RenderElement {
  const { Box, Text, Markdown } = ui;
  const enabled = (key: string) => !opts.disabled.includes(key);
  if (
    rich.test(text) ||
    text.length > 5000 ||
    text.split("\n").length > 60 ||
    text.split("\n").some((line) => line.split("`").length % 2 === 0)
  )
    return Markdown({ text });
  const rows = text.split("\n").map((line, index) => {
    if (!line.trim()) return Box({ height: 1 });
    const list = line.startsWith("- ");
    const body = list ? line.slice(2) : line;
    const children: (string | RenderElement)[] = [];
    let end = 0;
    for (const match of body.matchAll(spans)) {
      const raw = match[0];
      const code = raw.startsWith("`");
      const value = code ? raw.slice(1, -1) : raw;
      children.push(body.slice(end, match.index));
      end = match.index + raw.length;
      const rgb = enabled("colorSwatch") && hex.test(value) && (code || !/^#\d{3,4}$/.test(value)) && colorOf(value);
      if (rgb) {
        children.push(
          Text({
            backgroundColor: "rgb(" + rgb.join(",") + ")",
            color: swatchInk(rgb, dark, light) === dark ? color.swatchDark : color.swatchLight,
            children: " " + value + " ",
          }),
        );
        continue;
      }
      const name = value.split("/").pop()?.toLowerCase();
      const map = opts.icons;
      const id = map && name && (map.fileNames[name] ?? (name.includes(".") && map.fileExtensions[name.split(".").pop()!]));
      const icon = enabled("flow") && id && map?.icons[id];
      if (icon) children.push(Text({ color: icon[1], children: String.fromCodePoint(icon[0]) + " " }));
      children.push(code ? Text({ color: color.textBright, backgroundColor: color.codePanel, children: value }) : value);
    }
    children.push(body.slice(end));
    const label = Text({
      color: enabled("textTiers") ? (first && !index ? color.textBright : color.textBody) : "text",
      children,
    });
    return list
      ? Box({
          children: [
            Text({ color: enabled("listMarker") ? color.listMarker : "text", children: line.slice(0, 2) }),
            Box({ flexShrink: 1, children: label }),
          ],
        })
      : label;
  });
  return Box({ flexDirection: "column", children: rows });
}
