// This entry runs in Claude Code's function hook sandbox. It uses only
// declarative UI and edit hooks. All imports are bundled before launch.
import type { Register, RenderElement, ToolGroupCall } from "claude-code";
import type { PluginOptions } from "../src/plugin/build.ts";
import { compileRules, highlights, pairEdit } from "../src/plugin/input.ts";
import { duration } from "../src/features/tidy/duration.ts";
import { prose } from "./prose.ts";
import { color } from "../src/tokens/color.ts";
import { glyph } from "../src/tokens/glyph.ts";
import { space } from "../src/tokens/space.ts";
import { cut, moreLines, unwrap } from "../src/features/tidy/fold.ts";
import { QUIET } from "../src/features/tidy/commands.ts";
import { summarize, plural } from "../src/features/tidy/tools/summary.ts";
import { take } from "../src/text/cells.ts";

declare const __OPTIONS__: PluginOptions;
const opts = __OPTIONS__;
const enabled = (key: string) => !opts.disabled.includes(key);
const rules = compileRules(opts.highlights);

function decorate(text: string) {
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
      if (entry) run.color = entry[1];
    }
  return runs;
}

function toolLine(call: ToolGroupCall) {
  const { tag, label, stat } = summarize(call.tool, call.input, call.output, call.isErrored);
  const icon = glyph.tool[tag as keyof typeof glyph.tool] ?? glyph.toolOther;
  const counts = stat ? " +" + stat.added + " " + glyph.removed + stat.removed : "";
  return icon + " " + tag + " " + label.replace(/\s+/g, " ") + counts;
}

export function register(on: Parameters<Register>[0]) {
  // Keep every other mod in the edit chain and preserve its cursor changes.
  if (opts.autoClose || rules.length)
    on("prompt.edit", async ($, e, next) => {
      const pair = opts.autoClose && pairEdit(e);
      const result = await next(pair ? { ...e, inputText: pair.inputText, end: pair.end } : e);
      if (!pair && !rules.length) return result;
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
  if (rules.length)
    on("prompt.change", async ($, e, next) => {
      const result = await next(e);
      await $.prompt.paint({ text: e.text, decorations: decorate(e.text) });
      return result;
    });

  let firstTurn = true;
  if (enabled("header"))
    on("turn.complete", ($, e, next) => {
      if (firstTurn) {
        firstTurn = false;
        $.ui.invalidate("ui.render");
      }
      return next(e);
    });
  if (enabled("header") || opts.hideLogo)
    on("ui.render", { component: "Welcome", surface: "terminal" }, async ($, e, next) => {
      if (!e.props.isLive) return next(e);
      const { Box, Text } = $.ui.resolve(e);
      if (!enabled("header") || (e.viewport?.rows ?? 24) < space.headerMinRows) return Box({});
      const dir = e.props.cwd.split(/[\\/]/).pop() || e.props.cwd;
      const branch = await $.env.get("TWEAKCC_SKIN_BRANCH");
      const label = e.props.agent || ((await $.session.turns()) ? e.props.model || "Claude Code" : "New chat");
      return Box({
        paddingLeft: space.headerInset,
        children: [
          Text({ color: color.directory, children: take(dir, space.directoryMax) }),
          Text({ dimColor: true, children: " " + glyph.crumb + " " }),
          Text({ color: color.title, bold: true, children: take(label, space.titleMax) }),
          ...(branch
            ? [
                Text({ color: color.branchDivider, children: " " + glyph.titleDivider + " " + glyph.gitBranch + " " }),
                Text({ color: color.branch, wrap: "truncate-end", children: branch }),
              ]
            : []),
        ],
      });
    });
  if (enabled("placeholder"))
    on("ui.render", { component: "Placeholder", surface: "terminal" }, ($, e, next) =>
      next({ ...e, props: { ...e.props, text: "" } }),
    );
  on("ui.render", { component: "PromptHint", surface: "terminal" }, ($, e, next) => {
    let hint = e.props.hint;
    if (enabled("agentsHint")) hint = hint.replace(/(?: · )?← for agents/g, "");
    if (enabled("interruptHint")) hint = hint.replace(/esc to interrupt/gi, "");
    if (enabled("shellHint")) hint = hint.replace(/! for shell mode/gi, "");
    if (enabled("modeLabel")) hint = hint.replace(/\s*\(shift\+tab to cycle\)/gi, "").replace(/ permissions\b/g, "");
    if (hint === e.props.hint) return next(e);
    hint = hint.trim().replace(/^[·•] | [·•]$/g, "");
    if (!hint) return $.ui.resolve(e).Box({});
    if (enabled("footerRow")) hint = hint.replaceAll(" · ", " " + glyph.footerSeparator + " ");
    return next({ ...e, props: { ...e.props, hint } });
  });

  if (enabled("agentSummary") || enabled("agentRowHover"))
    on("ui.render", { component: "AgentRow", surface: "terminal" }, async ($, e, next) => {
      const body = enabled("agentSummary") ? e.props.body?.replace(/\*\*|`/g, "") : e.props.body;
      const row = await next(body === e.props.body ? e : { ...e, props: { ...e.props, body } });
      if (!enabled("agentRowHover") || e.props.isHidden) return row;
      return $.ui.resolve(e).Box({ width: "100%", hover: { backgroundColor: color.agentRowHover }, children: row });
    });
  if (enabled("slashName"))
    on("ui.render", { component: "CommandRow", surface: "terminal" }, ($, e) => {
      const { Text } = $.ui.resolve(e);
      return Text({
        wrap: "truncate-end",
        children: [
          Text({ color: color.commandName, bold: true, children: "/" + e.props.name }),
          Text({ dimColor: true, children: "  " + e.props.description }),
        ],
      });
    });
  if (enabled("tidySpinner")) on("ui.render", { component: "Spinner", surface: "terminal" }, ($, e) => $.ui.resolve(e).Box({}));
  if (enabled("tidyDuration"))
    on("ui.render", { component: "TurnDuration", surface: "terminal" }, ($, e, next) => {
      if (e.props.isExpanded || e.props.waitingFor !== undefined) return next(e);
      const { Box, Text } = $.ui.resolve(e);
      return Box({
        marginTop: 1,
        children: Text({ dimColor: true, children: glyph.thought + " Thought for " + duration(e.props.durationMs) }),
      });
    });
  if (enabled("commandOutput") || enabled("tidyCommands"))
    on("ui.render", { component: "CommandOutput", surface: "terminal" }, ($, e, next) => {
      if (e.props.isErrored || (!enabled("commandOutput") && !QUIET.has(e.props.command.replace(/^\//, "")))) return next(e);
      return $.ui.resolve(e).Box({});
    });

  // Each fold has an accessible path back to the unmodified engine drawing.
  const open = new Set<string>();
  if (enabled("tidyPrompts"))
    on("ui.render", { component: "UserMessage", surface: "terminal" }, ($, e, next) => {
      const { text, isExpanded, origin } = e.props;
      if (isExpanded || !["composer", "bridge"].includes(origin.kind) || /\[Image #\d+\]/.test(text)) return next(e);
      const { Box, Text, Button } = $.ui.resolve(e);
      const full = unwrap(text);
      const fold = cut(full, (e.viewport?.columns ?? 80) - 6);
      const expanded = open.has(e.requestId);
      const shown = expanded ? full : fold.text;
      const name = enabled("commandGold") && shown.match(/^\/[\w:-]+(?=\s|$)/)?.[0];
      const children: RenderElement[] = [
        Box({
          children: [
            Text({ color: color.sentPromptChevron, children: glyph.sentPrompt + " " }),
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
      ];
      if (fold.hidden)
        children.push(
          Button({
            key: "fold",
            plain: true,
            label: expanded ? glyph.promptOpen + " fold" : glyph.promptFolded + " " + moreLines(fold.hidden),
            onPress: () => {
              if (expanded) open.delete(e.requestId);
              else open.add(e.requestId);
              $.ui.invalidate("ui.render");
            },
          }),
        );
      return Box({
        flexDirection: "column",
        paddingX: space.promptPadX,
        paddingY: 1,
        marginTop: 1,
        backgroundColor: color.promptBackground,
        children,
      });
    });
  if (enabled("replyBullet") || enabled("insetMessages"))
    on("ui.render", { component: "AssistantMessage", surface: "terminal" }, ($, e, next) => {
      if (e.props.isSummary || /^(?: {0,3})(?:```|~~~)/m.test(e.props.text)) return next(e);
      const ui = $.ui.resolve(e);
      const { Box, Text } = ui;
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
            children: prose(ui, e.props.text, e.props.isFirstOfReply, opts),
          }),
        ],
      });
    });
  if (enabled("codePanel"))
    on("ui.render", { component: "CodeBlock", surface: "terminal" }, ($, e, next) => {
      if (!e.props.isClosed) return next(e);
      const { Box, Code } = $.ui.resolve(e);
      const { source, language } = e.props;
      return Box({
        paddingX: space.codePanelPadX,
        backgroundColor: color.codePanel,
        children: Code({ source, language, ...(source.split("\n").length >= space.codeNumberedLines && { startLine: 1 }) }),
      });
    });
  if (enabled("tidyTools")) {
    on("ui.render", { component: "ToolUse", surface: "terminal" }, async ($, e, next) => {
      const call = e.props;
      if (call.isExpanded || call.isErrored || call.isInterrupted || call.isRunning) return next(e);
      const { Box, Text, Button } = $.ui.resolve(e);
      const expanded = open.has(e.requestId);
      return Box({
        marginTop: 1,
        paddingLeft: space.messageInset,
        flexDirection: "column",
        children: [
          Button({
            key: "tool",
            plain: true,
            onPress: () => {
              if (expanded) open.delete(e.requestId);
              else open.add(e.requestId);
              $.ui.invalidate("ui.render");
            },
            children: Text({
              color: color.toolLabel,
              wrap: "truncate-end",
              children: (expanded ? glyph.runOpen : glyph.runFolded) + " " + toolLine(call),
            }),
          }),
          ...(expanded ? [await next(e)] : []),
        ],
      });
    });
    on("ui.render", { component: "ToolResult", surface: "terminal" }, ($, e, next) =>
      e.props.isExpanded || e.props.isErrored || open.has(e.props.tool_use_id) ? next(e) : $.ui.resolve(e).Box({}),
    );
    on("ui.render", { component: "ToolGroup", surface: "terminal" }, async ($, e, next) => {
      const { calls, isActive, isExpanded } = e.props;
      if (!e.props.isCallsOnly || isExpanded || isActive || calls.some((c) => c.isErrored || c.isInterrupted)) return next(e);
      const { Box, Button } = $.ui.resolve(e);
      const expanded = open.has(e.requestId);
      return Box({
        flexDirection: "column",
        paddingLeft: space.messageInset,
        marginTop: 1,
        children: [
          Button({
            key: "group",
            plain: true,
            label:
              (calls.length === 1 ? toolLine(calls[0]!) : glyph.toolRun + " " + plural(calls.length, "tool call")) +
              " " +
              (expanded ? glyph.runOpen : glyph.runFolded),
            onPress: () => {
              if (expanded) open.delete(e.requestId);
              else open.add(e.requestId);
              $.ui.invalidate("ui.render");
            },
          }),
          ...(expanded ? [await next({ ...e, props: { ...e.props, isExpanded: true } })] : []),
        ],
      });
    });
  }
}
