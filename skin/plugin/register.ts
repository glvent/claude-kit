// Claude Code loads this bundled entry in its function hook sandbox.
// Transcript summaries and rebuilds use the launcher's fixed Node helper.
import type { EngineInterface, Register, RenderElement, PromptDecoration, Timer } from "claude-code";
import type { PluginOptions } from "../src/plugin/build.ts";
import { hints, hintSeparator, strayHintSeparator } from "../src/plugin/native.ts";
import { compileRules, highlights, pairEdit } from "../src/plugin/input.ts";
import { duration } from "../src/features/tidy/duration.ts";
import { panel } from "./code.ts";
import { markdownOptions, prose } from "./prose.ts";
import { tint } from "./inline.ts";
import { color } from "../src/tokens/color.ts";
import { glyph } from "../src/tokens/glyph.ts";
import { space } from "../src/tokens/space.ts";
import { cut, moreLines, unwrap } from "../src/features/tidy/fold.ts";
import { QUIET } from "../src/features/tidy/commands.ts";
import { pictures, rowKey, viewer, withoutImageLabels, type Picture } from "./images.ts";
import { decodeBase64, pngSize } from "../src/features/tidy/images/png.ts";
import { tools } from "./tools.ts";
import { heading, type Heading } from "./header.ts";
import { iconOf, keep, labelOf, noticeOf } from "../src/features/tidy/tools/layout.ts";
import { picker, type Picker } from "./picker.ts";
import { choices, completion, replacement, suggestionRows, type Completions } from "./suggestions.ts";
import { withoutReload } from "./reload.ts";
import type { SavedHeading } from "./state.d.ts";

declare const __BRIDGE__: string[];
declare const __CONFIG__: string[];
declare const __OPTIONS__: PluginOptions;
const opts = __OPTIONS__;
const enabled = (key: string) => !opts.disabled.includes(key);
const rules = compileRules(opts.highlights);

function decorate(text: string): PromptDecoration[] {
  const runs = highlights(text, rules);
  const map = opts.icons;
  if (map && enabled("flowMentions"))
    for (const run of runs) {
      if (text[run.start] !== "@") continue;
      const name = text
        .slice(run.start + 1, run.end)
        .split("/")
        .pop()
        ?.toLowerCase();
      if (!name) continue;
      const id = map.fileNames[name] ?? map.fileExtensions[name.split(".").pop()!];
      const entry = id && map.icons[id];
      if (entry) run.color = tint(entry[1]);
    }
  const base: PromptDecoration[] = [];
  const backgroundColor = enabled("promptBar") ? color.promptBackground : undefined;
  if (text && backgroundColor) base.push({ start: 0, end: text.length, backgroundColor });
  return [...base, ...runs];
}

function modeIcon(mode: string): PromptDecoration[] {
  const icon = Object.hasOwn(glyph.mode, mode) ? glyph.mode[mode as keyof typeof glyph.mode] : undefined;
  return icon
    ? [
        {
          start: 0,
          end: 0,
          virtualText: icon + " ",
          color: color.promptChevron,
          ...(enabled("promptBar") && { backgroundColor: color.promptBackground }),
        },
      ]
    : [];
}

// Read only a PNG header, after the user clicks its chip. The terminal
// decodes the file itself. No image data enters the conversation.
function preview($: EngineInterface, path: string, select: (pic: Picture) => void) {
  return async () => {
    try {
      const file = path.startsWith("~/") ? (await $.env.get("HOME")) + path.slice(1) : path;
      const stat = await $.fs.stat(file, { resolve: true });
      if (stat.kind !== "file" || !stat.realPath?.toLowerCase().endsWith(".png")) throw new Error("Missing PNG");
      const header = await $.fs.read(stat.realPath, { as: "bytes", length: 24 });
      const size = pngSize(decodeBase64(header.base64));
      if (!size) throw new Error("Invalid PNG");
      select({ path: stat.realPath, ...size });
      await $.ui.open({ id: "skin-image", title: path.split("/").pop(), focus: true, placement: "full", closeOnEscape: true });
    } catch {
      $.ui.toast("Cannot preview this PNG.");
    }
  };
}

async function rebuild($: EngineInterface, session: Heading) {
  try {
    const id = await $.session.id();
    const built = await $.process.run([...__BRIDGE__, "reload", ...__CONFIG__, id], { timeoutMs: 8000 });
    if (built.exitCode === 0) {
      if (enabled("header"))
        await $.state
          .set({ plugin: "tweakcc-skin", key: "heading" }, { id, title: session.title, branch: session.branch })
          .catch(() => undefined);
      return true;
    }
  } catch {
    // A missing checkout or a timeout must leave the current plugin running.
  }
  $.ui.toast("Skin build failed. Keeping the previous skin.");
  return false;
}

// A plugin's own command.run never re-enters its hooks. Build before queuing
// the native reload, after the initiating command has returned.
async function reload($: EngineInterface, session: Heading) {
  if (!(await rebuild($, session))) return;
  $.clock.after(0, () => {
    void $.command.run({ command: "reload-plugins", args: "" }).catch((error: unknown) => {
      // A successful reload unloads this very worker and rejects pending calls.
      if (!String(error).includes("unloaded")) $.ui.toast("Could not reload plugins.");
    });
  });
}

export function register(on: Parameters<Register>[0]) {
  const session: Heading = { directory: "", title: "", branch: "" };
  let current: Picker | undefined;
  if (enabled("resume")) {
    on("command.run", { command: "resume" }, async ($, e, next) => {
      if (e.args.trim() || e.origin.kind !== "composer" || !e.presentation.isFullscreen || e.presentation.columns < 44)
        return next(e);
      let choice: unknown;
      try {
        const { transcriptPath } = await $.session.info();
        if (!transcriptPath) return next(e);
        const listing = await $.process.run([...__BRIDGE__, "recent", transcriptPath], { timeoutMs: 3000 });
        if (listing.exitCode !== 0) return next(e);
        const sessions: Picker["sessions"] = JSON.parse(listing.stdout);
        if (!sessions.length) return next(e);
        current = { sessions, query: "", now: await $.clock.now() };
        const result = await $.ui.open({
          id: "skin-resume",
          title: "Resume session",
          placement: "full",
          focus: true,
          closeOnEscape: true,
          holdToasts: true,
          wait: true,
        });
        if (!result.isPlaced) return next(e);
        choice = result.value;
        if (choice !== "native" && !sessions.some((s) => s.id === choice)) return { text: "", isTextDisplayOnly: true };
      } catch {
        return next(e);
      } finally {
        current = undefined;
      }
      // Let Claude do the actual swap, including its session checks and hooks.
      return next(typeof choice === "string" && choice !== "native" ? { ...e, args: choice } : e);
    });
    on("ui.render", { component: "Pane", requestId: "skin-resume", surface: "terminal" }, ($, e, next) => {
      const data = current;
      if (!data) return next(e);
      return picker(
        $.ui.resolve(e),
        data,
        e.props.bodyColumns,
        (value) => {
          data.query = value;
          $.ui.invalidate("ui.render");
        },
        (id) => {
          void $.ui.close({ id: "skin-resume", value: id });
        },
      );
    });
  }
  let menu: Completions | undefined;
  let shell = false;
  let hidden = false;
  let canSuggest = false;
  const suggest = enabled("suggestions");
  const dismiss = () => {
    const visible = menu?.visible;
    menu = undefined;
    return visible;
  };
  // Filtering a natively collapsed band also unbinds its reopen shortcut.
  // Toggle the rows while the band stays expanded, using an unbound chord.
  if (enabled("panelMarker")) {
    let available = false;
    on("ui.render", { component: "AbovePromptList", surface: "terminal" }, (_$, e, next) => {
      available = !!e.props.rows.length && !e.props.isCollapsed && !e.props.hasSurvey;
      if (!e.props.rows.length) hidden = false;
      if (!available || !hidden) return next(e);
      return next({ ...e, props: { ...e.props, rows: [] } });
    });
    on("ui.key", { component: "Prompt", key: "ctrl+x g" }, ($, e, next) => {
      if (!available) return next(e);
      dismiss();
      hidden = !hidden;
      $.ui.invalidate("ui.render");
      return {};
    });
  }
  let marker = false;
  if (suggest) {
    on("prompt.autocomplete", { token: /^(?:\/\/|@@)/ }, async ($, e, next) => {
      const current = completion(e, "typing");
      if (!current || shell || hidden || !canSuggest) return next(e);
      menu = current;
      const result = await next(e);
      if (menu !== current || result.suggestions.length) return result;
      current.items = await choices($, current).catch(() => []);
      current.empty = !current.items.length;
      if (menu === current) $.ui.invalidate("ui.render");
      return result;
    });
    on("ui.key", { component: "Prompt", key: "ctrl+x s" }, async ($, e, next) => {
      if (shell || hidden || !canSuggest) return next(e);
      const current = completion(await $.prompt.read(), "shortcut");
      if (!current) return next(e);
      menu = current;
      current.items = await choices($, current).catch(() => []);
      if (menu !== current || !current.items.length) return next(e);
      $.ui.invalidate("ui.render");
      return next({ ...e, action: "autocomplete:dismiss" });
    });
    on("ui.key", { component: "Prompt", key: ["up", "down", "tab", "return", "escape"] }, async ($, e, next) => {
      const current = menu;
      if (!current?.visible || e.ctrl || e.shift || e.meta || shell) return next(e);
      const box = await $.prompt.read();
      if (menu !== current || box.text !== current.box.text || box.cursor !== current.box.cursor) {
        if (menu === current && dismiss()) $.ui.invalidate("ui.render");
        return next(e);
      }
      if (current.empty && e.key !== "escape") return {};
      if (e.key === "up" || e.key === "down") {
        const n = current.items.length;
        current.index = (current.index + (e.key === "down" ? 1 : -1) + n) % n;
      } else {
        dismiss();
        if (e.key !== "escape") await $.prompt.fill(replacement(current, current.index));
      }
      $.ui.invalidate("ui.render");
      return {};
    });
  }
  if (enabled("commandLinks")) {
    on("ui.render", { component: "StatusLine", surface: "terminal" }, ($, e, next) => {
      const original = e.props.text;
      const text = e.props.isManaged ? original : withoutReload(original);
      const visible = text !== original;
      if (marker !== visible) {
        marker = visible;
        $.ui.invalidate("ui.render");
      }
      return visible ? next({ ...e, props: { ...e.props, text } }) : next(e);
    });
  }
  if (suggest || enabled("commandLinks")) {
    on("ui.render", { component: "AbovePrompt", surface: "terminal" }, ($, e, next) => {
      const { hasSurvey, isCollapsed, bodyColumns, maxRows, view } = e.props;
      canSuggest = !hasSurvey && !isCollapsed && !view?.agentId && !!e.viewport?.isFullscreen && bodyColumns >= 24 && maxRows > 0;
      if (!canSuggest || hidden) dismiss();
      const current = menu;
      if (current?.empty) {
        current.visible = true;
        return $.ui.resolve(e).Text({
          dimColor: true,
          wrap: "truncate-end",
          children: (current.files ? "  No matching files" : "  No matching commands") + " " + glyph.metaSeparator + " Esc close",
        });
      }
      if (current?.items.length) {
        current.visible = true;
        return suggestionRows($.ui.resolve(e), current, bodyColumns, maxRows, async (index) => {
          const box = await $.prompt.read();
          if (menu !== current || !dismiss()) return;
          $.ui.invalidate("ui.render");
          if (box.text === current.box.text && box.cursor === current.box.cursor)
            await $.prompt.fill(replacement(current, index));
        });
      }
      if (!marker || e.props.hasSurvey) return next(e);
      const { Button, Text } = $.ui.resolve(e);
      return Button({
        key: "reload",
        plain: true,
        children: Text({ color: color.commandName, children: "Reload skin" }),
        onPress: () => {
          if (enabled("quietReload")) void reload($, session);
          else void $.command.run({ command: "reload", args: "" }).catch(() => $.ui.toast("Could not run /reload."));
        },
      });
    });
  }
  if (enabled("quietReload")) {
    on("command.run", { command: "reload" }, async ($, e, next) => {
      if (e.args.trim()) return next(e);
      await reload($, session);
      return { text: "", isTextDisplayOnly: true };
    });
    on("command.run", { command: "reload-plugins" }, async ($, e, next) => {
      await rebuild($, session);
      return next(e);
    });
  }
  let mode = "";
  let pending: Timer | undefined;
  const paint = rules.length || enabled("promptBar") || enabled("modeIcon");
  if (enabled("modeIcon")) {
    on("state.set", { plugin: "engine", key: "mode" }, async ($, e, next) => {
      const result = await next(e);
      mode = typeof e.value === "string" ? e.value : "";
      pending?.cancel();
      const box = await $.prompt.read();
      if (box.text) await $.prompt.paint({ text: box.text, decorations: modeIcon(shell ? "" : mode) });
      return result;
    });
  }
  // Keep every other mod in the edit chain and preserve its cursor changes.
  if (opts.autoClose || paint || suggest)
    on("prompt.edit", async ($, e, next) => {
      if (dismiss()) $.ui.invalidate("ui.render");
      const pair = opts.autoClose && pairEdit(e);
      const result = await next(pair ? { ...e, inputText: pair.inputText, end: pair.end } : e);
      if (!pair && !paint) return result;
      // Virtual text returned by prompt.edit cannot be replaced on Shift+Tab.
      // Paint only the mode separately once the host has committed this edit.
      // The host rejects stale text, so a later edit always wins.
      if (enabled("modeIcon") && result.text !== e.text && mode) {
        pending?.cancel();
        const text = result.text;
        if (text)
          pending = $.clock.after(16, async () => {
            await $.prompt.paint({ text, decorations: modeIcon(shell ? "" : mode) });
          });
      }
      const matched =
        pair &&
        result.cursor === e.start + pair.inputText.length &&
        result.text === e.text.slice(0, e.start) + pair.inputText + e.text.slice(pair.end);
      return {
        ...result,
        cursor: result.cursor + (matched && pair ? pair.advance : 0),
        decorations: [...(result.decorations ?? []), ...decorate(result.text)],
      };
    });
  if (paint || suggest)
    on("prompt.change", async ($, e, next) => {
      if (dismiss()) $.ui.invalidate("ui.render");
      const result = await next(e);
      if (!paint) return result;
      pending?.cancel();
      await $.prompt.paint({ text: e.text, decorations: [...decorate(e.text), ...modeIcon(shell ? "" : mode)] });
      return result;
    });

  const open = new Set<string>();
  const promptOverrides = new Set<string>();
  let firstPrompt: string | undefined;
  let away = false;
  const images = new Map<string, string>();
  const imageCounts = new Map<string, number>();
  if (enabled("imageRow")) {
    on("session.append", { door: "prompt" }, async (_$, e, next) => {
      const result = await next(e);
      if (e.origin.kind === "composer" && result.message?.type === "user" && !result.message.isMeta) {
        const count = result.message.content.filter((block) => block.type === "image").length;
        if (count && result.uuid) keep(imageCounts, rowKey(result.uuid), count);
      }
      return result;
    });
  }
  let picture: Picture | undefined;
  if (enabled("header") || enabled("tidyImages") || enabled("imageRow")) {
    on("classic.SessionStart", async ($, e, next) => {
      const result = await next(e);
      if (e.source !== "compact") {
        images.clear();
        imageCounts.clear();
        picture = undefined;
        open.clear();
        promptOverrides.clear();
        firstPrompt = undefined;
        away = false;
        session.title = result.sessionTitle || e.session_title || "";
        $.ui.invalidate("ui.render");
      }
      return result;
    });
    on("classic.UserPromptSubmit", async ($, e, next) => {
      const result = await next(e);
      if (e.source && e.source !== "user") return result;
      const title = result.sessionTitle || e.session_title;
      if (title) session.title = title;
      // Inline thumbnails come only from attachments saved by Claude.
      if (enabled("tidyImages")) {
        for (const item of e.attachments ?? []) {
          const path = item.file_path;
          const id = path?.match(/\/images\/(\d+)\.png$/)?.[1];
          if (id && path && item.type === "image" && item.media_type === "image/png") keep(images, id, path);
        }
      }
      if (title || e.attachments?.length) $.ui.invalidate("ui.render");
      return result;
    });
  }
  if (enabled("header")) {
    on("command.run", { command: "rename" }, async ($, e, next) => {
      const result = await next(e);
      if (e.args.trim() && !e.args.startsWith("-")) {
        session.title = e.args.trim();
        $.ui.invalidate("ui.render");
      }
      return result;
    });
    on("turn.complete", async ($, e, next) => {
      const result = await next(e);
      const path = await $.session.cwd().catch(() => ".");
      const copy = await $.vcs.detect({ path }).catch(() => undefined);
      if (copy !== undefined) session.branch = copy?.branch ?? "";
      $.ui.invalidate("ui.render");
      return result;
    });
    // The terminal clips floating cells to the right edge near the prompt.
    // Reuse the empty mode slot while the first prompt is out of view.
    on("ui.render", { component: "SessionMode", surface: "terminal" }, ($, e, next) => {
      const columns = e.viewport?.columns ?? 0;
      if (
        !away ||
        !session.directory ||
        !e.viewport?.isFullscreen ||
        e.props.modes.length ||
        columns < 60 ||
        e.viewport.rows < space.headerMinRows
      )
        return next(e);
      return heading($.ui.resolve(e), session, Math.floor(columns / 2));
    });
  }
  if (enabled("header") || opts.hideLogo)
    on("ui.render", { component: "Welcome", surface: "terminal" }, async ($, e, next) => {
      if (!e.props.isLive) return next(e);
      const ui = $.ui.resolve(e);
      if (!enabled("header") || (e.viewport?.rows ?? 24) < space.headerMinRows) return ui.Box({});
      if (!session.directory) session.branch = (await $.env.get("TWEAKCC_SKIN_BRANCH")) || "";
      session.directory = e.props.cwd.split(/[\\/]/).pop() || e.props.cwd;
      session.agent = e.props.agent;
      return ui.Box({
        height: 1,
        // Fullscreen reserves one blank row above the welcome site.
        marginTop: e.viewport?.isFullscreen ? -1 : 0,
        paddingLeft: space.headerInset,
        children: heading(ui, session, (e.viewport?.columns ?? 80) - space.headerInset),
      });
    });
  if (enabled("placeholder"))
    on("ui.render", { component: "Placeholder", surface: "terminal" }, ($, e, next) =>
      next({ ...e, props: { ...e.props, text: "" } }),
    );
  on("ui.render", { component: "PromptHint", surface: "terminal" }, ($, e, next) => {
    shell = e.props.isShellMode === true;
    let hint = e.props.hint;
    // PromptHint flattens the icon/title or the accessible label into
    // a dot-separated segment. Leave all other footer text intact.
    if (enabled("artifactsPill"))
      hint = hint
        .split(hintSeparator)
        .filter((part) => !hints.artifacts.test(part))
        .join(hintSeparator);
    if (enabled("agentsHint")) hint = hint.replace(hints.agents, "");
    if (enabled("interruptHint")) hint = hint.replace(hints.interrupt, "");
    if (enabled("shellHint")) hint = hint.replace(hints.shell, "");
    if (enabled("modeLabel")) hint = hint.replace(hints.modeCycle, "").replace(hints.permissions, "");
    if (enabled("pasteHint")) hint = hint.replace(hints.paste, "");
    if (enabled("pastingHint")) hint = hint.replace(hints.pasting, "");
    if (enabled("footerRow"))
      hint = hint
        .split(hintSeparator)
        .filter((part) => part.trim())
        .join(" " + glyph.footerSeparator + " ");
    if (hint === e.props.hint) return next(e);
    hint = hint.trim().replace(strayHintSeparator, "");
    if (!hint) return $.ui.resolve(e).Box({});
    return next({ ...e, props: { ...e.props, hint } });
  });

  if (enabled("agentSummary") || enabled("agentRowHover") || enabled("agentIcons"))
    on("ui.render", { component: "AgentRow", surface: "terminal" }, async ($, e, next) => {
      const body = enabled("agentSummary") ? e.props.body?.replace(/\*\*|`/g, "") : e.props.body;
      const name = enabled("agentSummary") ? e.props.label.replace(/\*\*|`/g, "") : e.props.label;
      const label = enabled("agentIcons") && e.props.status === "completed" ? glyph.agentDone + " " + name : name;
      const row = await next(body === e.props.body && label === e.props.label ? e : { ...e, props: { ...e.props, body, label } });
      if (!enabled("agentRowHover") || e.props.isHidden) return row;
      return $.ui.resolve(e).Box({ key: "agent", width: "100%", hover: { backgroundColor: color.agentRowHover }, children: row });
    });
  if (enabled("slashName"))
    on("ui.render", { component: "CommandRow", surface: "terminal" }, ($, e) => {
      const { Text } = $.ui.resolve(e);
      return Text({ color: color.commandName, bold: true, children: "/" + e.props.name });
    });
  if (enabled("tidySpinner")) on("ui.render", { component: "Spinner", surface: "terminal" }, ($, e) => $.ui.resolve(e).Box({}));
  if (enabled("tidyDuration"))
    on("ui.render", { component: "TurnDuration", surface: "terminal" }, ($, e, next) => {
      if (e.props.isExpanded || e.props.waitingFor !== undefined) return next(e);
      const { Box, Text } = $.ui.resolve(e);
      return Box({
        marginTop: 1,
        paddingLeft: enabled("insetMessages") ? space.messageInset : 0,
        children: Text({ dimColor: true, children: glyph.thought + " Thought for " + duration(e.props.durationMs) }),
      });
    });
  if (enabled("commandOutput") || enabled("tidyCommands"))
    on("ui.render", { component: "CommandOutput", surface: "terminal" }, ($, e, next) => {
      if (e.props.isErrored || (!enabled("commandOutput") && !QUIET.has(e.props.command.replace(/^\//, "")))) return next(e);
      return $.ui.resolve(e).Box({});
    });

  const select = (pic: Picture) => {
    picture = pic;
  };
  if (enabled("tidyImages") || (opts.images && enabled("codePanel")))
    on("ui.render", { component: "Pane", surface: "terminal", requestId: "skin-image" }, ($, e, next) => {
      if (!picture) return next(e);
      return viewer($.ui.resolve(e), picture, e.props.bodyColumns, e.props.scroll.bodyRows);
    });
  let folded = opts.foldPrompts;
  const renderMarkdown = enabled("replyBullet") || enabled("insetMessages") || enabled("codePanel");
  let markdown = markdownOptions(opts, "dark");
  if (renderMarkdown)
    on("config.set", { key: "theme" }, async ($, e, next) => {
      const result = await next(e);
      if (typeof result.value === "string") {
        markdown = markdownOptions(opts, result.value);
        $.ui.invalidate("ui.render");
      }
      return result;
    });
  if (renderMarkdown || enabled("tidyPrompts") || enabled("modeIcon") || enabled("quietReload"))
    on("session.start", async ($, e, next) => {
      if (!e.isInteractive || e.surface !== "terminal") return next(e);
      if (renderMarkdown) {
        const theme = await $.settings.read({ key: "theme" }).catch(() => undefined);
        if (typeof theme === "string") markdown = markdownOptions(opts, theme);
      }
      if (enabled("modeIcon")) mode = (await $.state.get({ plugin: "engine", key: "mode" }).catch(() => undefined))?.value ?? "";
      const result = await next(e);
      if (enabled("header") && enabled("quietReload")) {
        const saved: SavedHeading | undefined = (
          await $.state.get({ plugin: "tweakcc-skin", key: "heading" }).catch(() => undefined)
        )?.value;
        if (saved && saved.id === (await $.session.id())) {
          session.title ||= saved.title;
          session.branch = saved.branch;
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
      folded = typeof stored === "boolean" ? stored : opts.foldPrompts;
      await $.command.register({
        name: "fold-prompts",
        description: "Fold or unfold long sent prompts",
        argumentHint: "[all|none]",
        isTerminalOnly: true,
      });
      $.ui.invalidate("ui.render");
      return result;
    });
  if (enabled("tidyPrompts")) {
    on("command.run", { command: "fold-prompts" }, async ($, e) => {
      const arg = e.args.trim().toLowerCase();
      folded = arg === "all" || (arg !== "none" && !folded);
      promptOverrides.clear();
      $.ui.invalidate("ui.render");
      await $.store.set("isFoldedByDefault", folded).catch(() => undefined);
      return { text: folded ? "Long prompts are folded." : "Long prompts are unfolded.", isTextDisplayOnly: true };
    });
  }
  if (enabled("tidyPrompts") || enabled("header") || enabled("taskNotice") || enabled("tidyImages") || enabled("imageRow"))
    on("ui.render", { component: "UserMessage", surface: "terminal" }, ($, e, next) => {
      const { text, isExpanded, origin } = e.props;
      if (isExpanded) return next(e);
      const { Box, Text, Button, Image } = $.ui.resolve(e);
      if (enabled("taskNotice") && origin.kind === "task-notification" && e.props.task) {
        const task = noticeOf(text, e.props.task);
        if (task.isBad || e.props.task.status !== "completed" || !task.label) return next(e);
        return Box({
          paddingLeft: enabled("insetMessages") ? space.messageInset : 0,
          children: Text({
            wrap: "truncate-end",
            children: [
              Text({ color: color.toolRail, children: glyph.railLast + glyph.railStem + " " }),
              Text({ color: color.toolIcon, children: iconOf(task.tag) }),
              Text({ color: color.toolLabel, children: labelOf(task.tag, task.label) }),
              Text({ color: color.toolNumber, children: "  " + task.tail }),
            ],
          }),
        });
      }
      if (!["composer", "bridge"].includes(origin.kind)) return next(e);
      // A transient placeholder precedes the committed prompt on some turns.
      if (
        enabled("header") &&
        e.viewport?.isFullscreen &&
        e.props.onScreen !== undefined &&
        !e.requestId.startsWith("placeholder")
      ) {
        firstPrompt ??= e.requestId;
        if (firstPrompt === e.requestId) {
          const hidden = !e.props.onScreen || e.props.onScreen.first > 0;
          if (hidden !== away) {
            away = hidden;
            $.ui.invalidate("ui.render");
          }
        }
      }
      const countInRow = origin.kind === "composer" ? imageCounts.get(rowKey(e.requestId)) : undefined;
      const display = countInRow ? withoutImageLabels(text, countInRow) : text;
      const ids = [...new Set(Array.from(text.matchAll(/\[Image #(\d+)\]/g), (m) => m[1]!))];
      const refs = enabled("tidyImages") && origin.kind === "composer" && ids.every((id) => images.has(id)) ? ids : [];
      if (!display && text && (!refs.length || !enabled("tidyPrompts"))) return Box({});
      if (!enabled("tidyPrompts") || (ids.length && !refs.length && display === text))
        return next(display === text ? e : { ...e, props: { ...e.props, text: display } });
      const full = unwrap(display);
      const fold = cut(full, (e.viewport?.columns ?? 80) - 3);
      const expanded = promptOverrides.has(e.requestId) ? folded : !folded;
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
                onPress: preview($, images.get(id)!, select),
                children: Image({
                  source: { file: images.get(id)!, format: "png" },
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
              if (!promptOverrides.delete(e.requestId)) promptOverrides.add(e.requestId);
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
                onPress: preview($, path, select),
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
              prose(ui, text, e.props.isFirstOfReply, markdown, (e.viewport?.columns ?? 80) - 6, (token, index, columns) => {
                const id = "fence:" + e.requestId + ":" + index;
                return panel(
                  ui,
                  token.text,
                  token.lang?.split(/\s/)[0] || "",
                  columns,
                  markdown,
                  open.has(id),
                  () => {
                    if (!open.delete(id)) open.add(id);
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
        markdown,
        open.has(id),
        () => {
          if (!open.delete(id)) open.add(id);
          $.ui.invalidate("ui.render");
        },
      );
    });
  if (enabled("tidyTools")) {
    const inset = enabled("insetMessages") ? space.messageInset : 0;
    const pages = new Map<string, number>();
    const hasBody = new Map<string, boolean>();
    on("ui.render", { component: "ToolProgress", surface: "terminal" }, ($, e, next) =>
      e.props.kind === "background_hint" ? next({ ...e, props: { ...e.props, hint: "" } }) : next(e),
    );
    on("ui.render", { component: "ToolUse", surface: "terminal" }, ($, e, next) => {
      const call = e.props;
      if (call.isExpanded || call.isErrored || call.isInterrupted || call.isRunning) return next(e);
      keep(hasBody, call.tool_use_id, call.output !== undefined);

      return tools($.ui.resolve(e), [call], e.requestId, e.viewport?.columns ?? 80, inset, open, pages, () =>
        $.ui.invalidate("ui.render"),
      );
    });
    on("ui.render", { component: "ToolResult", surface: "terminal" }, ($, e, next) =>
      e.props.isExpanded || e.props.isErrored || (open.has(e.props.tool_use_id) && !hasBody.get(e.props.tool_use_id))
        ? next(e)
        : $.ui.resolve(e).Box({}),
    );
    on("ui.render", { component: "ToolGroup", surface: "terminal" }, ($, e, next) => {
      const { calls, isActive, isExpanded } = e.props;
      if (
        !e.props.isCallsOnly ||
        isExpanded ||
        isActive ||
        !calls.length ||
        calls.some((c) => c.isRunning || c.isErrored || c.isInterrupted)
      )
        return next(e);
      return tools($.ui.resolve(e), calls, e.requestId, e.viewport?.columns ?? 80, inset, open, pages, () =>
        $.ui.invalidate("ui.render"),
      );
    });
  }
}
