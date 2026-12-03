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

export const patches = [slotAgentIcons, slotAgentSummary];

export const features: Feature[] = [
  { name: "agentIcons", patches: ["slotAgentIcons"], unique: true, slots: ["agent.icon"] },
  { name: "agentSummary", patches: ["slotAgentSummary"], unique: true, slots: ["agent.summary"] },
];
