import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { id } from "../lib/rewrite.mjs";

// Flow Icons (dawn) before file and folder paths in Claude's replies. Each icon
// is a glyph in ~/Library/Fonts/FlowIconsDawn.otf at U+F7000 and up, built by
// ~/.tweakcc/flow-icons/build.py, which also writes the map.json embedded here.
// The glyph gets its icon's main color, dimmed 15%, so terminals that ignore the font's
// color SVGs still show a tinted outline. The user's own prompts stay as typed.
//
// The shown text is the last path segment only (the full path stays in the link),
// with any ":line" suffix kept.
//
// The path text takes the same dimmed color, muted 30% toward gray, and is an OSC 8 file:// link, so the
// fullscreen TUI underlines it on hover (curly, see flowHover below) and opens
// it on click. Two spaces follow the icon: Ghostty draws a symbol followed by a
// space two cells wide, so the second space is the visible gap.
//
// Plain text: a path gets an icon when it exists on disk, ends in "/", has a
// "/" and a file extension, or is a known file name such as "package.json".
// Inline code: the whole span must be a path. A bare name such as `a.ts` also
// counts when it exists on disk, or when its extension is known and is not a
// common property name such as `console.log`. "and/or", URLs and "Node.js" get no icon.
const localMap = path.join(process.env.TWEAKCC_CONFIG_DIR || path.join(os.homedir(), ".tweakcc"), "flow-icons/map.json");
const map = JSON.parse(fs.readFileSync(fs.existsSync(localMap) ? localMap : new URL("../flow-map.json", import.meta.url), "utf8"));

// Extensions that are also common identifiers after a dot.
const vague = ["log", "env", "config", "lock", "key", "back", "build", "class", "command", "comp", "conf", "diff", "feature",
  "features", "font", "fonts", "lib", "lang", "manifest", "option", "patch", "project", "prop", "props", "pub", "raw", "red",
  "rest", "secret", "settings", "step", "sub", "tag", "template", "todo", "tree", "url", "wrap", "api", "bin", "cmd", "dot",
  "img", "inc", "mine", "pipeline", "prefs", "readme", "res", "ruleset", "strings", "unity", "wire", "dat", "cache", "new",
  "old", "orig", "temp", "tmp", "local", "test", "spec", "min", "next", "prev", "self", "parse", "format"];

const data = { ...map, vague };
delete data.languageIds;

const runtime = (data) => `
var __flowData=${JSON.stringify(data)};
var __flowStat=new Map();
var __flowFs=(()=>{try{return globalThis.process?.getBuiltinModule?.("fs")??(typeof require==="function"?require("fs"):null)}catch{return null}})();
function __flowKind(p){if(!__flowFs)return null;let k=__flowStat.get(p);if(k!==void 0)return k;let f=p.replace(/^~(?=\\/|$)/,process.env.HOME||"~");try{k=__flowFs.statSync(f).isDirectory()?"dir":"file"}catch{k=null}__flowStat.set(p,k);return k}
function __flowIcon(p,code){let D=__flowData,trail=p.endsWith("/"),clean=p.replace(/\\/+$/,""),base=clean.slice(clean.lastIndexOf("/")+1).toLowerCase();if(!base||/^\\.+$/.test(base))return null;let slash=clean.includes("/"),kind=trail?"dir":__flowKind(clean),name;if(kind==="dir")name=D.folderNames[base]??D.folder;else{name=D.fileNames[base];let ext=null;if(!name)for(let i=base.indexOf(".");i!==-1;i=base.indexOf(".",i+1)){let e=base.slice(i+1);if(D.fileExtensions[e]){ext=e;name=D.fileExtensions[e];break}}if(kind!=="file"){let named=D.fileNames[base]&&base.includes(".");if(!(named||(slash&&/\\.\\w+$/.test(base))||(code&&ext&&!D.vague.includes(ext)&&/^[\\w.@+-]+$/.test(base))))return null;}name??=D.file}return D.icons[name]??null}
function __flowUrl(p){let f=p.replace(/\\/+$/,"").replace(/^~(?=\\/|$)/,process.env.HOME||"~");try{return new URL(encodeURI(f),"file://"+encodeURI(process.cwd().replace(/\\/?$/,"/"))).href}catch{return""}}
function __flowRgb(h){return[1,3,5].map((i)=>Math.round(parseInt(h.slice(i,i+2),16)*0.85))}
function __flowHex(h){return"#"+__flowRgb(h).map((v)=>v.toString(16).padStart(2,"0")).join("")}
function __flowPaint(p,shown,code,link){let icon=__flowIcon(p,code);if(!icon)return null;{let c=p.replace(/\\/+$/,"");if(c.includes("/"))shown=c.slice(c.lastIndexOf("/")+1)+shown.slice(c.length)}let rgb=__flowRgb(icon[1]),c="\\x1b[38;2;"+rgb.join(";")+"m",t="\\x1b[38;2;"+rgb.map((v)=>Math.round(v*0.7+128*0.3*0.85)).join(";")+"m"+shown+"\\x1b[39m",u=link?__flowUrl(p):"";if(u)t="\\x1b]8;;"+u+"\\x07"+t+"\\x1b]8;;\\x07";return c+String.fromCodePoint(icon[0])+"\\x1b[39m  "+t}
var __flowPath=/(?<![\\w\\/.~:@$\\\\-])(?:~\\/|\\.{1,2}\\/|\\/)?(?:[\\w.@+-]+\\/)*[\\w.@+-]*[\\w@+-]\\/?(?=(?::\\d+(?::\\d+)?(?:-\\d+)?)?(?![\\w\\/@+-]|\\.\\w))/g;
function __flowText(s){if(!s||!/[\\/.]/.test(s))return s;return s.replace(__flowPath,(m)=>/[\\/.]/.test(m)?__flowPaint(m,m,!1,!0)??m:m)}
function __flowCode(s,inLink){let m=/^((?:~\\/|\\.{1,2}\\/|\\/)?(?:[\\w.@+-]+\\/)*[\\w.@+-]*[\\w@+-]\\/?)(?::\\d+(?::\\d+)?(?:-\\d+)?)?$/.exec(s);return m?__flowPaint(m[1],s,!0,!inLink):null}
`;

// The markdown renderer's text hook: "function ve(e,t,n,r,i){if(i)return
// e;return wn(Sn(e,t,n),t,n,r)}". The fifth argument is prompt mode, which
// renders the user's own messages; those return early and stay plain.
const textHook = new RegExp(`function (${id})\\((${id}),(${id}),(${id}),(${id}),(${id})\\)\\{if\\(\\6\\)return \\2;return (${id})\\((${id})\\(\\2,\\3,\\4\\),`);

// Inline code: 'case"codespan":{let c=As("permission",t)(e.text);if(!(f||' ...
// 'return c}case"em"'. f is prompt mode, as above. A path span replaces c with
// its own coloring, and gets no link of its own inside a markdown link.
const codespan = new RegExp(`case"codespan":\\{let (${id})=(${id})\\("permission",(${id})\\)\\((${id})\\.text\\);if\\(!\\((${id})\\|\\|(${id})\\?\\.type==="link"([\\s\\S]*?)return \\1\\}case"em"`);

export const flowIcons = (src) => {
  const marker = "/*flow-icons*/";
  if (src.includes(marker)) return src;
  if (!textHook.test(src) || !codespan.test(src)) return null;
  return (
    src
      .replace(textHook, (m, fn, e, t, n, r, i, outer, inner) =>
        `function ${fn}(${e},${t},${n},${r},${i}){if(${i})return ${e};return ${outer}(${inner}(${marker}__flowText(${e}),${t},${n}),`)
      .replace(codespan, (m, c, style, t, e, f, o, mid) =>
        `case"codespan":{let ${c}=${style}("permission",${t})(${e}.text);if(!(${f}||${o}?.type==="link"${mid}return(${f}?null:__flowCode(${e}.text,${o}?.type==="link"))??${c}}case"em"`) +
    runtime(data)
  );
};

// "@" file mentions in the prompt bar take their Flow icon's dimmed color, with no
// icon. tweakcc's "File mentions" input highlighter compiles to
// 'for(let m of z.value.matchAll(new RegExp("(?<=^|\\s)@[\\w./~-]+", "g"))){vp.push({start:m.index,
// end:m.index+m[0].length,color:"#7aa2f7",style:(x)=>Re.rgb(122,162,247)(x),priority:100})}'.
// A mention with no known icon keeps the highlighter's color. This module
// gets its own copy of the runtime, since module-level names are not shared.
const mention = new RegExp(`(matchAll\\(new RegExp\\("[^"]*@[^"]*", "g"\\)\\)\\)\\{${id}\\.push\\(\\{start:(${id})\\.index,end:\\2\\.index\\+\\2\\[0\\]\\.length,)color:"(#[0-9a-fA-F]{6})",style:\\((${id})\\)=>(${id})\\.rgb\\(\\d+,\\d+,\\d+\\)\\(\\4\\),`);

export const flowMentions = (src) => {
  const marker = "/*flow-mentions*/";
  if (src.includes(marker)) return src;
  if (!mention.test(src)) return null;
  return (
    src.replace(mention, (all, head, m, hex, x, chalk) =>
      `${head}${marker}...((c)=>({color:c,style:(${x})=>${chalk}.hex(c)(${x})}))(((h)=>h?__flowHex(h):"${hex}")(__flowIcon(${m}[0].slice(1),!0)?.[1])),`) +
    (src.includes("var __flowData=") ? "" : runtime(data))
  );
};

// Fullscreen hover underline for links: "aS(h,b,v,R,M)" finds the cells of the
// hovered link R and sets "M.withUnderline(X.styleId)" on each. The style pool's
// "underlineCache=new Map;withUnderline(h){let b=this.underlineCache.get(h);if(b===void
// 0){let v=this.get(h);b=v.some((M)=>M.endCode===nwr)?h:this.intern([...v,Pg])"
// adds Pg, the "\x1b[4m" underline. A file: link gets a curly "\x1b[4:3m"
// underline instead, ended by the same "\x1b[24m". compact() clears the caches.
const hoverFn = new RegExp(`function ${id}\\((${id}),(${id}),(${id}),(${id}),(${id})\\)\\{if\\(\\4===void 0\\|\\|[\\s\\S]*?\\5\\.withUnderline\\((${id})\\.styleId\\)\\)\\}return ${id}\\}`);
const pool = new RegExp(`underlineCache=new Map;withUnderline\\((${id})\\)\\{let (${id})=this\\.underlineCache\\.get\\(\\1\\);if\\(\\2===void 0\\)\\{let (${id})=this\\.get\\(\\1\\);\\2=\\3\\.some\\(\\((${id})\\)=>\\4\\.endCode===(${id})\\)\\?\\1:this\\.intern\\(\\[\\.\\.\\.\\3,(${id})\\]\\)`);
const compact = "this.underlineCache.clear(),";

export const flowHover = (src) => {
  const marker = "/*flow-hover*/";
  if (src.includes(marker)) return src;
  if (!hoverFn.test(src) || !pool.test(src) || !src.includes(compact)) return null;
  return src
    .replace(hoverFn, (all, h, b, v, R, M, X) =>
      all.replace(`${M}.withUnderline(${X}.styleId)`, `${M}.withUnderline(${X}.styleId,${R})`))
    .replace(pool, (all, h, b, v, M, end, Pg) =>
      `curlyCache=new Map;withCurly(${h}){let ${b}=this.curlyCache.get(${h});if(${b}===void 0){let ${v}=this.get(${h}).filter((${M})=>${M}.endCode!==${end});` +
      `${b}=this.intern([...${v},{...${Pg},code:"\\x1b[4:3m"}]),this.curlyCache.set(${h},${b})}return ${b}}` +
      `underlineCache=new Map;withUnderline(${h},__flowLink){${marker}if(typeof __flowLink==="string"&&__flowLink.startsWith("file:"))return this.withCurly(${h});` +
      all.slice(all.indexOf("{") + 1))
    .replace(compact, `${compact}this.curlyCache.clear(),`);
};
