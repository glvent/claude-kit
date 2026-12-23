// The agents view: the icons of finished sessions and of ones with unread
// output, and each row's summary of the session's last message.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/**
 * `value` slot `agent.icon`, ctx `{ kind: "done" | "unread" }`: the static
 * icon of a finished session and of one with unread output. Stock takes
 * frames 4 and 1 of the spinner, so a custom spinner changes them.
 */
export function slotAgentIcons(src: string): string | null {
  if (src.includes('__claudeSkin.value("agent.icon",')) return src;
  // 2.1.335 reads the frame through a helper, `M(THo(),4)`, not `oao()[4]`.
  const frame = (n: number): string => `(ID\\(\\)\\[${n}\\]|ID\\(ID\\(\\),${n}\\))`;
  const m = one(src, re(`function (ID)\\(\\)\\{return ${frame(4)}\\}function (ID)\\(\\)\\{return ${frame(1)}\\}`), "agent icons");
  if (!m) return null;
  const at = m.index as number;
  const [all, done, doneStock, unread, unreadStock] = m as unknown as [string, string, string, string, string];
  const icon = (fn: string, stock: string, kind: string): string =>
    `function ${fn}(){return __claudeSkin.value("agent.icon",${stock},{kind:"${kind}"})}`;
  return src.slice(0, at) + icon(done, doneStock, "done") + icon(unread, unreadStock, "unread") + src.slice(at + all.length);
}

/**
 * `value` slot `agent.summary`: a row's summary, the session's last message
 * as text with its tags dropped, before the whitespace is collapsed.
 */
export function slotAgentSummary(src: string): string | null {
  if (src.includes('__claudeSkin.value("agent.summary",')) return src;
  const m = one(src, re(`(function ID\\((ID)\\)\\{return )(ID\\(ID\\(\\2\\)\\)\\.replace\\(/<\\\\/\\?\\[\\\\w-\\]\\+>/g," "\\))`), "agent summary");
  if (!m) return null;
  const at = m.index as number;
  const [all, head, , text] = m;
  return `${src.slice(0, at)}${head}__claudeSkin.value("agent.summary",${text})${src.slice(at + all.length)}`;
}

/**
 * `value` slot `agent.hover`, ctx `{ row }`: the background of a hovered
 * clickable row, stock the theme's tint. `row` is true for a row of the agents
 * list, which marks itself with `agentRow`. `props` slot `agent.hover`, same
 * ctx: extra props for the row's box, stock `{}`.
 */
export function slotAgentHover(src: string): string | null {
  if (src.includes('__claudeSkin.value("agent.hover",')) return src;
  const head = one(src, re(`(hoverStyle:ID,onHoverChange:ID)(\\}=ID,)`), "hover props");
  const tint = one(src, re(`(ID=ID&&ID==="tint"\\?)(ID)(:void 0)`), "hover tint");
  const box = one(src, re(`(\\{ref:ID,flexDirection:"column",backgroundColor:ID,)(onClick:ID,onMouseEnter:)`), "hover box");
  if (!head || !tint || !box) return null;
  const ctx = "{row:__skinRow===!0}";
  const edits: [RegExpMatchArray, string][] = [
    [head, `${head[1]},agentRow:__skinRow${head[2]}`],
    [tint, `${tint[1]}__claudeSkin.value("agent.hover",${tint[2]},${ctx})${tint[3]}`],
    [box, `${box[1]}...__claudeSkin.props("agent.hover",{},${ctx}),${box[2]}`],
  ];
  let out = src;
  for (const [m, text] of edits.sort((a, b) => (b[0].index as number) - (a[0].index as number)))
    out = out.slice(0, m.index) + text + out.slice((m.index as number) + m[0].length);
  return out;
}

/** Marks the clickable rows of the agents list, in the module that draws the "main" row, for `agent.hover`. */
export function slotAgentRows(src: string): string | null {
  if (src.includes("{agentRow:!0,isFocused:")) return src;
  if (!src.includes('," main"]')) return null;
  const rows = new RegExp(re(`\\{isFocused:ID,styled:!1,onClick:ID,children:`).source, "g");
  if (!rows.test(src)) return null;
  return src.replace(rows, (m) => `{agentRow:!0,${m.slice(1)}`);
}

export const patches = [slotAgentIcons, slotAgentSummary, slotAgentHover, slotAgentRows];

export const features: Feature[] = [
  { name: "agentIcons", patches: ["slotAgentIcons"], unique: true, slots: ["agent.icon"] },
  { name: "agentSummary", patches: ["slotAgentSummary"], unique: true, slots: ["agent.summary"] },
  { name: "agentRowHover", patches: ["slotAgentHover", "slotAgentRows"], slots: ["agent.hover"] },
];
