import { id, rewrite } from "../lib/rewrite.mjs";

export function hideEffortHint(src) {
  const key = src.match(new RegExp(`(${id})="effort-level"`))?.[1];
  if (!key) return null;
  const re = new RegExp(
    `${id}\\(\\{key:${key.replace(/\$/g, "\\$")},kind:"feedback",text:${id}(?:\\?\\?${id})?,priority:"high",timeoutMs:1e4\\}\\)`,
    "g",
  );
  return src.replace(re, "void 0");
}

// Only when auto-compact is on: with it off this is the red "Context low".
export const hideCompactNotice = (src) => {
  // 2.1.323 form, then the 2.1.332 form inside the notice's state hook.
  const autoCompactOn =
    src.match(new RegExp(`=${id}\\?${id}\\.enabled:(${id})\\(\\),${id};if\\(${id}\\[5\\]===`))?.[1] ??
    src.match(new RegExp(`showAutoCompactWarning:${id}\\?\\.enabled\\?\\?(${id})\\(\\)`))?.[1];
  const notice = new RegExp(`if\\(([^()]*)\\)(${id}\\(\\{key:"token-warning")`);
  if (src.includes("/*hide-compact-notice*/")) return src;
  if (!notice.test(src)) return null;
  if (!autoCompactOn) throw new Error("hideCompactNotice: auto-compact check not found");
  return src.replace(notice, (_, cond, call) => `/*hide-compact-notice*/if(${cond}&&!${autoCompactOn}())${call}`);
};

// Mirrors the notice's own math: the JSON builder has no app state, so the
// window comes from the same settings resolver that app state reads.
export const compactPercent = (src) => {
  const out = new RegExp(`context_window:(${id})\\((${id}),(${id})\\),exceeds_200k_tokens:`);
  if (src.includes("/*compact-percent*/")) return src;
  if (!out.test(src)) return null;
  const pick = (name, re) => {
    const hit = src.match(re)?.[1];
    if (!hit) throw new Error(`compactPercent: ${name} not found`);
    return hit;
  };
  const threshold = pick("threshold", new RegExp(`function (${id})\\(${id},${id}\\)\\{return ${id}\\(${id}\\(${id},${id}\\),${id}\\(${id},${id}\\)\\)\\}`));
  const enabled = pick("enabled", new RegExp(`=(${id})\\(\\)\\?${id}:void 0,\\{window:${id}\\}=`));
  const windows = pick("windows", new RegExp(`function (${id})\\(\\)\\{let ${id}=\\{default:void 0,byModel:\\{\\}\\};for`));
  const info = pick("info", new RegExp(`function (${id})\\(${id},${id}=${id}\\(\\)\\)\\{let ${id}=${id}\\(${id}\\),${id}=${id}\\(${id},${id}\\);return\\{model:`));
  const configured = pick("configured", new RegExp(`function (${id})\\(${id},${id}\\)\\{return ${id}\\(${id},${id}\\)\\.source!=="auto"\\}`));
  const tokens = pick("tokens", new RegExp(`function (${id})\\((${id})\\)\\{return (${id})\\(\\2\\)\\}function \\3\\(${id}\\)\\{for\\(let ${id}=${id}\\.length-1`));
  const scope = new RegExp(`(${id})=${id}\\((${id})\\),(${id})=${id}\\((${id}),${id}\\(\\)\\),${id}=(?:${id}\\(\\)\\?void 0:)?${id}\\?\\?${id}\\(${id}\\.id\\)`).exec(src);
  if (!scope) throw new Error("compactPercent: status JSON scope not found");
  const [, usage, messages, , model] = scope;
  return src.replace(out, (all) =>
    `/*compact-percent*/...(()=>{let m=${info}(${model}),w=${windows}();if(!${usage}||!${enabled}()||!${configured}(m,w))return{};let t=${threshold}(m,w);return{auto_compact_left_percentage:Math.max(0,Math.round((t-${tokens}(${messages}))/t*100))}})(),${all}`,
  );
};

// A collapsed plugin panel (the mod band above the prompt) leaves a dim
// "▸ plugin panel hidden · <shortcut> or click to show" row. Draw nothing
// instead; the shortcut still reopens the band.
export const hidePanelMarker = (src) =>
  rewrite(
    src,
    "/*hide-panel-marker*/",
    new RegExp(`(${id})\\?${id}\\(${id},\\{shortcut:${id},onExpand:\\(\\)=>${id}\\(!1\\)\\}\\):`),
    (_, collapsed) => `${collapsed}?null:`,
  );

// The row right above the prompt bar. With the prompt pinned to the bottom,
// the notices area (notifications such as "Image in clipboard · ctrl+v to
// paste", the auto-updater, "draft stashed", login and memory warnings) draws
// there as a one-row overlay. Draw nothing in it. The footer's copy of the
// notices area stays off in this layout, so these notices no longer show.
export const hidePromptOverlay = (src) =>
  rewrite(
    src,
    "/*hide-prompt-overlay*/",
    new RegExp(`(${id}=)(${id}\\?${id}\\(${id},\\{marginTop:${id}\\?-2:-1,height:[^,]+,children:${id}\\(${id},\\{apiKeyVerification:)`),
    (_, head, rest) => `${head}!1&&${rest}`,
  );

// The "⎿ [Image #N]" row under a sent prompt. The prompt text already shows
// "[Image #N]" inline, so the row only repeats it. The component returns
// before its hooks run, so the hook order stays fixed.
export const hideImageRow = (src) =>
  rewrite(
    src,
    "/*hide-image-row*/",
    new RegExp(`(function ${id}\\((${id})\\)\\{)(let ${id}=${id}\\(\\d+\\),\\{imageId:${id},addMargin:${id},startsUserTurn:${id}\\}=\\2,)`),
    (_, head, _arg, body) => `${head}return null;${body}`,
  );

// The dim "paste again to expand" hint after a collapsed paste. It shows in
// the footer row, the footer notice picker, and the prompt help row. Each
// site is turned off; pasting again still expands.
export const hidePasteHint = (src) => {
  const marker = "/*hide-paste-hint*/";
  if (src.includes(marker)) return src;
  let n = 0;
  const out = src
    // Footer row: if(!on&&shown&&!x){...children:"paste again to expand"},"expand-paste-hint")...}
    .replace(
      new RegExp(`if\\((!${id}&&${id}&&!${id})\\)(\\{let ${id};if\\(${id}\\[\\d+\\]===${id}\\)${id}=${id}\\(${id},\\{dimColor:!0,children:"paste again to expand"\\},"expand-paste-hint"\\))`),
      (_, cond, body) => (n++, `if(${marker}!1&&${cond})${body}`),
    )
    // Footer notice picker: if(h.showExpandPaste)return EP("expand-paste",...)
    .replace(new RegExp(`if\\((${id}\\.showExpandPaste)\\)return`), (_, cond) => (n++, `if(${marker}!1&&${cond})return`))
    // Prompt help row: ...&&"paste again to expand",
    .replace(/&&"paste again to expand"(?=[,\]])/, () => (n++, `&&${marker}null`));
  return n > 0 ? out : null;
};

// Moves the notices area under the prompt bar (the usage-limit block:
// "Usage limit reached · limit resets …", "Continuing automatically at … · Esc
// to cancel", "/usage-credits to continue now", and the other pinned notices
// such as failing transcript writes) to right above the prompt box. The footer
// stops drawing it, and the prompt stack draws it just before the editor, in
// both of the stack's layouts. Runs after agentPanelAbove, so it lands between
// the agent panel and the editor.
export const limitNoticeAbove = (src) => {
  const marker = "/*limit-notice-above*/";
  if (src.includes(marker)) return src;
  const esc = (name) => name.replace(/\$/g, "\\$");

  // Footer: `D$=e(HZ,{})` ... `VGe=r(ie,{children:[D$,e(sAe,{scope:J,transcript:z,`.
  const footer = new RegExp(
    `(=${id}\\(${id},\\{children:\\[)(${id}),(${id}\\(${id},\\{scope:${id},transcript:${id},turn:${id},chrome:${id},exitMessage:)`,
  );
  const f = src.match(footer);
  if (!f) return null;
  const notices = f[2];
  if (!new RegExp(`(?<![$\\w])${esc(notices)}=${id}\\(${id},\\{\\}\\)`).test(src))
    throw new Error("limitNoticeAbove: notices element anchor not found");

  // `const WX=!Xf&&v0` draws the editor before the footer, `const KGe=Xf&&v0` at the end.
  const pair = src.match(new RegExp(`const (${id})=!(${id})&&(${id})[,;][\\s\\S]{0,4000}?const (${id})=\\2&&\\3[,;]`));
  if (!pair) throw new Error("limitNoticeAbove: editor flag anchor not found");
  const [, before, flag, , after] = pair;

  const stack = new RegExp(
    `(${id}\\(${id},\\{ref:${id},gapRows:${id},isCovered:${id},isWorking:${id},children:\\[[^\\]]*?,)(${esc(before)},[^\\]]*?,)(${esc(after)}\\]\\}\\))`,
  );
  if (!stack.test(src)) throw new Error("limitNoticeAbove: prompt stack anchor not found");

  return src
    .replace(footer, (_, head, _n, rest) => `${head}${rest}`)
    .replace(stack, (_, head, mid, tail) => `${head}${marker}!${flag}&&${notices},${mid}${flag}&&${notices},${tail}`);
};
