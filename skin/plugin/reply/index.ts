// Claude's replies: bullets, prose and code.
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { space } from "../../src/tokens/space.ts";
import { pictures, preview } from "../images.ts";
import { enabled, opts, renderMarkdown, type On, type Shared } from "../shared.ts";
import { panel } from "./code.ts";
import { markdownOptions, prose } from "./prose.ts";

export function reply(on: On, s: Shared) {
  if (renderMarkdown)
    on("config.set", { key: "theme" }, async ($, e, next) => {
      const result = await next(e);
      if (typeof result.value === "string") {
        s.markdown = markdownOptions(opts, result.value);
        $.ui.invalidate("ui.render");
      }
      return result;
    });
  if (enabled("replyBullet") || enabled("insetMessages"))
    on("ui.render", { component: "AssistantMessage", surface: "terminal" }, ($, e, next) => {
      const text = e.props.text;
      const fences = text.match(/^ {0,3}(?:```|~~~)/gm);
      if (e.props.isSummary || (fences && (fences.length % 2 || !enabled("codePanel") || text.length > 48000))) return next(e);
      const ui = $.ui.resolve(e);
      const { Box, Text } = ui;
      const chips =
        opts.images && enabled("codePanel")
          ? pictures(text).map((path, i) =>
              ui.Button({
                key: "picture-" + i,
                plain: true,
                onPress: preview($, path, s),
                children: Text({ color: color.thumbBorder, children: "[" + path.split("/").pop() + "]" }),
              }),
            )
          : [];
      const lead = enabled("replyBullet") && e.props.isFirstOfReply;
      return Box({
        marginTop: e.props.isFirstOfReply ? 1 : 0,
        paddingLeft: enabled("insetMessages") ? space.messageInset : 0,
        children: [
          Text({ color: color.replyBullet, children: lead ? glyph.replyBullet + " " : "  " }),
          Box({
            flexGrow: 1,
            flexShrink: 1,
            flexDirection: "column",
            children: [
              prose(ui, text, e.props.isFirstOfReply, s.markdown, (e.viewport?.columns ?? 80) - 6, (token, index, columns) => {
                const id = "fence:" + e.requestId + ":" + index;
                return panel(
                  ui,
                  token.text,
                  token.lang?.split(/\s/)[0] || "",
                  columns,
                  s.markdown,
                  s.open.has(id),
                  () => {
                    if (!s.open.delete(id)) s.open.add(id);
                    $.ui.invalidate("ui.render");
                  },
                  "code-fold-" + index,
                );
              }),
              ...chips,
            ],
          }),
        ],
      });
    });
  if (enabled("codePanel"))
    on("ui.render", { component: "CodeBlock", surface: "terminal" }, ($, e, next) => {
      if (!e.props.isClosed || e.props.source.length > 48000) return next(e);
      const id = "code:" + e.requestId;
      return panel(
        $.ui.resolve(e),
        e.props.source,
        e.props.language,
        (e.viewport?.columns ?? 80) - 6,
        s.markdown,
        s.open.has(id),
        () => {
          if (!s.open.delete(id)) s.open.add(id);
          $.ui.invalidate("ui.render");
        },
      );
    });
}
