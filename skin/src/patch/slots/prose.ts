// Prose text in rendered markdown: a reply's paragraphs, its list items and its
// blockquotes, each as the formatted ANSI string that is about to draw. The
// bundle can recolor it, say to give its text levels of brightness. With no
// bundle each draws as stock does.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const esc = (s: string): string => s.replace(/[$]/g, "\\$");
const re = (source: string): RegExp => new RegExp(source.replaceAll("ID", id));
// The wrap prop as slotProseWrap leaves it, so the two run in either order.
const WRAP = `__claudeSkin\\.value\\("markdown\\.wrap",ID,\\{[^}]*\\}\\)`;

/**
 * `value` slot `markdown.prose`, ctx `{ kind, first, promptMode, ansi, color,
 * dimColor, italic, monochrome }`: a run of prose as one ANSI string, before it
 * draws. Stock is that string.
 *
 * - `kind` is `"prose"` for paragraphs and headings, `"list"` for the text of
 *   a list item and `"quote"` for a blockquote.
 * - `first` is true for the run that opens a finished markdown text: no block
 *   came before it, and the text is not a piece of a reply still streaming.
 * - `promptMode` is true for a sent prompt and `ansi` for text that came with
 *   its own ANSI colors.
 * - `color`, `dimColor`, `italic` and `monochrome` are the markdown
 *   component's own props, which style the whole run around the string.
 *
 * This patch is the paragraph site, in the markdown component's prose flush.
 */
export function slotProse(src: string): string | null {
  if (src.includes(',{kind:"prose",first:')) return src;
  // 2.1.337: "function Vr({children:r,color:n,dimColor:l,italic:p,monochrome:a,hint:f,promptMode:u=!1,...,ansi:b=!1,tailWrap:k,skipTokenCache:T=!1,streamed:C,growing:B,"
  const head = one(
    src,
    re(`function ID\\(\\{children:ID,color:(ID),dimColor:(ID),italic:(ID),monochrome:(ID),hint:ID,promptMode:(ID)=!1,[^)]*?ansi:(ID)=!1,[^)]*?streamed:(ID),growing:(ID),`),
    "markdown component",
  );
  if (!head) return null;
  const [, color, dim, italic, mono, promptMode, ansi, streamed, growing] = head as unknown as string[];
  const start = head.index as number;
  // "let tt=ie===\"none\"?0:(ie===\"list\"||ie===\"code\")&&!we?0:1,De=e(Yo,{dimColor:l,italic:p,monochrome:a,wrap:Z,children:he})"
  const site = src.slice(start).match(
    re(`let ID=(ID)==="none"\\?0:\\(\\1==="list"\\|\\|\\1==="code"\\)&&!ID\\?0:1,ID=ID\\(ID,\\{dimColor:${esc(dim as string)},italic:${esc(italic as string)},monochrome:${esc(mono as string)},wrap:(?:ID|${WRAP}),children:(ID)\\}\\)`),
  );
  if (!site) throw new Error("markdown prose: prose element not found");
  const [found, previous, text] = site as unknown as [string, string, string];
  const ctx =
    `{kind:"prose",first:${previous}==="none"&&${streamed}===void 0&&${growing}===void 0,promptMode:${promptMode},ansi:${ansi},` +
    `color:${color},dimColor:${dim},italic:${italic},monochrome:${mono}}`;
  const at = start + (site.index as number) + found.length - `${text}})`.length;
  return `${src.slice(0, at)}__claudeSkin.value("markdown.prose",${text},${ctx})${src.slice(at + (text as string).length)}`;
}

/** The same `markdown.prose` slot at a list item's text, in the component list renderer; `kind` is `"list"`. */
export function slotListProse(src: string): string | null {
  if (src.includes(',{kind:"list",first:')) return src;
  // 2.1.337: "function Wi({item:r,marker:n,indent:l,listDepth:p,blankLineBefore:a,theme:f,highlight:u,dimColor:m,italic:c,"
  const head = one(src, re(`\\{item:ID,marker:ID,indent:ID,listDepth:ID,blankLineBefore:ID,theme:ID,highlight:ID,dimColor:(ID),italic:(ID),`), "list item");
  if (!head) return null;
  const [, dim, italic] = head as unknown as string[];
  const start = head.index as number;
  // "e(Yo,{dimColor:m,italic:c,wrap:W,children:ee})]},z))"
  const site = src.slice(start).match(re(`ID\\(ID,\\{dimColor:${esc(dim as string)},italic:${esc(italic as string)},wrap:ID,children:(ID)\\}\\)\\]\\},ID\\)\\)`));
  if (!site) throw new Error("list prose: item text element not found");
  const [found, text] = site as unknown as [string, string];
  const ctx = `{kind:"list",first:!1,promptMode:!1,ansi:!1,color:void 0,dimColor:${dim},italic:${italic},monochrome:!1}`;
  const at = start + (site.index as number) + found.indexOf(`children:${text}}`) + "children:".length;
  return `${src.slice(0, at)}__claudeSkin.value("markdown.prose",${text},${ctx})${src.slice(at + (text as string).length)}`;
}

/** The same `markdown.prose` slot at both places a blockquote draws its text; `kind` is `"quote"`. */
export function slotQuoteProse(src: string): string | null {
  if (src.includes(',{kind:"quote",first:')) return src;
  // 2.1.337: "function ln(r){let x=A(25),{token:n,theme:l,highlight:p,dimColor:a,...}=r" ... "quotesAround:1})" ... "function Zr("
  const head = one(src, re(`\\{token:ID,theme:ID,highlight:ID,dimColor:(ID),linkCap:ID,isWindowed:ID,isScreenReader:ID,maxWidth:ID\\}=ID`), "blockquote");
  if (!head) return null;
  const [, dim] = head as unknown as string[];
  const start = head.index as number;
  const end = src.indexOf("quotesAround:1}", start);
  if (end < 0 || end - start > 2000) throw new Error("blockquote: quoted token formatter not found");
  const stop = src.indexOf("}function ", end);
  if (stop < 0) throw new Error("blockquote: end of component not found");
  const body = src.slice(end, stop);
  // "e(Yo,{dimColor:a,children:N})" and "e(Yo,{dimColor:a,children:Fe.italic(ee)})"
  const site = re(`(ID\\(ID,\\{dimColor:${esc(dim as string)},children:)((?:ID\\.italic\\()?ID\\)?)\\}\\)`);
  const sites = body.match(new RegExp(site.source, "g")) ?? [];
  if (sites.length !== 2) throw new Error(`blockquote: ${sites.length} text elements, expected 2`);
  const ctx = `{kind:"quote",first:!1,promptMode:!1,ansi:!1,color:void 0,dimColor:${dim},italic:!1,monochrome:!1}`;
  const next = body.replace(new RegExp(site.source, "g"), (_, open: string, text: string) => `${open}__claudeSkin.value("markdown.prose",${text},${ctx})})`);
  return src.slice(0, end) + next + src.slice(stop);
}

export const patches = [slotProse, slotListProse, slotQuoteProse];

export const features: Feature[] = [
  { name: "textTiers", patches: ["slotProse", "slotListProse", "slotQuoteProse"], unique: true, slots: ["markdown.prose"] },
];
