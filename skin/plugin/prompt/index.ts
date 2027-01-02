// The input box, its suggestions and the hints around it.
import type { Timer } from "claude-code";
import { hints, hintSeparator, strayHintSeparator } from "../../src/plugin/native.ts";
import { pairEdit } from "../../src/plugin/input.ts";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { enabled, opts, type On, type Shared } from "../shared.ts";
import { reload, withoutReload } from "../session/reload.ts";
import { decorate, modeIcon, rules } from "./paint.ts";
import { choices, completion, replacement, suggestionRows, type Completions } from "./suggestions.ts";

export function prompt(on: On, s: Shared) {
  let menu: Completions | undefined;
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
      if (!current || s.shell || hidden || !canSuggest) return next(e);
      menu = current;
      const result = await next(e);
      if (menu !== current || result.suggestions.length) return result;
      current.items = await choices($, current).catch(() => []);
      current.empty = !current.items.length;
      if (menu === current) $.ui.invalidate("ui.render");
      return result;
    });
    on("ui.key", { component: "Prompt", key: "ctrl+x s" }, async ($, e, next) => {
      if (s.shell || hidden || !canSuggest) return next(e);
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
      if (!current?.visible || e.ctrl || e.shift || e.meta || s.shell) return next(e);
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
          if (enabled("quietReload")) void reload($, s.session);
          else void $.command.run({ command: "reload", args: "" }).catch(() => $.ui.toast("Could not run /reload."));
        },
      });
    });
  }
  let pending: Timer | undefined;
  const paint = rules.length || enabled("promptBar") || enabled("modeIcon");
  if (enabled("modeIcon")) {
    on("state.set", { plugin: "engine", key: "mode" }, async ($, e, next) => {
      const result = await next(e);
      s.mode = typeof e.value === "string" ? e.value : "";
      pending?.cancel();
      const box = await $.prompt.read();
      if (box.text) await $.prompt.paint({ text: box.text, decorations: modeIcon(s.shell ? "" : s.mode) });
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
      if (enabled("modeIcon") && result.text !== e.text && s.mode) {
        pending?.cancel();
        const text = result.text;
        if (text)
          pending = $.clock.after(16, async () => {
            await $.prompt.paint({ text, decorations: modeIcon(s.shell ? "" : s.mode) });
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
      await $.prompt.paint({ text: e.text, decorations: [...decorate(e.text), ...modeIcon(s.shell ? "" : s.mode)] });
      return result;
    });
  if (enabled("placeholder"))
    on("ui.render", { component: "Placeholder", surface: "terminal" }, ($, e, next) =>
      next({ ...e, props: { ...e.props, text: "" } }),
    );
  on("ui.render", { component: "PromptHint", surface: "terminal" }, ($, e, next) => {
    s.shell = e.props.isShellMode === true;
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
}
