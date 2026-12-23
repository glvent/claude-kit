import { boxName, id } from "../lib/rewrite.mjs";

// The permission mode leaves the footer: both footer layouts build a "mode"
// box from the mode label, and both become null, so the footer keeps only the
// status line and the agent/task pills.
export const hideModeLabel = (src) => {
  const wide = new RegExp(`${id}&&${id}\\?${id}\\(${id},\\{flexShrink:0,children:\\[${id}\\(${id},\\{mode:${id}\\}\\),${id}\\]\\},"mode"\\):null`);
  const narrow = new RegExp(`${id}&&${id}\\?${id}\\(${id},\\{flexShrink:0,children:${id}\\(${id},\\{mode:${id},children:null\\}\\)\\},"mode"\\):null`);
  if (src.includes("/*hide-mode-label*/")) return src;
  if (!wide.test(src)) return null;
  if (!narrow.test(src)) throw new Error("hideModeLabel: narrow footer anchor not found");
  return src.replace(wide, "/*hide-mode-label*/null").replace(narrow, "null");
};

// The mode's icon moves to the left end of the prompt bar, in the mode's
// color, before the "!" of bash mode. Each mode has its own icon; a mode not
// listed here keeps the host's symbol. The icons are Phosphor fill glyphs from
// the Pi Icons font (Supplementary Private Use Area B), which Zed's terminal
// lists as a fallback font. Each is one cell wide but two UTF-16 units long, so
// the width counts code points. The input's wrap width shrinks by the icon and
// its space, so long lines still wrap inside the bar. Runs after promptBox,
// whose "-1" the wrap anchor expects. A binary with earlier helpers gets them
// swapped in place.
const icons = {
  default: "\u{1043E8}", // question
  plan: "\u{10431A}", // map-trifold
  acceptEdits: "\u{10434C}", // note-pencil
  auto: "\u{1046A2}", // sparkle
  bypassPermissions: "\u{1042DE}", // lightning
  dontAsk: "\u{1043DE}", // prohibit
};
// The icons go into the binary as \u escapes, one per UTF-16 unit, so they
// survive a module stored as Latin-1.
const ascii = (s) => s.replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
export const modeIcon = (src) => {
  const label = new RegExp(
    `function ${id}\\((${id})\\)\\{let ${id}=${id}\\(14\\),\\{mode:${id},bare:${id},children:${id}\\}=\\1,${id};` +
      `if\\([^)]*\\)${id}=(${id})\\(${id}\\),[^;]*;else [^;]*;let ${id};` +
      `if\\([^)]*\\)${id}=(${id})\\(${id}\\),[^;]*;else [^;]*;let ${id};` +
      `if\\([^)]*\\)${id}=(${id})\\((${id}),\\{"aria-hidden":!0,children:\\[${id}," "\\]\\}\\)`,
  );
  const select = new RegExp(`(${id})\\(\\(${id}\\)=>${id}\\.toolPermissionContext\\.mode\\)`);
  const prefix = new RegExp(`=(${id})\\((${id},\\{mode:${id},isLoading:${id},viewingAgentName:${id},viewingAgentColor:${id}\\}\\))(?=,)`);
  const box = new RegExp(`(${id})\\((${id}),\\{flexDirection:"row",alignItems:"flex-start",justifyContent:"flex-start",`);
  const wrap = new RegExp(`=(${id}\\?Math\\.max\\(${id},${id}-${id}-1\\):${id}-${id}-1)(?=,${id}=${id}\\(\\)\\?Math\\.max\\()`);
  if (!label.test(src)) return null;
  const [, , color, symbol, jsxs, text] = src.match(label);
  const hook = src.match(select)?.[1];
  if (!hook) throw new Error("modeIcon: select anchor not found");
  const helpers =
    `/*mode-icon*/function __pmSel(a){return a.toolPermissionContext.mode}` +
    `const __pmIcons=${ascii(JSON.stringify(icons))};` +
    `function __pmSym(m){return __pmIcons[m]??${symbol}(m)}` +
    `function __PmIcon(){let m=${hook}(__pmSel);return ${jsxs}(${text},{"aria-hidden":!0,color:${color}(m),children:[__pmSym(m)," "]})}` +
    `function __pmWidth(){let m=${hook}(__pmSel);return [...__pmSym(m)].length+1}`;
  if (src.includes(helpers)) return src;
  const earlier = /\/\*mode-icon\*\/function __pmSel[\s\S]*?function __pmWidth\(\)\{[^}]*\}/;
  if (src.includes("/*mode-icon*/")) {
    if (!earlier.test(src)) throw new Error("modeIcon: earlier helpers not found");
    return src.replace(earlier, () => helpers);
  }
  // 2.1.332 dropped the row this anchor named, so fall back to the module's Box.
  const row = src.match(box)?.[2] ?? boxName(src);
  for (const [name, ok] of [["prefix", prefix.test(src)], ["box", row], ["wrap", wrap.test(src)]]) {
    if (!ok) throw new Error(`modeIcon: ${name} anchor not found`);
  }
  return src
    .replace(label, (all) => helpers + all)
    .replace(prefix, (_, jsx, rest) => `=${jsxs}(${row},{flexShrink:0,children:[${jsx}(__PmIcon,{}),${jsx}(${rest}]})`)
    .replace(wrap, (_, width) => `=(${width})-__pmWidth()`);
};
