import { id, rewrite } from "../lib/rewrite.mjs";

// No prompt pointer: the filled bar marks the input, so the text starts at the
// bar's left padding. The screen-reader "$" prompt stays.
export const noPointer = (src) =>
  rewrite(
    src,
    "/*no-pointer*/",
    new RegExp(`(\\{children:"\\$\\\\xA0"\\}\\):${id}\\(${id},\\{children:\\[)${id}\\.pointer,"\\\\xA0"(\\]\\}\\))`),
    (_, head, tail) => `${head}${tail}`,
  );

// Filled prompt bar: no border, the theme's userMessageBackground behind the
// prompt (the same fill as sent messages), one blank filled row above and
// below. The bar has no margin of its own: the prompt column's stock
// marginTop:1 is the one unfilled row above it. Don't drop that margin: a
// one-row overlay sits in it, and without it the overlay covers the
// transcript's last row, which then never repaints (a stale "Thought for" line
// pinned above the prompt). A band drawn above the prompt sits right on the
// bar. The horizontal padding takes one column more than the input reserves,
// so the wrap width shrinks by 1 (promptWrap); otherwise unbroken text
// truncates with "…". The border regex also matches the stock top rule and the
// earlier boxed form, so a live binary converts in place.
//
// Since 2.1.332 the border style comes from a shared helper, and the bar is
// three siblings: an empty band above (the top rule), the input row, and an
// empty band below (the bottom rule). The helper's fill turns each band into
// one filled row; promptRow fills the input row between them.
export const promptBox = (src) => {
  const filled = '/*prompt-fill*/backgroundColor:"userMessageBackground",paddingX:1,paddingY:1';
  const margined = `${filled},marginTop:1`;
  const border = /(?:\/\*prompt-box\*\/borderStyle:"single",paddingLeft:1|borderStyle:(?:undefined|"round"|"single"),borderLeft:!1,borderRight:!1,borderBottom:![01])/;
  const band = '/*prompt-fill*/backgroundColor:"userMessageBackground",paddingX:1,minHeight:1';
  const helper = new RegExp(`(return\\{borderColor:${id}\\(${id}\\),)(?:${border.source}|${filled.replace(/[*/]/g, "\\$&")})\\}`);
  if (src.includes(band)) return src;
  if (helper.test(src)) return src.replace(helper, (_, head) => `${head}${band}}`);
  // A binary with the earlier fill, which had its own margin.
  if (src.includes(margined)) return src.replace(margined, filled);
  if (src.includes(filled)) return src;
  if (!border.test(src)) return null;
  return src.replace(border, filled);
};

// The input's wrap width, one column narrower for the bar's padding. Since
// 2.1.323 it sits in a different module from the border style. A binary
// patched before the marker existed already has the "-1" form.
export const promptWrap = (src) => {
  const done = new RegExp(`=${id}\\?Math\\.max\\(${id},${id}-${id}-1\\):${id}-${id}-1(?=,${id}=${id}\\(\\)\\?Math\\.max\\()`);
  if (!src.includes("/*prompt-wrap*/") && done.test(src)) return src;
  return rewrite(
    src,
    "/*prompt-wrap*/",
    new RegExp(`=(${id})\\?Math\\.max\\((${id}),(${id})-(${id})\\):(${id})-(${id})(?=,${id}=${id}\\(\\)\\?Math\\.max\\()`),
    (_, c, min, a, b, x, y) => `=${c}?Math.max(${min},${a}-${b}-1):${x}-${y}-1`,
  );
};

export const slimPlaceholder = (src) =>
  rewrite(
    src,
    "/*slim-placeholder*/",
    new RegExp(`return\`Try "\\$\\{${id}\\[\\(${id}>>>8\\)%${id}\\.length\\]\\}"\``),
    () => 'return""',
  );

// The 2.1.332 input row, filled to match the bands around it, with the bar's
// horizontal padding. Fullscreen (the flag the wrap width already tests) keeps
// its stock rules and gets no fill. The padding takes two columns, so the
// non-fullscreen wrap width drops one more than promptWrap's "-1". Runs after
// modeIcon, whose wrap anchor expects "-1".
export const promptRow = (src) => {
  const wrap = new RegExp(`(\\/\\*prompt-wrap\\*\\/=\\(?(${id})\\?Math\\.max\\(${id},${id}-${id}-1\\):${id}-${id})-1(?=[),])`);
  const row = new RegExp(`(\\?${id}\\(${id},\\{width:${id}-1,flexShrink:0\\}\\):${id},[^;]*;else ${id}=${id}\\[\\d+\\];let ${id};if\\([^)]*\\)${id}=${id}\\(${id},\\{)(flexDirection:"row",width:"100%",children:\\[)`);
  if (src.includes("/*prompt-row*/")) return src;
  if (!row.test(src)) return null;
  const flag = src.match(wrap)?.[2];
  if (!flag) throw new Error("promptRow: wrap anchor not found");
  return src
    .replace(wrap, (_, head) => `${head}-2`)
    .replace(row, (_, head, tail) => `${head}/*prompt-row*/...(${flag}?{}:{backgroundColor:"userMessageBackground",paddingX:1}),${tail}`);
};

// A session's name draws no banner over the prompt. With a banner, the prompt
// takes a separate branch: a rule with the name above the input and a rule
// below it, in place of the filled bar. The header already shows the name. A
// banner for --agent, or for a subagent being viewed, still draws.
export const noSessionBanner = (src) =>
  rewrite(
    src,
    "/*no-session-banner*/",
    new RegExp(`(standaloneAgentContext:${id},remoteSessionName:${id},agent:${id},)hideSessionTitle:${id}\\?\\.hideSessionTitle(?=\\}\\)\\))`),
    (_, head) => `${head}hideSessionTitle:!0`,
  );

// The "⎿ Queued · ctrl+enter to send now" line under a queued prompt, filled
// with #262626.
export const queuedLineFill = (src) =>
  rewrite(
    src,
    "/*queued-line-fill*/",
    new RegExp(`(${id}\\(${id},\\{)(paddingLeft:${id},marginTop:${id},height:1,overflow:"hidden",children:${id}\\}\\))`),
    (_, head, rest) => `${head}backgroundColor:"#262626",${rest}`,
  );
