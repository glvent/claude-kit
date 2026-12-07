// What a click on a link does. In the fullscreen layout a plain click on a
// link that is not http(s) runs the opener the host gives for its URL, if it
// gives one, and opens the URL with the system otherwise. The slot lets the
// bundle give an opener for URLs of its own.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/**
 * `value` slot `link.opener`, ctx `{ url }`: the function a plain click on a
 * link to `url` runs, or undefined to open `url` with the system. Stock is the
 * REPL's own opener, which opens a panel for some URLs.
 */
export function slotLinkOpener(src: string): string | null {
  if (src.includes('__claudeSkin.value("link.opener",')) return src;
  if (!src.includes("panelOpenerFor:")) return null;
  const m = one(
    src,
    re(`(new ID\\(this\\.overlays,this\\.pointer,\\{openHyperlink:\\((ID)\\)=>this\\.openHyperlink\\(\\2\\),panelOpenerFor:\\((ID)\\)=>)(this\\.panelOpenerFor\\?\\.\\(\\3\\))`),
    "link panel opener",
  );
  if (!m) return null;
  const [all, head, , url, stock] = m as unknown as [string, string, string, string, string];
  const at = m.index as number;
  return src.slice(0, at) + `${head}__claudeSkin.value("link.opener",${stock},{url:${url}})` + src.slice(at + all.length);
}

export const patches = [slotLinkOpener];

export const features: Feature[] = [{ name: "linkOpener", patches: ["slotLinkOpener"], unique: true, slots: ["link.opener"] }];
