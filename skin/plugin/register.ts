// Claude Code loads this bundled entry in its function hook sandbox.
// Each area registers its own hooks. What starts or resets a session is here.
import type { Register } from "claude-code";
import { keep } from "../src/features/tidy/tools/layout.ts";
import { activity } from "./activity/index.ts";
import { viewer } from "./images.ts";
import { prompt } from "./prompt/index.ts";
import { sentPrompts } from "./prompt/sent.ts";
import { markdownOptions } from "./reply/prose.ts";
import { reply } from "./reply/index.ts";
import { session } from "./session/index.ts";
import { enabled, opts, renderMarkdown, shared } from "./shared.ts";
import type { SavedHeading } from "./state.d.ts";

export function register(on: Parameters<Register>[0]) {
  const s = shared();
  session(on, s);
  prompt(on, s);
  sentPrompts(on, s);
  reply(on, s);
  activity(on, s);
  if (enabled("header") || enabled("tidyImages") || enabled("imageRow")) {
    on("classic.SessionStart", async ($, e, next) => {
      const result = await next(e);
      if (e.source !== "compact") {
        s.images.clear();
        s.imageCounts.clear();
        s.picture = undefined;
        s.open.clear();
        s.promptOverrides.clear();
        s.firstPrompt = undefined;
        s.away = false;
        s.session.title = result.sessionTitle || e.session_title || "";
        $.ui.invalidate("ui.render");
      }
      return result;
    });
    on("classic.UserPromptSubmit", async ($, e, next) => {
      const result = await next(e);
      if (e.source && e.source !== "user") return result;
      const title = result.sessionTitle || e.session_title;
      if (title) s.session.title = title;
      // Inline thumbnails come only from attachments saved by Claude.
      if (enabled("tidyImages")) {
        for (const item of e.attachments ?? []) {
          const path = item.file_path;
          const id = path?.match(/\/s.images\/(\d+)\.png$/)?.[1];
          if (id && path && item.type === "image" && item.media_type === "image/png") keep(s.images, id, path);
        }
      }
      if (title || e.attachments?.length) $.ui.invalidate("ui.render");
      return result;
    });
  }
  if (enabled("tidyImages") || (opts.images && enabled("codePanel")))
    on("ui.render", { component: "Pane", surface: "terminal", requestId: "skin-image" }, ($, e, next) => {
      if (!s.picture) return next(e);
      return viewer($.ui.resolve(e), s.picture, e.props.bodyColumns, e.props.scroll.bodyRows);
    });
  if (renderMarkdown || enabled("tidyPrompts") || enabled("modeIcon") || enabled("quietReload"))
    on("session.start", async ($, e, next) => {
      if (!e.isInteractive || e.surface !== "terminal") return next(e);
      if (renderMarkdown) {
        const theme = await $.settings.read({ key: "theme" }).catch(() => undefined);
        if (typeof theme === "string") s.markdown = markdownOptions(opts, theme);
      }
      if (enabled("modeIcon")) s.mode = (await $.state.get({ plugin: "engine", key: "mode" }).catch(() => undefined))?.value ?? "";
      const result = await next(e);
      if (enabled("header") && enabled("quietReload")) {
        const saved: SavedHeading | undefined = (
          await $.state.get({ plugin: "tweakcc-skin", key: "heading" }).catch(() => undefined)
        )?.value;
        if (saved && saved.id === (await $.session.id())) {
          s.session.title ||= saved.title;
          s.session.branch = saved.branch;
          $.ui.invalidate("ui.render");
        }
      }
      if (enabled("quietReload") && !(await $.command.list()).some((c) => c.name === "reload"))
        await $.command.register({
          name: "reload",
          description: "Rebuild the skin and reload plugins in this session",
          isTerminalOnly: true,
        });
      if (!enabled("tidyPrompts")) return result;
      const stored = await $.store.get("isFoldedByDefault").catch(() => undefined);
      s.folded = typeof stored === "boolean" ? stored : opts.foldPrompts;
      await $.command.register({
        name: "fold-prompts",
        description: "Fold or unfold long sent prompts",
        argumentHint: "[all|none]",
        isTerminalOnly: true,
      });
      $.ui.invalidate("ui.render");
      return result;
    });
}
