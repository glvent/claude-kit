// The sticky header: the app's layout has a `header` prop that stock Claude
// Code leaves empty. It draws above the transcript and reserves rows for it.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/**
 * `fill` slot `header`, props `{ turn }`: the turn store the prompt column
 * gets, taken from the last `{turn:X,transcript:…,scope:` before the slot.
 * Stock is no header, and then the layout reserves no rows.
 */
export function slotHeader(src: string): string | null {
  if (src.includes('header:__claudeSkin.fill("header",')) return src;
  if (!src.includes("header:void 0,top:null,sidebar:")) return null;
  const m = one(
    src,
    re(`(hideSticky:ID\\.isTeammate,(?:isDialogAbovePrompt:ID,)?(?:onLinkNotOpened:ID,)?)header:void 0(,top:null,sidebar:)`),
    "header slot",
  );
  if (!m) return null;
  const at = m.index as number;
  const turn = [...src.slice(0, at).matchAll(re(`\\{turn:(ID),transcript:ID,scope:`, "g"))].at(-1)?.[1];
  if (turn === undefined) throw new Error("header slot: turn store not found");
  const slot = `${m[1]}header:__claudeSkin.fill("header",{turn:${turn}},()=>void 0)${m[2]}`;
  return src.slice(0, at) + slot + src.slice(at + m[0].length);
}

/**
 * `value` slot `header.rows`: the rows the layout takes from the transcript
 * when there is a header, `rows-(hasHeader?N:0)`. The header component and
 * this value read the same token, so the two cannot drift apart.
 */
export function slotHeaderRows(src: string): string | null {
  if (src.includes('__claudeSkin.value("header.rows",')) return src;
  if (!src.includes("hideSticky:")) return null;
  const m = one(src, re(`(ID=ID!=null&&(ID)>=ID,ID=\\2-\\(ID\\?)(ID)(:0\\))`), "header rows");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}__claudeSkin.value("header.rows",${m[3]})${m[4]}${src.slice(at + m[0].length)}`;
}

export const patches = [slotHeader, slotHeaderRows];

export const features: Feature[] = [
  {
    name: "header",
    patches: ["slotHeader", "slotHeaderRows"],
    unique: true,
    slots: ["header", "header.rows"],
    requires: ["host:react", "host:jsx", "host:ink", "host:terminal", "host:session", "host:git", "host:store", "host:appState", "host:prLink", "footerPr"],
  },
];
