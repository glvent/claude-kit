// The pinned prompt: the fullscreen layout draws the prompt the transcript
// has scrolled past in a row at the top.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/**
 * `fill` slot `sticky.prompt`, props `{ text, onClick, leftMargin }`: the
 * pinned prompt's row. `onClick` scrolls the transcript back to the prompt.
 * Stock is the engine's row, on the user-message band.
 */
export function slotStickyPrompt(src: string): string | null {
  if (src.includes('__claudeSkin.fill("sticky.prompt",')) return src;
  if (!src.includes(".scrollTo,leftMargin:")) return null;
  const m = one(src, re(`ID&&ID\\(ID,\\{text:(ID)\\.text,onClick:\\1\\.scrollTo,leftMargin:(ID)\\}\\)`), "sticky prompt");
  if (!m) return null;
  const [all, p, margin] = m as unknown as [string, string, string];
  const at = m.index as number;
  const [guard, el] = [all.slice(0, all.indexOf("&&") + 2), all.slice(all.indexOf("&&") + 2)];
  const slot = `${guard}__claudeSkin.fill("sticky.prompt",{text:${p}.text,onClick:${p}.scrollTo,leftMargin:${margin}},()=>${el})`;
  return src.slice(0, at) + slot + src.slice(at + all.length);
}

export const patches = [slotStickyPrompt];

export const features: Feature[] = [
  {
    name: "stickyPrompt",
    patches: ["slotStickyPrompt"],
    unique: true,
    slots: ["sticky.prompt"],
    requires: ["host:react", "host:jsx", "host:ink"],
  },
];
