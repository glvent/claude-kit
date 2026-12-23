// A hanging indent for wrapped text. Ink gets two more wrap modes, "wrap-hang"
// and "wrap-stream-hang": like "wrap" and "wrap-stream", but a line too wide
// for its box wraps 2 columns narrower and its continuation rows start 2
// columns in, so a wrapped row can't be mistaken for a new line. Copying a
// selection skips the indent, and so does its highlight. No stock Text asks for
// either mode, so the Ink patch alone changes only where a highlight starts on a
// soft-wrapped row: where a copy starts. The markdown slot lets the bundle ask for one.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const esc = (s: string): string => s.replace(/[$]/g, "\\$");
const re = (source: string): RegExp => new RegExp(source.replaceAll("ID", id));

/** Columns a continuation row is indented by. */
export const HANG = 2;
const PAD = " ".repeat(HANG);
// Set on a soft-wrap marker for a row that carries the indent; stock markers are 0, 1 and 2.
const FLAG = 4;
const HELPER = "$claudeSkinHang";

/** Replaces the one match of `pattern` in `src` with `fn(match)`. */
function edit(src: string, pattern: RegExp, what: string, fn: (m: RegExpMatchArray) => string): string {
  const m = one(src, pattern, what);
  if (!m) throw new Error(`wrap hang: ${what} not found`);
  const at = m.index as number;
  return src.slice(0, at) + fn(m) + src.slice(at + m[0].length);
}

/** Ink's text layout and paint learn the two hanging wrap modes. */
export function slotWrapHang(src: string): string | null {
  if (src.includes(`function ${HELPER}(`)) return src;
  if (!src.includes('==="wrap-trim"||') || !src.includes(".ContinuationElidedSep?")) return null;
  let out = src;

  // 2.1.337: `var zx={wrap:ei("wrap"),"wrap-trim":ei("wrap-trim"),…}`, the style of each Text wrap prop.
  out = edit(out, re(`wrap:(ID)\\("wrap"\\),"wrap-trim":\\1\\("wrap-trim"\\)`), "wrap styles", (m) => {
    const f = m[1] as string;
    return `wrap:${f}("wrap"),"wrap-hang":${f}("wrap-hang"),"wrap-stream-hang":${f}("wrap-stream-hang"),"wrap-trim":${f}("wrap-trim")`;
  });

  // 2.1.337: `h.setCutsContent(P!=="wrap"||H!==void 0)`: wrapping text cuts nothing.
  out = edit(out, re(`\\{textWrap:(ID)="wrap",textMaxLines:ID\\}=ID\\?\\?ID;ID\\.setCutsContent\\(\\1!=="wrap"\\|\\|`), "cut content", (m) => {
    const p = m[1] as string;
    return m[0].replace(`(${p}!=="wrap"||`, `(${p}!=="wrap"&&${p}!=="wrap-hang"||`);
  });

  // 2.1.337: `function os(h){…}function Eg(h,b,v){…ya.wrapEach(h,b)…}function Mc(h,b,v="wrap"){`.
  out = edit(
    out,
    re(
      `function ID\\((ID)\\)\\{return \\1==="wrap"\\|\\|\\1==="wrap-trim"\\|\\|\\1==="wrap-stream"\\}` +
        `function ID\\((ID),(ID),(ID)\\)\\{return \\4==="wrap"\\|\\|\\4==="wrap-stream"\\?(ID)\\.wrapEach\\(\\2,\\3\\):\\2\\.map\\(\\(ID\\)=>(ID)\\(ID,\\3,\\4\\)\\)\\}` +
        `function \\6\\((ID),(ID),(ID)="wrap"\\)\\{`,
    ),
    "wrap functions",
    (m) => {
      const [all, h, eh, eb, ev, wrap, , mh, mb, mv] = m as unknown as [string, ...string[]];
      // A line that fits draws as it is; one that doesn't wraps narrower, and `indent` puts the indent in (for measuring).
      const helper =
        `function ${HELPER}($t,$w,$i){let $r=${wrap}.wrap($t,$w);if($w<${HANG * 4}||!$r.includes("\\n"))return $r;` +
        `$r=${wrap}.wrap($t,$w-${HANG});return $i?$r.replaceAll("\\n","\\n${PAD}"):$r}`;
      return (
        helper +
        all
          .replace(`${h}==="wrap-stream"}`, `${h}==="wrap-stream"||${h}==="wrap-hang"||${h}==="wrap-stream-hang"}`)
          .replace(`(${eh},${eb},${ev}){return `, `(${eh},${eb},${ev}){if(${ev}==="wrap-hang")return ${eh}.map(($l)=>${HELPER}($l,${eb},!1));return `)
          .replace(
            `(${mh},${mb},${mv}="wrap"){`,
            `(${mh},${mb},${mv}="wrap"){if(${mv}==="wrap-hang"||${mv}==="wrap-stream-hang")return ${mh}.split("\\n").map(($l)=>${HELPER}($l,${mb},!0)).join("\\n");`,
          )
      );
    },
  );

  // 2.1.337: `function aS(h,b,v){let k=v==="wrap-stream";…let P=k?"wrap":v,`: a stream wraps all but its last row.
  out = edit(out, re(`\\{let (ID)=(ID)==="wrap-stream";if\\(!ID\\(\\2\\)\\)return\\{wrapped:ID\\(ID,ID,\\2\\),softWrap:void 0\\};let (ID)=\\1\\?"wrap":\\2,`), "soft wrap", (m) => {
    const [all, k, v, p] = m as unknown as [string, ...string[]];
    return all
      .replace(`${k}=${v}==="wrap-stream";`, `${k}=${v}==="wrap-stream"||${v}==="wrap-stream-hang";`)
      .replace(`${p}=${k}?"wrap":${v},`, `${p}=${k}?(${v}==="wrap-stream"?"wrap":"wrap-hang"):${v},`);
  });

  // 2.1.337: the text painter, `let K=h.style.textWrap??"wrap",…;return{text:yA(h,Q,ee),softWrap:ee}}`.
  out = edit(
    out,
    re(`let (ID)=(ID)\\.style\\.textWrap\\?\\?"wrap",ID=\\2\\.style\\.textMaxLines,ID=\\1==="wrap-stream"\\|\\|[^]{0,1500}?;return\\{text:ID\\(\\2,(ID),(ID)\\),softWrap:\\4\\}\\}`),
    "text painter",
    (m) => {
      const [all, k, , q, sw] = m as unknown as [string, ...string[]];
      const hang =
        `if((${k}==="wrap-hang"||${k}==="wrap-stream-hang")&&${sw})` +
        `${q}=${q}.split("\\n").map(($r,$i)=>${sw}[$i]?"${PAD}"+$r:$r).join("\\n"),${sw}=${sw}.map(($x)=>$x?$x|${FLAG}:$x);`;
      const ret = all.lastIndexOf(";return{text:") + 1;
      return all
        .slice(0, ret)
        .replace(`${k}==="wrap-stream"||`, `${k}==="wrap-stream"||${k}==="wrap-stream-hang"||`)
        .concat(hang, all.slice(ret));
    },
  );

  // 2.1.337: the text measure, `if(P==="wrap-stream"){let Z=Tg(H,b,v,"wrap");`.
  out = edit(out, re(`if\\((ID)==="wrap-stream"\\)\\{let (ID)=(ID)\\((ID),(ID),(ID),"wrap"\\);`), "text measure", (m) => {
    const [, p, z, tg, h, b, v] = m as unknown as [string, ...string[]];
    return `if(${p}==="wrap-stream"||${p}==="wrap-stream-hang"){let ${z}=${tg}(${h},${b},${v},${p}==="wrap-stream"?"wrap":"wrap-hang");`;
  });

  // 2.1.337: the screen's soft-wrap marker, `U.softWrap[H+ue]=le===Cn.HardBreak||…?ce|ds:ce,`. Its low bits
  // are the column a continuation starts at, where a copied selection picks the row up: past the indent.
  out = edit(
    out,
    re(`(ID)\\.softWrap\\[(ID)\\+(ID)\\]=(ID)===(ID)\\.HardBreak\\|\\|\\4===void 0\\?0:\\4===\\5\\.ContinuationElidedSep\\?(ID)\\|(ID):\\6,`),
    "soft-wrap marker",
    (m) => {
      const [, u, h, r, le, cn, ce, ds] = m as unknown as [string, ...string[]];
      return `${u}.softWrap[${h}+${r}]=${le}===${cn}.HardBreak||${le}===void 0?0:((${le}&3)===${cn}.ContinuationElidedSep?${ce}|${ds}:${ce})+(${le}&${FLAG}?${HANG}:0),`;
    },
  );

  // 2.1.337: the selection highlight, `function Mx(h,b,v){…let Y=K===P.row?Math.max(P.col,W.lo):W.lo,Z=…;Hu(h,K,Y,Z+1,…)`.
  // A soft-wrapped row's highlight starts where a copy picks the row up, so it leaves a hanging indent out.
  out = edit(
    out,
    re(
      `let\\{start:(ID),end:(ID)\\}=ID,(ID)=(ID)\\.width,(ID)=ID\\(ID,\\3\\);for\\(let (ID)=\\1\\.row;\\6<=\\2\\.row&&\\6<\\4\\.height;\\6\\+\\+\\)\\{` +
        `let (ID)=\\6===\\1\\.row\\?Math\\.max\\(\\1\\.col,\\5\\.lo\\):\\5\\.lo,ID=\\6===\\2\\.row\\?Math\\.min\\(\\2\\.col,\\3-1,\\5\\.hi\\):\\5\\.hi;`,
    ),
    "selection highlight",
    (m) => {
      const [all, , , , h, w, k, y] = m as unknown as [string, ...string[]];
      return `${all}{let $sw=${h}.softWrap[${k}],$c=$sw&32767;if($sw>0&&$c>=${w}.lo&&$c<=${w}.hi)${y}=Math.max(${y},$c)}`;
    },
  );
  return out;
}

/**
 * `value` slot `markdown.wrap`, ctx `{ kind, promptMode }`: the wrap mode of a
 * reply's paragraph. Stock is the markdown component's own, `undefined`
 * ("wrap") or "wrap-stream" for the tail of a streaming reply. `kind` is
 * `"prose"`; `promptMode` is true for a sent prompt.
 */
export function slotProseWrap(src: string): string | null {
  if (src.includes('__claudeSkin.value("markdown.wrap",')) return src;
  // 2.1.337: "function Vr({children:r,color:n,dimColor:l,italic:p,monochrome:a,hint:f,promptMode:u=!1,"
  const head = one(src, re(`function ID\\(\\{children:ID,color:(ID),dimColor:(ID),italic:(ID),monochrome:(ID),hint:ID,promptMode:(ID)=!1,`), "markdown component");
  if (!head) return null;
  const [, color, dim, italic, mono, promptMode] = head as unknown as string[];
  const start = head.index as number;
  const ctx = `{kind:"prose",promptMode:${promptMode}}`;
  // "De=e(Yo,{dimColor:l,italic:p,monochrome:a,wrap:Z,children:he})" … "s(o,{color:n,wrap:Z,children:[De,Be]})"
  const inner = re(`(ID=ID\\(ID,\\{dimColor:${esc(dim as string)},italic:${esc(italic as string)},monochrome:${esc(mono as string)},wrap:)(ID)(,children:)`);
  const site = src.slice(start).match(inner);
  if (!site) throw new Error("markdown wrap: prose element not found");
  const [found, open, wrap, rest] = site as unknown as [string, string, string, string];
  const at = start + (site.index as number);
  const value = `__claudeSkin.value("markdown.wrap",${wrap},${ctx})`;
  let out = `${src.slice(0, at)}${open}${value}${rest}${src.slice(at + found.length)}`;
  const outer = `{color:${color},wrap:${wrap},children:[`;
  const o = out.indexOf(outer, at);
  if (o < 0 || o - at > 600) throw new Error("markdown wrap: colored prose element not found");
  out = `${out.slice(0, o)}{color:${color},wrap:${value},children:[${out.slice(o + outer.length)}`;
  return out;
}

export const patches = [slotWrapHang, slotProseWrap];

export const features: Feature[] = [
  { name: "wrapHang", patches: ["slotWrapHang"], unique: true },
  { name: "proseWrap", patches: ["slotProseWrap"], unique: true, slots: ["markdown.wrap"], requires: ["wrapHang"] },
];
