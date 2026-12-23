import { id } from "../lib/rewrite.mjs";

// The /resume picker. Mods cannot draw into it (it is no `ui.render`
// component), so its look is patched here:
//  - resumeRows: one row per session, the title on the left and short dim
//    metadata on the right (`3w · main · #22`, no file size). A search
//    snippet takes the metadata's place. A title that repeats the row above
//    is dimmed. Group and badge labels are shortened to fit one row.
//  - resumeHints: one dim, non-italic hint row with short labels
//    (`^A all repos · ^B this branch · space preview · enter resume · esc close`).
//  - stripeRows: every other session row gets a faint fill. The shared
//    compact list only stripes options that carry `stripe`, and only the
//    picker sets it.
//  - resumeRule: a dim horizontal rule above the hint row.
//  - resumeSearch: the search box is a filled bar with no border, the same
//    fill as the prompt bar. searchFill teaches the shared search box the
//    `filled` prop; only the picker passes it.

const esc = (s) => s.replace(/[$]/g, "\\$&");
const must = (name, re, src) => {
  const m = src.match(re);
  if (!m) throw new Error(`${name}: ${re} not found`);
  return m;
};

// The picker module: the one whose component takes these props.
const isPicker = (src) => /listsConversations:[$\w]+=!0,title:[$\w]+="Resume session"/.test(src);

export const resumeRows = (src) => {
  const marker = "/*resume-rows*/";
  if (!isPicker(src)) return null;
  if (src.includes(marker)) return src;

  // Helpers the picker module already imports or defines.
  const onFn = must("resumeRows", new RegExp(`function (${id})\\(${id},${id},${id}\\)\\{let\\{isGroupHeader:`), src)[1];
  const onDef = must("resumeRows", new RegExp(`function ${esc(onFn)}\\(${id},${id},${id}\\)\\{[^]*?return\`[^\`]*\`\\}`), src)[0];
  const widthFn = must("resumeRows", new RegExp(`-(${id})\\(${id}\\);return\``), onDef)[1];
  const titleFn = must("resumeRows", new RegExp(`return\`\\$\\{${id}\\((${id})\\(`), onDef)[1];
  const hrFn = must("resumeRows", new RegExp(`return\`\\$\\{(${id})\\(`), onDef)[1];
  const truncFn = must("resumeRows", new RegExp(`function ${esc(hrFn)}\\(${id},${id}\\)\\{let ${id}=${id}\\.replace\\(/\\\\s\\+/g," "\\)\\.trim\\(\\);return (${id})\\(`), src)[1];
  const chalk = must("resumeRows", new RegExp(`\\{before:${id},match:${id},after:${id}\\},${id}\\)\\{return (${id})\\.dim\\(`), src)[1];

  const helpers =
    `function __rsAgo(d){let s=Math.max(0,(Date.now()-new Date(d).getTime())/1e3);for(let[n,u]of[[31536e3,"y"],[2592e3,"mo"],[604800,"w"],[86400,"d"],[3600,"h"],[60,"m"]])if(s>=n)return Math.floor(s/n)+u;return"now"}` +
    `function __rsMeta(e){let b=e.gitBranch||"",r=[__rsAgo(e.modified),...e.isArchived?["archived"]:[],...e.sessionKind==="bg"?["bg"]:[],...b?[b.length>24?b.slice(0,11)+"\\u2026"+b.slice(-12):b]:[]];if(e.tag)r.push(\`#\${e.tag}\`);if(e.agentSetting)r.push(\`@\${e.agentSetting}\`);if(e.prNumber)r.push(\`#\${e.prNumber}\`);return r.join(" \\xB7 ")}` +
    `function __rsRow(title,right,w,o,log,prev){let{isGroupHeader:g=!1,isChild:c=!1,forkCount:k=0}=o||{},lw=w-(g&&k>0?2:c?4:0),cap=Math.max(8,Math.floor(lw*.45));right=(right||"").trim();` +
    `if(${widthFn}(right)>cap)right=${truncFn}(right.replace(/\\x1b\\[[0-9;]*m/g,"").replace(/\\s+/g," "),cap);` +
    `let rw=${widthFn}(right),t=title(rw+2);if(prev&&${titleFn}(prev)===${titleFn}(log))t=${chalk}.dim(t);` +
    `return t+" ".repeat(Math.max(2,lw-${widthFn}(t)-rw))+${chalk}.dim(right)}`;

  let out = src;
  // Short group and badge labels.
  out = out.replace(/` \(\+\$\{([$\w]+)\} other \$\{\1===1\?"session":"sessions"\}\)`/, (_, h) => `\` +\${${h}}\``);
  out = out.replace(/`  \$\{([$\w]+)\} \$\{([$\w]+)\.artifactCount\}`/, (_, g, a) => `\` \${${g}}\${${a}.artifactCount}\``);

  // Short metadata, and the project path's last folder in all-projects mode.
  const rn = new RegExp(`(function ${id}\\((${id}),${id}\\)\\{let\\{isChild:${id}=!1,showProjectPath:(${id})=!1,isArchived:(${id})=!1\\}=${id}\\|\\|\\{\\},${id}=${id}\\?"    ":"",${id}=)${id}(\\(\\{\\.\\.\\.\\2,isArchived:\\4\\}\\),${id}=\\3&&\\2\\.projectPath\\?\` \\\\xB7 \\$\\{\\2\\.projectPath)\\}`);
  if (!rn.test(out)) throw new Error("resumeRows: metadata function not found");
  out = out.replace(rn, (_, head, a, __, ___, call) => `${head}__rsMeta${call}.split("/").pop()}`);

  // The previous group's newest session, for dimming a repeated title.
  const map = new RegExp(`(Array\\.from\\(${id}\\.entries\\(\\)\\)\\.map\\(\\(\\[${id},(${id})\\])\\)=>\\{let (${id})=\\2\\[0\\]`);
  if (!map.test(out)) throw new Error("resumeRows: row map not found");
  out = out.replace(map, (_, head, w, x) => `${head},__i,__a)=>{let __p=__i>0?__a[__i-1][1][0]:null,${x}=${w}[0]`);
  const kids = out.match(new RegExp(`(${id})\\.slice\\(1\\)\\.map\\(\\((${id}),(${id})\\)=>\\{let ${id}=${id}\\.get\\(\\2\\)`));
  if (!kids) throw new Error("resumeRows: child rows not found");
  const [, group, , kidIndex] = kids;

  // Each row's label and description become one label.
  const pair = new RegExp(`label:${esc(onFn)}\\((${id}),(${id})(,\\{[^}]*\\})?\\),description:(${id})\\?\`\\$\\{(${id})\\}\\n +\\$\\{\\4\\}\`:\\5,dimDescription:!0`, "g");
  let rows = 0;
  out = out.replace(pair, (_, log, w, opts = "", snip, meta) => {
    rows++;
    const prev = /isChild/.test(opts) ? `${group}[${kidIndex}]` : "__p";
    return `label:__rsRow((__n)=>${onFn}(${log},${w}-__n${opts}),${snip}??${meta},${w},${opts ? opts.slice(1) : "void 0"},${log},${prev})`;
  });
  if (rows !== 3) throw new Error(`resumeRows: expected 3 row builders, found ${rows}`);

  // One terminal row per session, in the compact list layout.
  const height = new RegExp(`(${id})=(${id})\\.size>0\\?4:3,`);
  if (!height.test(out)) throw new Error("resumeRows: row height not found");
  out = out.replace(height, (_, n) => `${n}=1,`);
  if (!out.includes('layout:"expanded",overflowHint:')) throw new Error("resumeRows: list layout not found");
  out = out.replace('layout:"expanded",overflowHint:', 'layout:"compact",overflowHint:');

  // Use the full dialog width and reserve two columns for the row pointer.
  const rowWidth = new RegExp(`(${id})=(${id})-2\\*${id},(${id})=Math\\.max\\(30,\\1-4\\)`);
  if (!rowWidth.test(out)) throw new Error("resumeRows: row width not found");
  out = out.replace(rowWidth, "$1=$2,$3=Math.max(1,$1-2)");
  const dialog = new RegExp(`(${id}\\(${id},\\{color:"permission",)(children:\\[${id},${id}\\]\\})`);
  if (!dialog.test(out)) throw new Error("resumeRows: dialog inset not found");
  out = out.replace(dialog, "$1insetX:0,$2");

  // The slash command's modal also insets its body. Recover the terminal
  // width and extend this picker's box into the modal's horizontal padding.
  const viewport = new RegExp(
    `(${id})=(${id})\\((${id})\\(\\)\\),(${id}=${id}\\(\\),${id}=${id}\\(null\\),[^;]{0,100}?===void 0\\?)\\1\\.columns:`,
  );
  const [, viewportSize] = must("resumeRows", viewport, out);
  out = out.replace(viewport, "__rsTerminal=$3(),$1=$2(__rsTerminal),$4__rsTerminal.columns:");
  const frame = new RegExp(`(flexDirection:"column",maxHeight:${id}-1,)(onKeyDownCapture:)`);
  if (!frame.test(out)) throw new Error("resumeRows: picker frame not found");
  out = out.replace(frame, (_, head, tail) => `${head}marginX:(${viewportSize}.columns-__rsTerminal.columns)/2,${tail}`);

  // The filled search bar.
  const search = new RegExp(`(cursorOffset:${id},isSearchLineUnpadded:!0)\\}`);
  if (!search.test(out)) throw new Error("resumeRows: search box not found");
  out = out.replace(search, "$1,filled:!0}");

  const fro = new RegExp(`function ${id}\\(\\{logs:${id},otherSessions:`);
  if (!fro.test(out)) throw new Error("resumeRows: picker component not found");
  return out.replace(fro, (m) => `${marker}${helpers}${m}`);
};

export const resumeHints = (src) => {
  const marker = "/*resume-hints*/";
  if (!isPicker(src)) return null;
  if (src.includes(marker)) return src;
  let out = src;
  const swap = (from, to, n = 1) => {
    const count = out.split(from).length - 1;
    if (count !== n) throw new Error(`resumeHints: expected ${n} of ${from}, found ${count}`);
    out = out.split(from).join(to);
  };
  // Ctrl hints: "^A all repos" instead of "Ctrl+A to show all projects".
  const fmt = new RegExp(`var (${id})=\\{format:\\{modCase:"title",charCase:"upper"\\}\\}`);
  const br = out.match(fmt)?.[1];
  if (!br) throw new Error("resumeHints: ctrl hint format not found");
  out = out.replace(fmt, `var ${br}={format:{style:"compact",charCase:"upper"},terse:!0}`);
  // Other hints: "space preview", "esc clear".
  const other = new RegExp(`,(${id})=${id}\\(!1\\),(${id}=${esc(br)},)`);
  if (!other.test(out)) throw new Error("resumeHints: hint format hook not found");
  out = out.replace(other, (_, x, rest) => `,${x}={format:{style:"compact"},terse:!0},${rest}`);
  swap('"only show current repo":"show all projects"', '"this repo":"all repos"', 2);
  swap('"only show current branch":"show all branches"', '"this branch":"all branches"');
  swap('"only show current worktree":"show all worktrees"', '"this tree":"all trees"');
  swap('description:"close",format:', 'description:"close",terse:!0,format:');
  swap("italic:!0,", "", 4);
  const typing = new RegExp(`!${id}&&"Type to search",`);
  if (!typing.test(out)) throw new Error("resumeHints: list typing hint not found");
  out = out.replace(typing, "");
  const enter = new RegExp(`(>=60&&${id}\\(${id},\\{chord:"enter",action:"resume")\\}`);
  if (!enter.test(out)) throw new Error("resumeHints: enter hint not found");
  out = out.replace(enter, '$1,format:{style:"compact"},terse:!0}');
  return marker + out;
};

// A dim rule above the picker's hint row. The list gives up one row for it.
export const resumeRule = (src) => {
  const marker = "/*resume-rule*/";
  if (!isPicker(src)) return null;
  if (src.includes(marker)) return src;
  const box = new RegExp(`(marginTop:${id}\\?1:0,)(children:${id}\\.pending\\?)`);
  if (!box.test(src)) throw new Error("resumeRule: hint row box not found");
  const footer = new RegExp(`(${id}=Math\\.max\\(${id}\\?3:2,${id}\\)\\+\\(${id}\\?1:0\\))(,)`);
  if (!footer.test(src)) throw new Error("resumeRule: footer height not found");
  return (
    marker +
    src
      .replace(box, '$1borderStyle:"single",borderTop:!0,borderBottom:!1,borderLeft:!1,borderRight:!1,borderDimColor:!0,$2')
      .replace(footer, "$1+1$2")
  );
};

// The picker's session rows ask for stripes.
export const resumeStripes = (src) => {
  const marker = "/*resume-stripes*/";
  if (!isPicker(src)) return null;
  if (src.includes(marker)) return src;
  const n = src.split("label:__rsRow(").length - 1;
  if (n !== 3) throw new Error(`resumeStripes: expected 3 row builders, found ${n}`);
  return marker + src.split("label:__rsRow(").join("stripe:!0,label:__rsRow(");
};

// The tree select turns the picker's nodes into list options; keep `stripe`.
export const treeStripes = (src) => {
  const marker = "/*tree-stripes*/";
  if (src.includes(marker)) return src;
  const node = new RegExp(`\\(\\{label:(${id})\\((${id})\\),description:\\2\\.node\\.description,`);
  if (!node.test(src)) return null;
  return marker + src.replace(node, (m, _, n) => `${m}stripe:${n}.node.stripe,`);
};

// The shared compact list: an option with `stripe` gets a faint fill on every
// other row. The index is the row's place in the whole list, so the stripes
// stay put while the list scrolls.
export const stripeRows = (src) => {
  const marker = "/*stripe-rows*/";
  if (src.includes(marker)) return src;
  const row = new RegExp(
    `(let (${id})=${id}\\.visibleFromIndex\\+${id}\\+1;let ${id}=[^;]*;let ${id}=[^;]*;let ${id}=(${id})\\.disabled===!0;return )((${id})\\(${id},\\{idle:[^]*?\\]\\},String\\(\\3\\.value\\)\\))\\}`,
  );
  const m = src.match(row);
  if (!m) return null;
  const [, head, idx, opt, el, jsxs] = m;
  const box = must("stripeRows", new RegExp(`children:\\[${esc(jsxs)}\\((${id}),\\{flexDirection:"row"`), el)[1];
  return (
    marker +
    src.replace(
      row,
      () =>
        `${head}((__el)=>${opt}.stripe?${jsxs}(${box},{width:"100%",backgroundColor:${idx}%2===0?"composerSidebarBackground":void 0,children:[__el]},__el.key):__el)(${el})}`,
    )
  );
};

// The shared search box, with a `filled` prop: no border, the prompt bar's
// fill, one padded row above and below the query so the height stays three
// rows, and the caret one column in.
export const searchFill = (src) => {
  const marker = "/*search-fill*/";
  const props = new RegExp(`borderless:(${id}),isSearchLineUnpadded:`);
  if (src.includes(marker)) return src;
  if (!props.test(src) || !/"Search\\u2026"/.test(src)) return null;
  let out = src.replace(props, (_, b) => `borderless:${b},filled:__rsF,isSearchLineUnpadded:`);
  const borderless = must("searchFill", props, src)[1];
  const flag = new RegExp(`(${id})=${esc(borderless)}===void 0\\?!1:${esc(borderless)},`);
  if (!flag.test(out)) throw new Error("searchFill: borderless default not found");
  out = out.replace(flag, (_, t) => `${t}=__rsF||(${borderless}===void 0?!1:${borderless}),`);
  const offsets = new RegExp(`,(${id})=(${id})\\?2:0,(${id})=(${id}&&!${id}\\?1:0),(${id})=\\2\\?1:\\3,`);
  const m = out.match(offsets);
  if (!m) throw new Error("searchFill: caret offsets not found");
  const [, col, framed, pad, padExpr, line] = m;
  out = out.replace(offsets, `,${col}=${framed}?2:__rsF?1:0,${pad}=${padExpr},${line}=${framed}?1:__rsF?1:${pad},`);
  const box = `paddingY:${pad},width:`;
  const n = out.split(box).length - 1;
  if (n !== 2) throw new Error(`searchFill: expected 2 search boxes, found ${n}`);
  out = out
    .split(box)
    .join(`paddingY:__rsF?1:${pad},...(__rsF?{backgroundColor:"userMessageBackground",paddingX:1}:{}),width:`);
  return marker + out;
};
