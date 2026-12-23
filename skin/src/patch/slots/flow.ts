// Paths in Claude's replies, and "@" mentions in the prompt bar. Each slot
// hands the bundle the text the host is about to draw: the markdown
// renderer's plain text and inline code, outside prompt mode, which renders
// the user's own messages; and each "@" mention the prompt highlighter finds.
// The fullscreen renderer's hover underline learns the hovered link, so the
// bundle can pick a curly underline for some links. With no bundle every slot
// gives the stock value back.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", "[$\\w]+"), flags);

/** Replaces the one match of `r`, which `one` has already found. */
const splice = (src: string, m: RegExpMatchArray, text: string): string => {
  const at = m.index as number;
  return src.slice(0, at) + text + src.slice(at + m[0].length);
};

/** The one match of `r`; throws when there is none. */
const must = (src: string, r: RegExp, what: string): RegExpMatchArray => {
  const m = one(src, r, what);
  if (!m) throw new Error(`${what} not found`);
  return m;
};

/**
 * `value` slot `markdown.text`: a run of plain text in a reply, before the
 * renderer styles it. Prompt mode returns early and never reaches it.
 */
export function slotMarkdownText(src: string): string | null {
  if (src.includes('__claudeSkin.value("markdown.text",')) return src;
  // 2.1.332: "function ve(e,t,n,r,i){if(i)return e;return wn(Sn(e,t,n),"
  // 2.1.335: "function xe(e,t,n,r,{parent:i=null,promptMode:o,windowed:l}){if(o)return e;let a=Ut(e,n,r);"
  const m =
    one(src, re(`(function ID\\((ID),(ID),(ID),ID,(ID)\\)\\{if\\(\\5\\)return \\2;return ID\\(ID\\()\\2(,\\3,\\4\\),)`), "markdown text") ??
    one(src, re(`(function ID\\((ID),ID,(ID),(ID),\\{parent:ID=null,promptMode:(ID),windowed:ID\\}\\)\\{if\\(\\5\\)return \\2;let ID=ID\\()\\2(,\\3,\\4\\);)`), "markdown text");
  if (!m) return null;
  return splice(src, m, `${m[1]}__claudeSkin.value("markdown.text",${m[2]})${m[6]}`);
}

/**
 * `value` slot `markdown.codespan`, ctx `{ text, inLink }`: an inline code
 * span as the renderer drew it, outside prompt mode. `text` is the span's raw
 * text and `inLink` whether it sits inside a markdown link.
 */
export function slotMarkdownCode(src: string): string | null {
  if (src.includes('__claudeSkin.value("markdown.codespan",')) return src;
  // 2.1.332: 'case"codespan":{let c=As("permission",t)(e.text);if(!(f||o?.type==="link"' ... 'return c}case"em"'
  // 2.1.335: 'case"codespan":{let c=Qs("permission",t)(e.text),p=u||o?.type==="link"||' ... 'return c}case"em"'
  // 2.1.337: 'let c=ci("permission",t)(e.text),d="pathsOnly"in e&&e.pathsOnly===!0,h=u||o?.type==="link"||'
  const m = one(
    src,
    re(`(case"codespan":\\{let (ID)=ID\\("permission",ID\\)\\((ID)\\.text\\)(?:;if\\(!\\(|,(?:ID="pathsOnly"in ID&&ID\\.pathsOnly===!0,)?ID=)(ID)\\|\\|(ID)\\?\\.type==="link"[^]*?)return \\2\\}case"em"`),
    "markdown codespan",
  );
  if (!m) return null;
  const [, head, c, e, prompt, parent] = m as unknown as string[];
  return splice(
    src,
    m,
    `${head}return ${prompt}?${c}:__claudeSkin.value("markdown.codespan",${c},{text:${e}.text,inLink:${parent}?.type==="link"})}case"em"`,
  );
}

// The hover pass, 2.1.332: "function aS(h,b,v,R,M){if(R===void 0||" ... "M.withUnderline(X.styleId))}return B}".
// R is the hovered link and M the style pool.
const HOVER = `function ID\\(ID,ID,ID,(ID),(ID)\\)\\{if\\(\\1===void 0\\|\\|[^]*?\\2\\.withUnderline\\((ID)\\.styleId\\)\\)\\}return ID\\}`;
// 2.1.335 split it: "function sv(h,b,x,A,P){if(A===void 0||" ... "return Jh(h,F,P),F}" finds the spans and
// "function Jh(h,b,x){for(let A of b)for(let P=A.from;P<=A.to;P++){let H=hr(h,A.row*h.width+P);ku(h,P,A.row,x.withUnderline(H.styleId))}}"
// underlines them. A is the hovered link and P the pool, which Jh also gets for the search mark, with no link.
const HOVER_FIND = `function ID\\(ID,ID,ID,(ID),ID\\)\\{if\\(\\1===void 0\\|\\|[^]*?return (ID)\\((ID),(ID),(ID)\\),ID\\}`;
const hoverDraw = (draw: string): RegExp =>
  re(`function ${draw.replaceAll("$", "\\$")}\\(((?:ID,){2}(ID))\\)\\{for\\(let (ID) of ID\\)for\\(let (ID)=\\3\\.from;\\4<=\\3\\.to;\\4\\+\\+\\)\\{let (ID)=ID\\(ID,\\3\\.row\\*ID\\.width\\+\\4\\);ID\\(ID,\\4,\\3\\.row,\\2\\.withUnderline\\(\\5\\.styleId\\)\\)\\}\\}`);
// The pool's 2.1.332 "underlineCache=new Map;withUnderline(h){let b=this.underlineCache.get(h);if(b===void 0){let v=this.get(h);b=v.some((M)=>M.endCode===nwr)?h:this.intern([...v,Pg])",
// where Pg is the "\x1b[4m" underline and nwr its "\x1b[24m" end. 2.1.335 drops a dotted underline first:
// "let x=this.get(h).filter((P)=>P!==$g);b=x.some(...".
const POOL = `underlineCache=new Map;withUnderline\\((ID)\\)\\{let (ID)=this\\.underlineCache\\.get\\(\\1\\);if\\(\\2===void 0\\)\\{let (ID)=this\\.get\\(\\1\\)(?:\\.filter\\(\\(ID\\)=>ID!==ID\\))?;\\2=\\3\\.some\\(\\((ID)\\)=>\\4\\.endCode===(ID)\\)\\?\\1:this\\.intern\\(\\[\\.\\.\\.\\3,(ID)\\]\\)`;
const COMPACT = "this.underlineCache.clear(),";

/**
 * `value` slot `link.underline`, ctx `{ link }`: the underline the fullscreen
 * renderer draws under a hovered link, `"single"` or `"curly"`. A curly one is
 * "\x1b[4:3m", ended by the same "\x1b[24m". Other callers of the pool's
 * underline pass no link and get the stock one.
 */
export function slotLinkUnderline(src: string): string | null {
  if (src.includes('__claudeSkin.value("link.underline",')) return src;
  let out: string;
  const hover = one(src, re(HOVER), "link hover");
  if (hover) {
    const [all, link, pool, cell] = hover as unknown as [string, string, string, string];
    out = splice(src, hover, all.replace(`${pool}.withUnderline(${cell}.styleId)`, `${pool}.withUnderline(${cell}.styleId,${link})`));
  } else {
    const find = one(src, re(HOVER_FIND), "link hover");
    if (!find) return null;
    const [all, link, draw, a, b, pool] = find as unknown as [string, string, string, string, string, string];
    const def = must(src, hoverDraw(draw), "link hover draw");
    const [dall, params] = def as unknown as [string, string];
    // The later match goes first, so the earlier one's index stays right.
    const patchDef = (s: string): string => splice(s, def, dall.replace(`(${params})`, `(${params},__csLink)`).replace(`.styleId)`, `.styleId,__csLink)`));
    const patchCall = (s: string): string => splice(s, find, all.replace(`return ${draw}(${a},${b},${pool})`, `return ${draw}(${a},${b},${pool},${link})`));
    out = (def.index as number) > (find.index as number) ? patchCall(patchDef(src)) : patchDef(patchCall(src));
  }
  const m = must(out, re(POOL), "link underline pool");
  const [stock, h, b, v, s, end, under] = m as unknown as [string, string, string, string, string, string, string];
  out = splice(
    out,
    m,
    `curlyCache=new Map;withCurly(${h}){let ${b}=this.curlyCache.get(${h});if(${b}===void 0){let ${v}=this.get(${h}).filter((${s})=>${s}.endCode!==${end});` +
      `${b}=this.intern([...${v},{...${under},code:"\\x1b[4:3m"}]),this.curlyCache.set(${h},${b})}return ${b}}` +
      `underlineCache=new Map;withUnderline(${h},__csLink){if(__csLink!==void 0&&__claudeSkin.value("link.underline","single",{link:__csLink})==="curly")return this.withCurly(${h});` +
      stock.slice(stock.indexOf("{") + 1),
  );
  if (!out.includes(COMPACT)) throw new Error("link underline: pool compact not found");
  return out.replace(COMPACT, `${COMPACT}this.curlyCache.clear(),`);
}

/**
 * `props` slot `prompt.mention`, ctx `{ text, paint }`: the highlight of one
 * "@" mention in the prompt bar, `{ color, style }`. Stock is `{}`, which
 * keeps the highlighter's own. `text` is the mention with its "@", and
 * `paint(hex)` is a style that colors text with `hex`. The highlighter is
 * tweakcc's "File mentions" one, so a binary without it has no slot.
 */
export function slotPromptMention(src: string): string | null {
  if (src.includes('__claudeSkin.props("prompt.mention",')) return src;
  // 'matchAll(new RegExp("(?<=^|\\s)@[\\w./~-]+", "g"))){vp.push({start:m.index,end:m.index+m[0].length,color:"#7aa2f7",style:(x)=>Re.rgb(122,162,247)(x),'
  const m = one(
    src,
    re(
      `(matchAll\\(new RegExp\\("[^"]*@[^"]*", "g"\\)\\)\\)\\{ID\\.push\\(\\{start:(ID)\\.index,end:\\2\\.index\\+\\2\\[0\\]\\.length,color:"#[0-9a-fA-F]{6}",style:\\((ID)\\)=>(ID)\\.rgb\\(\\d+,\\d+,\\d+\\)\\(\\3\\),)`,
    ),
    "prompt mention",
  );
  if (!m) return null;
  const [, head, match, x, chalk] = m as unknown as string[];
  return splice(src, m, `${head}...__claudeSkin.props("prompt.mention",{},{text:${match}[0],paint:(__c)=>(${x})=>${chalk}.hex(__c)(${x})}),`);
}

export const patches = [slotMarkdownText, slotMarkdownCode, slotLinkUnderline, slotPromptMention];

export const features: Feature[] = [
  {
    name: "flow",
    patches: ["slotMarkdownText", "slotMarkdownCode", "slotLinkUnderline"],
    unique: true,
    slots: ["markdown.text", "markdown.codespan", "link.underline"],
  },
  { name: "flowMentions", patches: ["slotPromptMention"], unique: true, slots: ["prompt.mention"] },
];
