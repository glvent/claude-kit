// Sent prompts: folding, attached images and the command name.
import type { RenderElement } from "claude-code";
import { cut, moreLines, unwrap } from "../../src/features/tidy/fold.ts";
import { keep } from "../../src/features/tidy/tools/layout.ts";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { space } from "../../src/tokens/space.ts";
import { taskRow } from "../activity/tasks.ts";
import { preview, rowKey, withoutImageLabels } from "../images.ts";
import { enabled, type On, type Shared } from "../shared.ts";

export function sentPrompts(on: On, s: Shared) {
  if (enabled("imageRow")) {
    on("session.append", { door: "prompt" }, async (_$, e, next) => {
      const result = await next(e);
      if (e.origin.kind === "composer" && result.message?.type === "user" && !result.message.isMeta) {
        const count = result.message.content.filter((block) => block.type === "image").length;
        if (count && result.uuid) keep(s.imageCounts, rowKey(result.uuid), count);
      }
      return result;
    });
  }
  if (enabled("tidyPrompts")) {
    on("command.run", { command: "fold-prompts" }, async ($, e) => {
      const arg = e.args.trim().toLowerCase();
      s.folded = arg === "all" || (arg !== "none" && !s.folded);
      s.promptOverrides.clear();
      $.ui.invalidate("ui.render");
      await $.store.set("isFoldedByDefault", s.folded).catch(() => undefined);
      return { text: s.folded ? "Long prompts are folded." : "Long prompts are unfolded.", isTextDisplayOnly: true };
    });
  }
  if (enabled("tidyPrompts") || enabled("header") || enabled("taskNotice") || enabled("tidyImages") || enabled("imageRow"))
    on("ui.render", { component: "UserMessage", surface: "terminal" }, ($, e, next) => {
      const { text, isExpanded, origin } = e.props;
      if (isExpanded) return next(e);
      const { Box, Text, Button, Image } = $.ui.resolve(e);
      if (enabled("taskNotice") && origin.kind === "task-notification" && e.props.task)
        return taskRow($.ui.resolve(e), text, e.props.task) ?? next(e);
      if (!["composer", "bridge"].includes(origin.kind)) return next(e);
      // A transient placeholder precedes the committed prompt on some turns.
      if (
        enabled("header") &&
        e.viewport?.isFullscreen &&
        e.props.onScreen !== undefined &&
        !e.requestId.startsWith("placeholder")
      ) {
        s.firstPrompt ??= e.requestId;
        if (s.firstPrompt === e.requestId) {
          const hidden = !e.props.onScreen || e.props.onScreen.first > 0;
          if (hidden !== s.away) {
            s.away = hidden;
            $.ui.invalidate("ui.render");
          }
        }
      }
      const countInRow = origin.kind === "composer" ? s.imageCounts.get(rowKey(e.requestId)) : undefined;
      const display = countInRow ? withoutImageLabels(text, countInRow) : text;
      const ids = [...new Set(Array.from(text.matchAll(/\[Image #(\d+)\]/g), (m) => m[1]!))];
      const refs = enabled("tidyImages") && origin.kind === "composer" && ids.every((id) => s.images.has(id)) ? ids : [];
      if (!display && text && (!refs.length || !enabled("tidyPrompts"))) return Box({});
      if (!enabled("tidyPrompts") || (ids.length && !refs.length && display === text))
        return next(display === text ? e : { ...e, props: { ...e.props, text: display } });
      const full = unwrap(display);
      const fold = cut(full, (e.viewport?.columns ?? 80) - 3);
      const expanded = s.promptOverrides.has(e.requestId) ? s.folded : !s.folded;
      const shown = expanded ? full : fold.text;
      const name = enabled("commandGold") && shown.match(/^\/[\w:-]+(?=\s|$)/)?.[0];
      const children: RenderElement[] = [];
      const count = Math.min(6, refs.length, Math.floor((e.viewport?.columns ?? 80) / 16));
      if (count)
        children.push(
          Box({
            children: refs.slice(0, count).map((id) =>
              Button({
                key: "img-" + id,
                plain: true,
                onPress: preview($, s.images.get(id)!, s),
                children: Image({
                  source: { file: s.images.get(id)!, format: "png" },
                  columns: 15,
                  rows: 5,
                  alt: display === text ? "[Image #" + id + "]" : "Preview " + id,
                }),
              }),
            ),
          }),
        );
      if (display || !count)
        children.push(
          Box({
            children: [
              Text({ color: color.foldDim, children: glyph.sentPrompt + " " }),
              Box({
                flexShrink: 1,
                children: Text({
                  children: name
                    ? [Text({ color: color.commandName, bold: true, children: name }), shown.slice(name.length)]
                    : shown,
                }),
              }),
            ],
          }),
        );
      if (fold.hidden)
        children.push(
          Button({
            key: "fold",
            plain: true,
            label: expanded ? glyph.promptOpen + " fold" : glyph.promptFolded + " " + moreLines(fold.hidden),
            onPress: () => {
              if (!s.promptOverrides.delete(e.requestId)) s.promptOverrides.add(e.requestId);
              $.ui.invalidate("ui.render");
            },
          }),
        );
      return Box({
        flexDirection: "column",
        paddingRight: space.promptPadX,
        paddingY: 1,
        marginTop: 1,
        backgroundColor: color.promptBackground,
        ...(fold.hidden && { key: "prompt", hover: { backgroundColor: color.promptBackgroundHover } }),
        children,
      });
    });
}
