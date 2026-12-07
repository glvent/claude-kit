// Notices and rows that the look hides: the effort notification, the
// collapsed plugin panel's marker row, the image row under a sent prompt, the
// token warning while auto-compact is on, the notices overlaid on the prompt,
// the "paste again to expand" hint, the "Pasting..." notice, and the session name's banner. Each becomes a `gate` slot; the
// bundle decides whether the stock element shows. The percentage the token
// warning drops moves into the status line JSON, a `logic` rewrite.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);
const quote = (name: string): string => name.replace(/\$/g, "\\$");

/**
 * `gate` slot `notice.effort`: the "effort: high, /effort" notification the
 * prompt posts when the effort level changes. Both posts of it, the one on a
 * model change and the one on `/effort`, go through the gate.
 */
export function slotEffortHint(src: string): string | null {
  if (src.includes('__claudeSkin.show("notice.effort")&&')) return src;
  const key = src.match(re(`(ID)="effort-level"`))?.[1];
  if (key === undefined) return null;
  const post = re(`ID\\(\\{key:${quote(key)},kind:"feedback",text:ID(?:\\?\\?ID)?,priority:"high",timeoutMs:1e4\\}\\)`, "g");
  let n = 0;
  const out = src.replace(post, (call) => (n++, `__claudeSkin.show("notice.effort")&&${call}`));
  if (n === 0) throw new Error("effort hint: notification not found");
  return out;
}

/**
 * `gate` slot `panel.marker`: the "plugin panel hidden" row a collapsed mod
 * panel leaves above the prompt. Hidden, it draws nothing; the shortcut still
 * reopens the panel.
 */
export function slotPanelMarker(src: string): string | null {
  if (src.includes('__claudeSkin.show("panel.marker")&&')) return src;
  const m = one(src, re(`(ID\\?)(ID\\(ID,\\{shortcut:ID,onExpand:\\(\\)=>ID\\(!1\\)\\}\\):)`), "panel marker");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}__claudeSkin.show("panel.marker")&&${m[2]}${src.slice(at + m[0].length)}`;
}

/**
 * `gate` slot `image.row`, ctx the component's props `{ imageId, addMargin,
 * startsUserTurn }`: the "[Image #N]" row under a sent prompt. The gate sits
 * before the component's first hook, so a hidden row runs no hooks at all.
 */
export function slotImageRow(src: string): string | null {
  if (src.includes('if(!__claudeSkin.show("image.row",')) return src;
  const m = one(
    src,
    re(`(function ID\\((ID)\\)\\{)(let ID=ID\\(\\d+\\),\\{imageId:ID,addMargin:ID,startsUserTurn:ID\\}=\\2,)`),
    "image row",
  );
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}if(!__claudeSkin.show("image.row",${m[2]}))return null;${m[3]}${src.slice(at + m[0].length)}`;
}

/**
 * `gate` slot `notice.compact`, ctx `{ autoCompact }`: the token warning
 * notification ("Context left until auto-compact"). `autoCompact` is the
 * setting the warning itself reads, so the bundle can tell the auto-compact
 * countdown from the red "Context low" warning.
 */
export function slotCompactNotice(src: string): string | null {
  if (src.includes('__claudeSkin.show("notice.compact",')) return src;
  const m = one(src, re(`if\\(([^()]*)\\)(ID\\(\\{key:"token-warning",)`), "compact notice");
  if (!m) return null;
  const on = src.match(re(`showAutoCompactWarning:ID\\?\\.enabled\\?\\?(ID)\\(\\)`))?.[1];
  if (on === undefined) throw new Error("compact notice: auto-compact check not found");
  const at = m.index as number;
  const gate = `if(${m[1]}&&__claudeSkin.show("notice.compact",{autoCompact:${on}()}))${m[2]}`;
  return src.slice(0, at) + gate + src.slice(at + m[0].length);
}

/**
 * `logic`: adds `auto_compact_left_percentage` to the status line JSON, the
 * number the token warning shows. The JSON builder has no app state, so the
 * window comes from the same settings resolver that app state reads. The
 * field is left out when auto-compact is off or the window is not set.
 */
export function logicCompactPercent(src: string): string | null {
  if (src.includes("auto_compact_left_percentage:")) return src;
  const out = one(src, re(`context_window:(ID)\\((ID),(ID)(?:,(ID))?\\),exceeds_200k_tokens:`), "compact percent");
  if (!out) return null;
  // 2.1.337: the builder passes the auto-compact window as a third argument
  // (undefined when auto-compact is off) and the helpers moved to another
  // module, so the field reuses the builder's own percentages.
  if (out[4] !== undefined) {
    const [, build, usage, size, window] = out;
    const field =
      `...(${window}!==void 0&&${usage}?{auto_compact_left_percentage:${build}(${usage},${size},${window}).remaining_percentage}:{}),`;
    const at = out.index as number;
    return src.slice(0, at) + field + src.slice(at);
  }
  const pick = (name: string, r: RegExp): string => {
    const hit = src.match(r)?.[1];
    if (hit === undefined) throw new Error(`compact percent: ${name} not found`);
    return hit;
  };
  const threshold = pick("threshold", re(`function (ID)\\(ID,ID\\)\\{return ID\\(ID\\(ID,ID\\),ID\\(ID,ID\\)\\)\\}`));
  const enabled = pick("enabled", re(`=(ID)\\(\\)\\?ID:void 0,\\{window:ID\\}=`));
  const windows = pick("windows", re(`function (ID)\\(\\)\\{let ID=\\{default:void 0,byModel:\\{\\}\\};for`));
  const info = pick("info", re(`function (ID)\\(ID,ID=ID\\(\\)\\)\\{let ID=ID\\(ID\\),ID=ID\\(ID,ID\\);return\\{model:`));
  const configured = pick("configured", re(`function (ID)\\(ID,ID\\)\\{return ID\\(ID,ID\\)\\.source!=="auto"\\}`));
  const tokens = pick("tokens", re(`function (ID)\\((ID)\\)\\{return (ID)\\(\\2\\)\\}function \\3\\(ID\\)\\{for\\(let ID=ID\\.length-1`));
  const scope = re(`(ID)=ID\\((ID)\\),(ID)=ID\\((ID),ID\\(\\)\\),ID=(?:ID\\(\\)\\?void 0:)?ID\\?\\?ID\\(ID\\.id\\)`).exec(src);
  if (!scope) throw new Error("compact percent: status JSON scope not found");
  const [, usage, messages, , model] = scope;
  const field =
    `...(()=>{let m=${info}(${model}),w=${windows}();if(!${usage}||!${enabled}()||!${configured}(m,w))return{};` +
    `let t=${threshold}(m,w);return{auto_compact_left_percentage:Math.max(0,Math.round((t-${tokens}(${messages}))/t*100))}})(),`;
  const at = out.index as number;
  return src.slice(0, at) + field + src.slice(at);
}

/**
 * `gate` slot `prompt.overlay`: the notices drawn over the prompt's top rule
 * (login, auto-update, API key status). Hidden, the prompt column draws none.
 */
export function slotPromptOverlay(src: string): string | null {
  if (src.includes('__claudeSkin.show("prompt.overlay")&&')) return src;
  // 2.1.335: marginTop is `n===0?-2:-n` and height is `!a&&!b?Math.max(1,n):0`.
  const m = one(src, re(`(ID=)(ID\\?ID\\(ID,\\{marginTop:(?:ID\\?-2:-1|ID===0\\?-2:-ID),height:(?:[^,]+|!ID&&!ID\\?Math\\.max\\(1,ID\\):0),children:ID\\(ID,\\{apiKeyVerification:)`), "prompt overlay");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}__claudeSkin.show("prompt.overlay")&&${m[2]}${src.slice(at + m[0].length)}`;
}

const PASTE = '__claudeSkin.show("paste.hint")&&';

/**
 * `gate` slot `paste.hint`: the dim "paste again to expand" hint after a
 * collapsed paste, in the footer row and the footer's notice picker. Hidden,
 * pasting again still expands. The prompt help row's copy is `slotPasteHelp`.
 */
export function slotPasteHint(src: string): string | null {
  if (src.includes(`if(${PASTE}`)) return src;
  const row = re(
    `if\\((!ID&&ID&&!ID)\\)(\\{let ID;if\\(ID\\[\\d+\\]===ID\\)ID=ID\\(ID,\\{dimColor:!0,children:"paste again to expand"\\},"expand-paste-hint"\\))`,
  );
  const picker = re(`if\\((ID\\.showExpandPaste)\\)return`);
  if (!row.test(src) && !picker.test(src)) return null;
  for (const [what, r] of [["footer row", row], ["picker", picker]] as const) {
    const n = src.match(new RegExp(r.source, "g"))?.length ?? 0;
    if (n !== 1) throw new Error(`paste hint: ${n} matches for the ${what}`);
  }
  return src.replace(row, (_, cond, body) => `if(${PASTE}${cond})${body}`).replace(picker, (_, cond) => `if(${PASTE}${cond})return`);
}

/** `gate` slot `paste.hint`, the prompt help row's "paste again to expand". */
export function slotPasteHelp(src: string): string | null {
  if (src.includes(`&&${PASTE}"paste again to expand"`)) return src;
  const m = one(src, /&&("paste again to expand")(?=[,\]])/, "paste help");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}&&${PASTE}${m[1]}${src.slice(at + m[0].length)}`;
}

const PASTING = '__claudeSkin.show("paste.pending")&&';

/**
 * `gate` slot `paste.pending`: the dim "Pasting..." notice while a paste, such
 * as an image, is read in, in the footer row and the footer's notice picker.
 * Hidden, the footer row shows nothing in its place while the paste lasts.
 */
export function slotPastingHint(src: string): string | null {
  if (src.includes(`if(${PASTING}`)) return src;
  const row = re(
    `if\\((!ID&&ID)\\)(\\{let ID;if\\(ID\\[\\d+\\]===ID\\)ID=ID\\(ID,\\{dimColor:!0,children:"Pasting[^"]*"\\},"pasting-message"\\))`,
  );
  const picker = re(`if\\((ID\\.isPasting)\\)return(?=\\s*ID\\("pasting",)`);
  if (!row.test(src) && !picker.test(src)) return null;
  for (const [what, r] of [["footer row", row], ["picker", picker]] as const) {
    const n = src.match(new RegExp(r.source, "g"))?.length ?? 0;
    if (n !== 1) throw new Error(`pasting hint: ${n} matches for the ${what}`);
  }
  return src
    .replace(row, (_, cond, body) => `if(${PASTING}${cond})${body}`)
    .replace(picker, (_, cond) => `if(${PASTING}${cond})return`);
}

/**
 * `gate` slot `session.banner`: the session name's banner over the prompt.
 * With a banner the prompt takes another branch, a rule with the name above
 * the input and a rule below it. Hidden, the banner only draws for --agent or
 * a subagent being viewed, as for a hidden session title.
 */
export function slotSessionBanner(src: string): string | null {
  if (src.includes('hideSessionTitle:!__claudeSkin.show("session.banner")||')) return src;
  const m = one(
    src,
    re(`(standaloneAgentContext:ID,remoteSessionName:ID,agent:ID,hideSessionTitle:)(ID\\?\\.hideSessionTitle)(?=\\}\\)\\))`),
    "session banner",
  );
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}!__claudeSkin.show("session.banner")||${m[2]}${src.slice(at + m[0].length)}`;
}

export const patches = [
  slotEffortHint,
  slotPanelMarker,
  slotImageRow,
  slotCompactNotice,
  logicCompactPercent,
  slotPromptOverlay,
  slotPasteHint,
  slotPasteHelp,
  slotPastingHint,
  slotSessionBanner,
];

export const features: Feature[] = [
  { name: "effortHint", patches: ["slotEffortHint"], unique: true, slots: ["notice.effort"] },
  { name: "panelMarker", patches: ["slotPanelMarker"], unique: true, slots: ["panel.marker"] },
  { name: "imageRow", patches: ["slotImageRow"], unique: true, slots: ["image.row"] },
  // The percentage the notice drops moves into the status line JSON.
  {
    name: "compactNotice",
    patches: ["slotCompactNotice", "logicCompactPercent"],
    unique: true,
    slots: ["notice.compact"],
  },
  { name: "promptOverlay", patches: ["slotPromptOverlay"], unique: true, slots: ["prompt.overlay"] },
  // Both modules gate the one hint, so they land together.
  { name: "pasteHint", patches: ["slotPasteHint", "slotPasteHelp"], unique: true, slots: ["paste.hint"] },
  { name: "pastingHint", patches: ["slotPastingHint"], unique: true, slots: ["paste.pending"] },
  { name: "sessionBanner", patches: ["slotSessionBanner"], unique: true, slots: ["session.banner"] },
];
