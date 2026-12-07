// The artifacts pill in the footer: the hook that tells the footer whether to
// show it. It exposes the choice and makes no look decision; with no bundle the
// slot gives the stock value back.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/**
 * `gate` slot `footer.artifacts`: whether the footer has artifacts to show.
 * The pill, its separators and the footer's arrow-key selection of it all read
 * this hook, so a false gate hides the whole section.
 */
export function slotArtifactsPill(src: string): string | null {
  if (src.includes('??!1)&&__claudeSkin.show("footer.artifacts")}')) return src;
  const m = one(
    src,
    re(`,(ID\\(ID\\)\\?\\?!1)\\}(?=function ID\\(\\)\\{return ID\\(ID\\)\\}function ID\\(ID\\)\\{let ID=ID\\(\\d+\\),\\{onOpen:ID\\}=ID,)`),
    "artifacts pill",
  );
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)},(${m[1]})&&__claudeSkin.show("footer.artifacts")}${src.slice(at + m[0].length)}`;
}

export const patches = [slotArtifactsPill];

export const features: Feature[] = [{ name: "artifactsPill", patches: ["slotArtifactsPill"], unique: true, slots: ["footer.artifacts"] }];
