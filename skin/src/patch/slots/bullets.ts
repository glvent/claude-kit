// Bullets: the glyph at the left of a message row, such as the dot before a
// reply, and the marker before a markdown list item. With no bundle both draw
// as stock does.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const esc = (s: string): string => s.replace(/[$]/g, "\\$");
const re = (source: string): RegExp => new RegExp(source.replaceAll("ID", id));

/**
 * `value` slot `row.glyph`, ctx `{ label }`: the glyph at the left of a message
 * row. `label` is the row's aria-label, `"claude:"` for a reply. Stock is the
 * glyph the row was given, or the engine's ⏺. A row drawn with no glyph (a
 * reply's later blocks) never reaches the slot.
 *
 * `value` slot `row.color`, ctx `{ label }`: that glyph's color. Stock is the
 * row's color prop, a theme key such as `"text"`, or undefined.
 */
export function slotRowGlyph(src: string): string | null {
  if (src.includes('__claudeSkin.value("row.glyph",')) return src;
  // 2.1.337: "function Zi(a){let u=A(9),{children:t,addMargin:r,glyph:i,color:n,dimColor:l,\"aria-label\":m}=a,d=r===void 0?!1:r,c=i===void 0?Qf:i;"
  const m = one(
    src,
    re(`\\{children:ID,addMargin:ID,glyph:(ID),color:(ID),dimColor:ID,"aria-label":(ID)\\}=ID,ID=ID===void 0\\?!1:ID,(ID)=\\1===void 0\\?ID:\\1;`),
    "row glyph",
  );
  if (!m) return null;
  const [, , color, label, glyph] = m as unknown as string[];
  const slot =
    `if(${glyph}!==!1){${glyph}=__claudeSkin.value("row.glyph",${glyph},{label:${label}});` +
    `${color}=__claudeSkin.value("row.color",${color},{label:${label}})}`;
  const at = (m.index as number) + m[0].length;
  return src.slice(0, at) + slot + src.slice(at);
}

/**
 * `value` slot `markdown.listMarker`, ctx `{ ordered, depth, promptMode }`: the
 * marker before a list item's first line, `-` or a number such as `2.`.
 * `promptMode` is true when the text is a sent prompt. Stock is the marker
 * text. The item's hanging indent is measured from the stock marker, so a
 * value may add color but should keep its width.
 */
export function slotListMarker(src: string): string | null {
  if (src.includes('__claudeSkin.value("markdown.listMarker",')) return src;
  // 2.1.337: "case\"list_item\":{let d=(u&&i!==null?...)??o5i(s,i!==null&&o?.type===\"list\"?{...}:null),h=y+uu(\" \",se(d)+1),"
  const head = one(src, re(`case"list_item":\\{let (ID)=\\((ID)&&(ID)!==null\\?`), "list marker");
  if (!head) return null;
  const [, marker, promptMode, ordered] = head as unknown as string[];
  const start = head.index as number;
  const end = src.indexOf('case"paragraph":', start);
  if (end < 0) throw new Error("list marker: end of list_item case not found");
  const body = src.slice(start, end);
  const indent = body.match(re(`,ID=(ID)\\+ID\\(" ",ID\\(${esc(marker as string)}\\)\\+1\\),`));
  if (!indent) throw new Error("list marker: hanging indent not found");
  const depth = body.match(re(`listDepth:(ID)\\+1,`));
  if (!depth) throw new Error("list marker: list depth not found");
  // "`${y}${d} `" before the first line, and "`${y}${d}${x}${k}`" before a block item.
  const site = `\${${indent[1]}}\${${marker}}`;
  const sites = body.split(site).length - 1;
  if (sites !== 2) throw new Error(`list marker: ${sites} marker sites, expected 2`);
  const value = `\${${indent[1]}}\${__claudeSkin.value("markdown.listMarker",${marker},{ordered:${ordered}!==null,depth:${depth[1]},promptMode:${promptMode}})}`;
  return src.slice(0, start) + body.replaceAll(site, value) + src.slice(end);
}

/**
 * The same `markdown.listMarker` slot in the component list renderer, which
 * draws a reply's lists: the marker is a Text child in a cell as wide as the
 * stock marker. ctx `ordered` is read from the marker, as this renderer passes
 * only its text; `promptMode` is always false.
 */
export function slotListItemMarker(src: string): string | null {
  if (src.includes('children:__claudeSkin.value("markdown.listMarker",')) return src;
  // 2.1.337: "function Wi({item:r,marker:n,indent:l,listDepth:p,...}){...H&&e(g,{width:N,flexShrink:0,children:e(o,{dimColor:m,italic:c,children:n})})"
  const head = one(src, re(`\\{item:ID,marker:(ID),indent:ID,listDepth:(ID),blankLineBefore:`), "list item marker");
  if (!head) return null;
  const [, marker, depth] = head as unknown as string[];
  const start = head.index as number;
  const cell = src.slice(start).match(re(`\\{width:ID,flexShrink:0,children:ID\\(ID,\\{dimColor:ID,italic:ID,children:(${esc(marker as string)})\\}\\)\\}`));
  if (!cell) throw new Error("list item marker: marker cell not found");
  const at = start + (cell.index as number) + cell[0].length - `${marker}})}`.length;
  const value = `__claudeSkin.value("markdown.listMarker",${marker},{ordered:${marker}!=="-",depth:${depth},promptMode:!1})`;
  return src.slice(0, at) + value + src.slice(at + (marker as string).length);
}

export const patches = [slotRowGlyph, slotListMarker, slotListItemMarker];

export const features: Feature[] = [
  { name: "replyBullet", patches: ["slotRowGlyph"], unique: true, slots: ["row.glyph", "row.color"] },
  { name: "listMarker", patches: ["slotListMarker", "slotListItemMarker"], unique: true, slots: ["markdown.listMarker"] },
];
