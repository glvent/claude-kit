// The header, the session picker, reload and the agents view.
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { space } from "../../src/tokens/space.ts";
import { enabled, opts, type On, type Shared } from "../shared.ts";
import { heading } from "./header.ts";
import { picker, type Picker } from "./picker.ts";
import { bridge, rebuild, reload } from "./reload.ts";

export function session(on: On, s: Shared) {
  let current: Picker | undefined;
  if (enabled("resume")) {
    on("command.run", { command: "resume" }, async ($, e, next) => {
      if (e.args.trim() || e.origin.kind !== "composer" || !e.presentation.isFullscreen || e.presentation.columns < 44)
        return next(e);
      let choice: unknown;
      try {
        const { transcriptPath } = await $.session.info();
        if (!transcriptPath) return next(e);
        const listing = await $.process.run([...bridge, "recent", transcriptPath], { timeoutMs: 3000 });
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
  if (enabled("quietReload")) {
    on("command.run", { command: "reload" }, async ($, e, next) => {
      if (e.args.trim()) return next(e);
      await reload($, s.session);
      return { text: "", isTextDisplayOnly: true };
    });
    on("command.run", { command: "reload-plugins" }, async ($, e, next) => {
      await rebuild($, s.session);
      return next(e);
    });
  }
  if (enabled("header")) {
    on("command.run", { command: "rename" }, async ($, e, next) => {
      const result = await next(e);
      if (e.args.trim() && !e.args.startsWith("-")) {
        s.session.title = e.args.trim();
        $.ui.invalidate("ui.render");
      }
      return result;
    });
    on("turn.complete", async ($, e, next) => {
      const result = await next(e);
      const path = await $.session.cwd().catch(() => ".");
      const copy = await $.vcs.detect({ path }).catch(() => undefined);
      if (copy !== undefined) s.session.branch = copy?.branch ?? "";
      $.ui.invalidate("ui.render");
      return result;
    });
    // The terminal clips floating cells to the right edge near the prompt.
    // Reuse the empty mode slot while the first prompt is out of view.
    on("ui.render", { component: "SessionMode", surface: "terminal" }, ($, e, next) => {
      const columns = e.viewport?.columns ?? 0;
      if (
        !s.away ||
        !s.session.directory ||
        !e.viewport?.isFullscreen ||
        e.props.modes.length ||
        columns < 60 ||
        e.viewport.rows < space.headerMinRows
      )
        return next(e);
      return heading($.ui.resolve(e), s.session, Math.floor(columns / 2));
    });
  }
  if (enabled("header") || opts.hideLogo)
    on("ui.render", { component: "Welcome", surface: "terminal" }, async ($, e, next) => {
      if (!e.props.isLive) return next(e);
      const ui = $.ui.resolve(e);
      if (!enabled("header") || (e.viewport?.rows ?? 24) < space.headerMinRows) return ui.Box({});
      if (!s.session.directory) s.session.branch = (await $.env.get("TWEAKCC_SKIN_BRANCH")) || "";
      s.session.directory = e.props.cwd.split(/[\\/]/).pop() || e.props.cwd;
      s.session.agent = e.props.agent;
      return ui.Box({
        height: 1,
        // Fullscreen reserves one blank row above the welcome site.
        marginTop: e.viewport?.isFullscreen ? -1 : 0,
        paddingLeft: space.headerInset,
        children: heading(ui, s.session, (e.viewport?.columns ?? 80) - space.headerInset),
      });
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
}
