// A layer over the whole screen: the app's root container draws the header,
// the transcript, the prompt column, the dialog and the underlay in turn, and
// this slot adds one more child after them, so it draws on top of all of them.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/**
 * `fill` slot `overlay`, no props: a last child of the root container, as
 * wide and as tall as the terminal. Stock is nothing. Only the fullscreen
 * layout has the container, so the slot draws nowhere else.
 */
export function slotOverlay(src: string): string | null {
  if (src.includes('__claudeSkin.fill("overlay",')) return src;
  if (!src.includes(",{container:")) return null;
  const m = one(src, re(`(ID\\(ID,\\{container:ID,children:\\[ID,ID,ID,ID,ID)\\]\\}\\)`), "root container");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]},__claudeSkin.fill("overlay",{},()=>null)]})${src.slice(at + m[0].length)}`;
}

export const patches = [slotOverlay];

export const features: Feature[] = [{ name: "overlay", patches: ["slotOverlay"], unique: true, slots: ["overlay"], requires: ["host:react", "host:jsx"] }];
