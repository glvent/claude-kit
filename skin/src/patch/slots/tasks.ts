// The row a finished background task leaves in the transcript: `Agent
// "Rebuild smart-select module" finished · 6m 42s`.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);
const quote = (name: string): string => name.replace(/\$/g, "\\$");

/**
 * `fill` slot `task.notice`, props `{ summary, color, duration, note }`: the
 * bullet row of a finished background task. `summary` is the notification's
 * text on one line, as in `Agent "Fix tests" finished`; `color` the theme key stock gives
 * its status (`success`, `error`, `warning` or `text`); `duration` the
 * formatted run time, or null; `note` the ` · delivered to Claude as …` text,
 * or null. Stock is the bullet with the summary and the dim duration and note.
 * Only the classic transcript draws it; the v2 rows and monitor events keep
 * their own.
 */
export function slotTaskNotice(src: string): string | null {
  if (src.includes('__claudeSkin.fill("task.notice",')) return src;
  const head = one(
    src,
    re(`function ID\\(ID\\)\\{let ID=ID\\(\\d+\\),\\{addMargin:ID,summary:(ID),monitorEvent:ID,status:ID,durationMs:(ID),taskDelivery:ID,`),
    "task notice",
  );
  if (!head) return null;
  const at = head.index as number;
  // The component runs to the first `}` that the next function follows.
  const close = src.slice(at).search(/\}(?=function )/);
  if (close < 0) throw new Error("task notice: end of component not found");
  const body = src.slice(at, at + close + 1);
  const [, summary, ms] = head as unknown as [string, string, string];
  const d = quote(ms);
  // Stock draws the summary cleaned of control characters, on one line.
  const sum = quote(summary);
  let shown = summary;
  const direct = body.match(re(`=(ID\\(ID\\()${sum}\\)\\)`));
  let clean = direct?.[1];
  if (clean === undefined) {
    // 2.1.335: it cleans `shown`, the summary or its truncation by `verbose||expanded`, bound to a local.
    // 2.1.337 truncates a copy with the turn-limit suffix trimmed: `ne=U||N?m:mh(H)`.
    const pick = body.match(re(`(ID)=ID\\|\\|ID\\?${sum}:ID\\(ID\\)`));
    const alias = pick && body.match(re(`(ID)=${quote(pick[1] as string)}(?=[,;])`))?.[1];
    const via = alias && body.match(re(`=(ID\\(ID\\()${quote(alias)}\\)\\)`));
    if (via) (clean = via[1]), (shown = alias as string);
  }
  if (clean === undefined) throw new Error("task notice: summary text not found");
  const format = body.match(re(`Number\\.isFinite\\(${d}\\)&&${d}>0\\?\` \\\\xB7 \\$\\{(ID)\\(${d}\\)\\}\`:null`))?.[1];
  if (format === undefined) throw new Error("task notice: duration not found");
  const note = body.match(re(`(ID)=(ID)===null\\?null:\` \\\\xB7 \\$\\{\\2\\}\``))?.[2];
  if (note === undefined) throw new Error("task notice: delivery note not found");
  const row = body.match(re(`(ID)=(ID\\(ID,\\{glyph:[^,]+,color:(ID),children:ID\\}\\))`));
  if (!row) throw new Error("task notice: bullet row not found");
  const [all, name, stock, tone] = row as unknown as [string, string, string, string];
  const props = `{summary:${clean}${shown})),color:${tone},duration:Number.isFinite(${ms})&&${ms}>0?${format}(${ms}):null,note:${note}}`;
  const next = body.replace(all, `${name}=__claudeSkin.fill("task.notice",${props},()=>${stock})`);
  return src.slice(0, at) + next + src.slice(at + body.length);
}

export const patches = [slotTaskNotice];

export const features: Feature[] = [
  {
    name: "taskNotice",
    patches: ["slotTaskNotice"],
    unique: true,
    slots: ["task.notice"],
    requires: ["host:react", "host:jsx", "host:ink"],
  },
];
