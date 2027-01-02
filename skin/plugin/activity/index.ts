// Commands, tool calls and the spinner.
import { QUIET } from "../../src/features/tidy/commands.ts";
import { duration } from "../../src/features/tidy/duration.ts";
import { keep } from "../../src/features/tidy/tools/layout.ts";
import { color } from "../../src/tokens/color.ts";
import { glyph } from "../../src/tokens/glyph.ts";
import { space } from "../../src/tokens/space.ts";
import { enabled, type On, type Shared } from "../shared.ts";
import { tools } from "./tools.ts";

export function activity(on: On, s: Shared) {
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

      return tools($.ui.resolve(e), [call], e.requestId, e.viewport?.columns ?? 80, inset, s.open, pages, () =>
        $.ui.invalidate("ui.render"),
      );
    });
    on("ui.render", { component: "ToolResult", surface: "terminal" }, ($, e, next) =>
      e.props.isExpanded || e.props.isErrored || (s.open.has(e.props.tool_use_id) && !hasBody.get(e.props.tool_use_id))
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
      return tools($.ui.resolve(e), calls, e.requestId, e.viewport?.columns ?? 80, inset, s.open, pages, () =>
        $.ui.invalidate("ui.render"),
      );
    });
  }
}
