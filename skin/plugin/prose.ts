// Render the supported Markdown blocks as terminal elements. Links, tables,
// task lists and nested structures stay with the host's Markdown renderer.
import type { ElementTable, RenderElement } from "claude-code";
import { Lexer, type Token, type Tokens } from "marked";
import { color, parseColor } from "../src/tokens/color.ts";
import { space } from "../src/tokens/space.ts";
import { kindOf } from "../src/features/syntax.ts";
import { colorOf, swatchInk } from "../src/features/swatch.ts";
import { wrapWords } from "../src/features/tidy/tools/layout.ts";
import { widthOf } from "../src/text/cells.ts";
import type { PluginOptions } from "../src/plugin/build.ts";

const hex = "#(?:[a-f\\d]{8}|[a-f\\d]{6}|[a-f\\d]{3,4})(?![\\w-])";
const rgb = "rgba?\\([\\d.,% /]{5,48}\\)";
const path = "(?:\\.\\.?/|~/|/)?(?:[\\w.@+-]+/)*[\\w@+-]+\\.[\\w.-]*[\\w-]";
const spans = new RegExp("(?<![\\w&#/])(?:" + hex + "|" + rgb + "|" + path + ")|(?<!\\S)\\([^()\\n]+\\)", "gi");
const whole = new RegExp("^(?:" + hex + "|" + rgb + ")$", "i");
const dark = parseColor(color.swatchDark)!;
const light = parseColor(color.swatchLight)!;
const kinds = {
  flag: color.inlineFlag,
  command: color.inlineCommand,
  function: color.codeFunction,
  type: color.codeType,
  constant: color.codeNumber,
};

// Match the native Flow icon tint while keeping Node's filesystem APIs out of hooks.
export function tint(hex: string, muted = false) {
  const channels = parseColor(hex);
  if (!channels) return hex;
  return (
    "#" +
    channels
      .map((c) => {
        const dim = Math.round(c * 0.85);
        return (muted ? Math.round(dim * 0.7 + 128 * 0.3 * 0.85) : dim).toString(16).padStart(2, "0");
      })
      .join("")
  );
}

export function prose(
  ui: ElementTable<"terminal">,
  text: string,
  first: boolean,
  opts: PluginOptions,
  width: number,
  fence: (token: Tokens.Code, index: number) => RenderElement,
): RenderElement {
  const { Box, Text, Markdown } = ui;
  const enabled = (key: string) => !opts.disabled.includes(key);
  const tiers = enabled("textTiers");
  const body = tiers ? color.textBody : "text";
  const bright = tiers ? color.textBright : "text";
  const dim = tiers ? color.textDim : "text";
  const map = opts.icons;
  function span(value: string, code: boolean): RenderElement | string {
    const rgb = enabled("colorSwatch") && whole.test(value) && (code || !/^#\d{3,4}$/.test(value)) && colorOf(value);
    if (rgb)
      return Text({
        backgroundColor: "rgb(" + rgb.join(",") + ")",
        color: swatchInk(rgb, dark, light) === dark ? color.swatchDark : color.swatchLight,
        children: " " + value + " ",
      });
    if (!code && value.startsWith("(")) return Text({ color: dim, italic: tiers, children: value });
    const name = value.split("/").pop()?.toLowerCase();
    const ext = name?.split(".").pop();
    const id =
      map &&
      name &&
      name.includes(".") &&
      !/\s/.test(value) &&
      (map.fileNames[name] ??
        (ext &&
          (value.includes("/") || (code && !["log", "env", "key", "config", "test"].includes(ext))) &&
          map.fileExtensions[ext]));
    const icon = enabled("flow") && id && map?.icons[id];
    if (icon)
      return Text({
        color: tint(icon[1], true),
        children: [Text({ color: tint(icon[1]), children: String.fromCodePoint(icon[0]) + "  " }), value],
      });
    if (!code) return value;
    const kind = enabled("codeKinds") && kindOf(value);
    if (kind === "command")
      return Text({
        color: kinds.command,
        children: value
          .split(/( +)/)
          .map((part) => (kindOf(part) === "flag" ? Text({ color: kinds.flag, children: part }) : part)),
      });
    return Text({ color: kind ? kinds[kind] : bright, children: value });
  }

  function inline(tokens: Token[], depth = 0): (RenderElement | string)[] {
    if (depth > 4) throw new Error("Nested formatting");
    const runs: (RenderElement | string)[] = [];
    for (const t of tokens) {
      if (t.type === "codespan") runs.push(span(t.text, true));
      else if (t.type === "br") runs.push("\n");
      else if (t.type === "escape") runs.push(t.text);
      else if (t.type === "strong" || t.type === "em" || t.type === "del") {
        runs.push(
          Text({
            bold: t.type === "strong",
            italic: t.type === "em",
            strikethrough: t.type === "del",
            color: t.type === "strong" ? bright : t.type === "em" ? dim : body,
            children: inline(t.tokens!, depth + 1),
          }),
        );
      } else if (t.type === "text" && !t.tokens) {
        const value: string = t.text;
        let end = 0;
        for (const m of value.matchAll(spans)) {
          runs.push(value.slice(end, m.index), span(m[0], false));
          end = m.index + m[0].length;
        }
        runs.push(value.slice(end));
      } else throw new Error("Use native inline markup");
    }
    return runs;
  }

  function paragraph(token: Tokens.Paragraph | Tokens.Heading, lead: boolean) {
    const lone = token.tokens.length === 1 ? token.tokens[0] : undefined;
    if (enabled("codePanel") && lone?.type === "codespan" && token.type === "paragraph")
      return Box({
        alignSelf: "flex-start",
        paddingX: space.codePanelPadX,
        backgroundColor: color.codePanel,
        children: Text({ children: span(lone.text, true) }),
      });
    const heading = token.type === "heading";
    const runs = inline(token.tokens);
    if (runs.every((r) => typeof r === "string")) {
      const lines = runs.join("").split("\n");
      return Box({
        flexDirection: "column",
        children: lines.map((line, i) =>
          Text({
            color: heading || (lead && !i) ? bright : body,
            bold: heading,
            children:
              enabled("hangingIndent") && width > 8 && widthOf(line) > width && !/  |\t/.test(line)
                ? wrapWords(line, width, 2).join("\n")
                : line,
          }),
        ),
      });
    }
    return Text({ color: heading || lead ? bright : body, bold: heading, children: runs });
  }

  if (text.length > 12000 || text.split("\n").length > 100) return Markdown({ text });
  const tokens = Lexer.lex(text);
  if (tokens.some((t) => t.type === "def") || Object.keys(tokens.links).length) return Markdown({ text });
  const children = tokens.map((t, index) => {
    try {
      switch (t.type) {
        case "space":
          return Box({ height: 1 });
        case "code":
          return fence(t as Tokens.Code, index);
        case "paragraph":
        case "heading":
          return paragraph(t as Tokens.Paragraph | Tokens.Heading, first && index === 0);
        case "blockquote": {
          const inner = t.tokens?.[0];
          if (t.tokens?.length === 1 && inner?.type === "paragraph")
            return Text({ color: dim, italic: tiers, children: inline(inner.tokens!) });
          break;
        }
        case "list": {
          const list = t as Tokens.List;
          if (list.loose || list.items.some((item) => item.task || item.tokens.length !== 1 || item.tokens[0]?.type !== "text"))
            break;
          return Box({
            flexDirection: "column",
            children: list.items.map((item, i) =>
              Box({
                children: [
                  Text({
                    color: !list.ordered && enabled("listMarker") ? color.listMarker : body,
                    children: list.ordered ? String(Number(list.start) + i) + ". " : "- ",
                  }),
                  Box({
                    flexShrink: 1,
                    children: Text({ color: body, children: inline((item.tokens[0] as Tokens.Text).tokens!) }),
                  }),
                ],
              }),
            ),
          });
        }
      }
    } catch {
      // Keep unsupported combinations together so links and their labels survive.
    }
    return Markdown({ text: t.raw });
  });
  return Box({ flexDirection: "column", children });
}
