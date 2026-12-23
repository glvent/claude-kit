import { boxName, id, rewrite } from "../lib/rewrite.mjs";

// Columns between the terminal's left edge and the breadcrumb.
const HEADER_INSET = 1;

// Sticky header in fullscreen mode, styled after the pi-tui chat title: a
// `folder › title · branch` breadcrumb, then a blank row. The folder is the cwd's last segment ("~" for home), the title is
// the session's custom or AI title ("New chat" before there is one, cut to 24
// columns), and the branch has no icon. A "·" in the theme's subtle color, one space each
// side, sits before the branch, and the branch takes HEADER_BRANCH_COLOR. It fills the
// layout's own header slot, which only shows from 15 terminal rows, so the
// component draws nothing below that. The title follows renames; title and
// branch also refresh every 5 s.
// The title takes HEADER_TITLE_COLOR. While a turn runs, it glimmers like the
// spinner's verb: a band in HEADER_TITLE_SHIMMER with a white middle sweeps across it, one column every
// HEADER_GLIMMER_MS, with HEADER_GLIMMER_GAP idle columns between sweeps. The
// component reads the turn's isLoading from the same turn store the prompt uses.
// Theme color keys, so they follow the active theme: "permission" is its
// periwinkle blue, "permissionShimmer" a lighter tint, "claude" its orange.
const HEADER_TITLE_COLOR = "claude";
const HEADER_TITLE_SHIMMER = "claudeShimmer";
const HEADER_BRANCH_COLOR = "text";
const HEADER_GLIMMER_MS = 70;
const HEADER_GLIMMER_GAP = 10;
// The helpers the component calls, found by the shape of their definitions,
// since their minified names change between builds. `n` is the name as the
// exporting chunk defines it, escaped for a RegExp.
const HELPERS = {
  useState: (n) => new RegExp(`(?:^|[,;{ \\n])${n}=function\\(t\\)\\{return ${id}\\.H\\.useState\\(t\\)\\}`),
  useEffect: (n) => new RegExp(`(?:^|[,;{ \\n])${n}=function\\(t,e\\)\\{return ${id}\\.H\\.useEffect\\(t,e\\)\\}`),
  useTerminalSize: (n) => new RegExp(`function ${n}\\(\\)\\{let (${id})=${id}\\(${id}\\);if\\(!\\1\\)throw Error\\("useTerminalSize must`),
  // title(sessionId): the custom title, else the AI one.
  sessionTitle: (n) =>
    new RegExp(`function ${n}\\(e\\)\\{return ${id}\\(e\\)\\?\\?${id}\\(e\\)\\}function ${id}\\(\\)\\{return ${id}\\(\\)\\?\\.name\\?\\?${n}\\(`),
  sessionId: (n) => new RegExp(`function ${n}\\(\\)\\{let e=${id}(?:\\?\\.)?\\(\\);if\\(e\\?\\.session\\)return e\\.session\\.id;`),
  onTitleChange: (n) => new RegExp(`function ${n}\\(e\\)\\{return ${id}\\(\\)\\.sessionTitleChanged\\.subscribe\\(e\\)\\}`),
  gitBranch: (n) =>
    new RegExp(`(?:^|[,;{ \\n])${n}=async\\(e,n\\)=>\\{if\\(e===void 0\\)return ${id}\\(\\);let\\{stdout:r,code:o\\}=await ${id}\\(${id}\\(\\),\\[\\.\\.\\.${id},"rev-parse","--abbrev-ref","HEAD"\\]`),
  // useSelector(store, select) on the turn store. 2.1.332 keeps its state in a
  // class instance instead of an object literal.
  useStore: (n) =>
    new RegExp(`function ${n}\\(${id},${id}\\)\\{let ${id}=${id}\\(${id}\\),${id}=${id}\\(null\\);if\\(${id}\\.current===null\\)${id}\\.current=(?:\\{select:${id},last:null,source:null|new ${id}\\(${id},${id}\\);let ${id}=${id}\\.current;if\\(${id}\\.select=)`),
};
// Names the component declares itself; a helper imported under one would be
// shadowed.
const LOCALS = new Set("tn t st b sb f sf h L k u i v c hm d T tt cs p gd ch x".split(" "));

export const stickyHeader = (src, ctx) => {
  const marker = "/*sticky-header*/";
  const call = new RegExp(`(hideSticky:${id}\\.isTeammate,(?:isDialogAbovePrompt:${id},)?(?:onLinkNotOpened:${id},)?)header:void 0(,top:null,sidebar:)`);
  const slotNow = /\/\*sticky-header\*\/header:e\(__stickyHdr,\{[^}]*\}\)/;
  const patched = src.includes(marker);
  if (!patched && !call.test(src)) return null;
  const head = src.match(/^import\{.*$/m)?.[0] ?? "";
  // jsx, jsxs and Text have kept these names across builds; Box has not.
  const box = boxName(src);
  if (!box) throw new Error("stickyHeader: Box not found");
  if (LOCALS.has(box)) throw new Error(`stickyHeader: Box is imported as ${box}, a component local`);
  for (const name of ["e", "r", box, "n"])
    if (!new RegExp(`import\\{(?:[^}]*,)?${name}(?:,[^}]*)?\\}`).test(head))
      throw new Error(`stickyHeader: import ${name} not found`);
  const h = {};
  for (const [key, test] of Object.entries(HELPERS)) {
    const [name] = ctx.imported(src, (dep, n) => test(n).test(dep));
    if (!name) throw new Error(`stickyHeader: ${key} import not found`);
    if (LOCALS.has(name)) throw new Error(`stickyHeader: ${key} is imported as ${name}, a component local`);
    h[key] = name;
  }
  // The turn store the prompt column gets (`e(C9,{turn:X,transcript:...,scope:`),
  // taken from the last such call before the header slot.
  const slotAt = src.search(patched ? slotNow : call);
  if (slotAt < 0) throw new Error("stickyHeader: header slot not found");
  const turns = [...src.slice(0, slotAt).matchAll(new RegExp(`\\{turn:(${id}),transcript:${id},scope:`, "g"))];
  if (!turns.length) throw new Error("stickyHeader: turn store not found");
  const slot = `${marker}header:e(__stickyHdr,{turn:${turns.at(-1)[1]}})`;
  const comp =
    `function __stickyHdrBusy(x){return x.isLoading}` +
    `function __stickyHdr({turn:tn}){let[t,st]=${h.useState}(()=>${h.sessionTitle}(${h.sessionId}())),[b,sb]=${h.useState}(""),[f,sf]=${h.useState}(0),{rows:h}=${h.useTerminalSize}(),L=${h.useStore}(tn,__stickyHdrBusy);` +
    `${h.useEffect}(()=>{let k=()=>{st(${h.sessionTitle}(${h.sessionId}()));${h.gitBranch}().then((v)=>sb(v||"")).catch(()=>{})},u=${h.onTitleChange}(k),i=setInterval(k,5e3);k();` +
    `return()=>{typeof u==="function"&&u();clearInterval(i)}},[]);` +
    `${h.useEffect}(()=>{if(!L)return;sf(0);let i=setInterval(()=>sf((v)=>v+1),${HEADER_GLIMMER_MS});return()=>clearInterval(i)},[L]);` +
    `if(h<15)return null;` +
    `let c=process.cwd().replace(/[\\\\/]+$/,""),hm=(process.env.HOME||"").replace(/[\\\\/]+$/,""),` +
    `d=!c?"/":c===hm?"~":c.split(/[\\\\/]/).pop(),T=String(t||"New chat").replace(/\\s+/g," ").trim()||"New chat";` +
    `if(d.length>20)d=d.slice(0,19)+"\\u2026";if(T.length>24)T=T.slice(0,23)+"\\u2026";` +
    `let tt=e(n,{bold:!0,color:${JSON.stringify(HEADER_TITLE_COLOR)},children:T});if(L){let cs=[...T],p=f%(cs.length+${HEADER_GLIMMER_GAP})-2;` +
    `tt=cs.map((ch,i)=>{let gd=Math.abs(i-p);return e(n,gd<1?{bold:!0,children:ch}:{bold:!0,color:gd<3?${JSON.stringify(HEADER_TITLE_SHIMMER)}:${JSON.stringify(HEADER_TITLE_COLOR)},children:ch},i)})}` +
    `return r(${box},{flexDirection:"column",width:"100%",height:2,children:[` +
    `e(${box},{flexDirection:"row",paddingLeft:${HEADER_INSET},width:"100%",height:1,children:r(n,{wrap:"truncate-end",children:[` +
    `e(n,{color:"inactive",children:d}),e(n,{dimColor:!0,children:" \\u203A "}),r(n,{children:tt}),` +
    `b?e(n,{color:"subtle",children:" \\u00b7 "}):null,` +
    `b?e(n,{color:${JSON.stringify(HEADER_BRANCH_COLOR)},children:b}):null]})}),e(${box},{height:1})]})}\n`;
  // Already patched: swap in this version of the component and its slot, so
  // edits here reach a binary that has an older one.
  if (patched) {
    const old = /(?:function __stickyHdrBusy\([^)]*\)\{[^}]*\})?function __stickyHdr\([^)]*\)\{[\s\S]*?\}\n(?=export\{)/;
    if (!old.test(src)) throw new Error("stickyHeader: existing component not found");
    return src.replace(slotNow, () => slot).replace(old, () => comp);
  }
  const at = src.lastIndexOf("\nexport{");
  if (at < 0) throw new Error("stickyHeader: export anchor not found");
  return (
    src.slice(0, at + 1).replace(call, (_, a, z) => `${a}${slot}${z}`) +
    comp +
    src.slice(at + 1)
  );
};

// The header slot gets 2 rows: the breadcrumb and the blank row under it.
export const headerRows = (src) =>
  rewrite(
    src,
    "/*header-rows*/",
    new RegExp(`(${id}=${id}!=null&&(${id})>=${id},${id}=\\2-\\(${id}\\?)${id}(:0\\))`),
    (_, head, _rows, tail) => `${head}2${tail}`,
  );
