import { id, rewrite } from "../lib/rewrite.mjs";

export function flushLeftFooterRow(src) {
  if (!src.includes(".FooterHintLine,{exitMessage:")) return null;
  // oneRowFooter consumes the flush-left marker when it rewrites this box.
  if (src.includes("/*flush-left-footer*/") || src.includes("/*one-row-footer*/")) return src;
  const jsx = src.match(new RegExp(`(${id})\\(${id}\\.FooterHintLine,\\{exitMessage:`))?.[1];
  const row = src.match(new RegExp(`paddingX:(${id}),columnGap:`))?.[1];
  const re = new RegExp(
    `(${id}\\((${id}),\\{flexDirection:"column",flexShrink:1,(?:paddingBottom:${id},)?children:\\[${id},)(${id})(,!1\\]\\}\\))`,
    "g",
  );
  if (!jsx || !row || (src.match(re) ?? []).length !== 1) {
    throw new Error("footer row anchors not found exactly once");
  }
  return src.replace(
    re,
    (_, head, box, hint, tail) =>
      `${head}/*flush-left-footer*/${jsx}(${box},{flexDirection:"column",marginLeft:-${row},children:${hint}})${tail}`,
  );
}

// One edit per anchor so a partial match fails loudly instead of half-applying.
export const slimModeLabel = (src) => {
  const on = new RegExp(`const (${id})=${id}\\?"":" on"`);
  const label = new RegExp(`(=)(${id})(\\(${id}\\))(,${id}\\[6\\]=${id},${id}\\[7\\]=${id};else ${id}=${id}\\[7\\];const ${id}=${id}\\?"":" on")`);
  if (src.includes("/*slim-mode*/")) return src;
  if (!on.test(src)) return null;
  if (!label.test(src)) throw new Error("slimModeLabel: label anchor not found");
  return src
    .replace(label, (_, eq, fn, args, tail) => `${eq}${fn}${args}.replace(" permissions","")${tail}`)
    .replace(on, (_, name) => `/*slim-mode*/const ${name}=""`);
};

// The hint renders from two sites: the narrow-layout string and the mode row.
export const slimCycleHint = (src) => {
  const chord = `\\{chord:${id},action:"cycle",parens:!0,format:\\{keyCase:"lower"\\}\\}`;
  const narrow = new RegExp(`((?:let |,)${id}=${id}==="cycle"&&!${id}\\?)${id}\\(${chord}\\)`);
  const row = new RegExp(`children:(?:${id}&&){2,}${id}\\(${id},\\{dimColor:!0,children:\\[" ",${id}\\(${id},${chord}\\)\\]\\}\\)`);
  if (src.includes("/*slim-cycle*/")) return src;
  if (!narrow.test(src)) return null;
  if (!row.test(src)) throw new Error("slimCycleHint: mode row anchor not found");
  return src
    .replace(narrow, (_, head) => `/*slim-cycle*/${head}""`)
    .replace(row, "children:null");
};

// Hint first and fixed width, status after it and free to truncate. The
// separator lives inside the hint's own returns, so an empty hint leaves none.
// marginRight cancels the flush-left marginLeft, which would otherwise pull the
// status two columns back over the end of the hint.
export const oneRowFooter = (src) => {
  const column = new RegExp(
    `(${id}\\(${id},\\{flexDirection:)"column"(,flexShrink:1,(?:paddingBottom:${id},)?children:\\[)(${id}),/\\*flush-left-footer\\*/(${id})\\((${id}),\\{flexDirection:"column",marginLeft:-(${id}),children:(${id})\\}\\),!1\\]`,
  );
  if (src.includes("/*one-row-footer*/")) return src;
  if (!column.test(src)) return null;

  const blank = new RegExp(`return ${id}\\?(${id})\\((${id}),\\{children:" "\\}\\):null`, "g");
  const [, jsx, text] = blank.exec(src) ?? [];
  blank.lastIndex = 0;
  const sep = `${jsx}(${text},{dimColor:!0,children:" \\u2022 "})`;
  const modeOnly = new RegExp(`if\\((${id})&&(${id})\\)return (${id}\\(${id},\\{height:1,overflow:"hidden",children:)(${id})\\}\\);let`);
  // 2.1.332 ends the row with a fragment variable instead of the ref'd box.
  const copperTail = new RegExp(`(,(?:${id}\\?${id}\\(${id},\\{ref:${id},flexShrink:0,children:${id}\\}\\):)?${id})(\\]\\}\\)\\}let ${id}=${id}\\.map\\()`);
  // 2.1.332 keeps the row in a variable and returns it beside an overlay.
  const plainTail = new RegExp(`(${id}\\.length>0&&${id}\\(${id},\\{wrap:"truncate",children:${id}\\(${id},\\{children:${id}\\}\\)\\}\\))(\\]\\}\\)(?:\\}function ${id}\\(|;return ${id}\\(${id},\\{children:\\[${id},))`);
  for (const re of [modeOnly, copperTail, plainTail]) {
    if (!re.test(src)) throw new Error(`oneRowFooter: anchor not found: ${re}`);
  }
  // 2.1.332 draws the empty row inline instead of through the blank return.
  const emptyRow = new RegExp(`(let (${id})=${id}\\.length===0&&![^;]*;if\\(\\2)&&!${id}(\\)return null;)`);
  return src
    .replace(blank, "return null")
    .replace(emptyRow, (_, head, _empty, tail) => `${head}${tail}`)
    .replace(modeOnly, (_, a, b, head, mode) => `if(${a}&&${b})return ${head}[${mode},${sep}]});let`)
    .replace(copperTail, (_, head, tail) => `${head},${sep}${tail}`)
    .replace(plainTail, (_, head, tail) => `${head},${sep}${tail}`)
    .replace(
      column,
      (_, head, mid, status, j, box, gutter, hint) =>
        `${head}"row"${mid}/*one-row-footer*/${j}(${box},{flexShrink:0,marginLeft:-${gutter},marginRight:${gutter},children:${hint}}),${status},!1]`,
    );
};

// Idle branch of the agents pill. Returning null also drops the " · " the
// footer puts before it, since every caller checks the pill against null.
export const hideAgentsHint = (src) =>
  rewrite(
    src,
    "/*hide-agents-hint*/",
    new RegExp(`${id}\\?null:${id}\\(${id},\\{dimColor:!0,children:\\[${id}," for agents"\\]\\}\\)`),
    () => "null",
  );

// Drops "↓ to manage" (and "↓ resume subagent") from the footer while agents run.
// ↓ still selects the agent panel. Each place that draws it keeps only its
// "view tasks" case, so the hint slot stays claimed and no other hint moves in:
// - the hint branches `Sd==="manage"&&Oc&&(!Et||ii)` and `...&&!Oc&&(!Et||ii)`
// - the hint list's `if(...&&(!Et||ii))qa.push(...,"manage-tasks")`
// - the busy hint's `kn&&zc&&e(Ce,{chord:"down",action:An})`, which goes
export const hideManageHint = (src) => {
  const marker = "/*hide-manage-hint*/";
  if (src.includes(marker)) return src;
  // `An=Hn?"resume subagent":"manage"`
  const action = src.match(new RegExp(`(${id})=${id}\\?"resume subagent":"manage"`))?.[1]?.replace(/\$/g, "\\$");
  if (!action) return null;
  const gates = new RegExp(`(${id}==="manage"&&!?${id}&&)\\(!(${id})\\|\\|(${id})\\)`, "g");
  const list = new RegExp(
    `\\(!(${id})\\|\\|(${id})\\)\\)(${id}\\.push\\(${id}\\(${id},\\{dimColor:!0,children:\\1\\?[^"]*"view tasks"[^}]*\\}\\}\\):${id}\\(${id},\\{chord:"down",action:${action}\\}\\)\\},"manage-tasks"\\))`,
  );
  // 2.1.337 memoizes the list item: `(!Mt||Ps)){let Ec;if(...)Ec=e(o,{...},"manage-tasks")`.
  const list337 = new RegExp(
    `\\(!(${id})\\|\\|(${id})\\)\\)(\\{let ${id};if\\([^{]*\\)${id}=${id}\\(${id},\\{dimColor:!0,children:\\1\\?[^"]*"view tasks"[^}]*\\}\\}\\):${id}\\(${id},\\{chord:"down",action:${action}\\}\\)\\},"manage-tasks"\\))`,
  );
  const item = list.test(src) ? list : list337;
  const busy = new RegExp(`${id}&&${id}&&${id}\\(${id},\\{chord:"down",action:${action}\\}\\)`);
  if ((src.match(gates) ?? []).length !== 2 || !item.test(src) || !busy.test(src))
    throw new Error("hideManageHint: manage hint anchors not found");
  return src
    .replace(gates, (_, a, et, ii) => `${marker}${a}(${et}&&${ii})`)
    .replace(item, (_, et, ii, push) => `(${et}&&${ii}))${push}`)
    .replace(busy, "!1");
};

// Drops "esc to interrupt" from the footer. An empty hint list makes the
// footer return null, so no separator is left behind. Esc still interrupts.
export const hideInterruptHint = (src) =>
  rewrite(
    src,
    "/*hide-interrupt-hint*/",
    new RegExp(
      `${id}\\?\\[(${id})\\(${id},\\{dimColor:!0,children:\\1\\(${id},\\{chord:${id},action:"interrupt",format:\\{keyCase:"lower"\\}\\}\\)\\},"esc"\\)\\]:\\[\\]`,
    ),
    () => "[]",
  );

// Drops "/tasks to see subagents" from the footer. Forcing its flag false
// keeps both footer layouts from rendering it or a separator for it.
export const hideTasksHint = (src) =>
  rewrite(
    src,
    "/*hide-tasks-hint*/",
    new RegExp(`(,${id}=)!${id}&&${id}\\(${id},${id}\\)(;if\\(${id}\\)return ${id}\\(${id},\\{height:1,overflow:"hidden",children:${id}\\(${id},\\{\\}\\)\\}\\);)`),
    (_, head, tail) => `${head}!1${tail}`,
  ) ??
  // 2.1.337 memoizes the flag (`let ld=Cd;`) and gates the agent-panel return
  // on a separate flag: `if(Kn){let Fd;if(Oo[59]===R)Fd=e(g,{height:1,...`.
  rewrite(
    src,
    "/*hide-tasks-hint*/",
    new RegExp(`(;let ${id}=)${id}(;if\\(${id}\\)\\{let ${id};if\\(${id}\\[\\d+\\]===${id}\\)${id}=${id}\\(${id},\\{height:1,overflow:"hidden",children:${id}\\(${id},\\{\\}\\)\\}\\))`),
    (_, head, tail) => `${head}!1${tail}`,
  );
