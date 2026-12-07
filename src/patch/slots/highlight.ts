// The syntax highlighter that stock uses for code. It runs highlight.js and
// styles each scope of the tree through a map of scope name to style function.
// This slot hands the bundle that map. It exposes things and makes no look
// decisions; with no bundle the slot gives the stock map back.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string): RegExp => new RegExp(source.replaceAll("ID", id));

/**
 * `value` slot `code.theme`, ctx `{ language, fence, light }`: the map from a
 * highlight.js scope name (such as `keyword` or `title.function`) to the
 * function that styles that scope's text. A scope with no entry falls back to
 * its parent (`title.function` to `title`), then to no style. `language` is
 * the highlight.js language, `fence` whether the code is a fenced block in
 * rendered markdown (other callers, such as tool output, leave it false), and
 * `light` whether the theme is a light one. Stock is stock's own map.
 */
export function slotCodeTheme(src: string): string | null {
  if (src.includes('__claudeSkin.value("code.theme",')) return src;
  // 2.1.337: 'let y=t?.theme&&NMe(t.theme)?f:h;return a.children.map((p)=>m(p,y)).join("")}catch{return e}}'
  const m = one(
    src,
    re(`let (ID)=(ID)\\?\\.theme&&(ID)\\(\\2\\.theme\\)\\?(ID):(ID);return (ID)\\.children\\.map\\(\\((ID)\\)=>(ID)\\(\\7,\\1\\)\\)\\.join\\(""\\)\\}catch`),
    "code theme",
  );
  if (!m) return null;
  const [all, y, t, light, alt, dark] = m as unknown as [string, string, string, string, string, string];
  const lang = one(src, re(`let (ID)=ID\\(ID\\);if\\(!\\1\\)return ID;let ID=${t.replace(/\$/g, "\\$")}\\?\\.work`), "code language");
  if (!lang) throw new Error("code theme: no language binding before the theme");
  const isLight = `!!(${t}?.theme&&${light}(${t}.theme))`;
  const ctx = `{language:${lang[1]},fence:${t}?.fence!==void 0,light:${isLight}}`;
  const at = m.index as number;
  const next = all.replace(
    `let ${y}=${t}?.theme&&${light}(${t}.theme)?${alt}:${dark};`,
    () => `let ${y}=__claudeSkin.value("code.theme",${t}?.theme&&${light}(${t}.theme)?${alt}:${dark},${ctx});`,
  );
  return `${src.slice(0, at)}${next}${src.slice(at + all.length)}`;
}

/**
 * Rendered markdown highlights through a cache shared with tool output, keyed
 * by code, language and theme, which drops the fenced block the highlighter
 * was given. This hands the fence on to the highlighter and keys a fence's
 * entry apart, so `code.theme` can tell a reply's block from tool output that
 * holds the same code. The theme keeps its name in front, which is all the
 * highlighter reads of it.
 */
export function slotCodeFence(src: string): string | null {
  if (src.includes("/*claude-skin:codeFence*/")) return src;
  // 2.1.337: 'highlight(T,C){let B=C?.language;return B?QCn(l,u,T,B,C?.work,C?.theme):T}'
  const m = one(
    src,
    re(`highlight\\((ID),(ID)\\)\\{let (ID)=\\2\\?\\.language;return \\3\\?(ID)\\((ID),(ID),\\1,\\3,\\2\\?\\.work,\\2\\?\\.theme\\):\\1\\}`),
    "code fence",
  );
  if (!m) return null;
  const [all, code, opts, lang, cached, cache, hl] = m as unknown as [string, string, string, string, string, string, string];
  const at = m.index as number;
  const next =
    `highlight(${code},${opts}){let ${lang}=${opts}?.language;/*claude-skin:codeFence*/return ${lang}?${cached}(${cache},` +
    `${opts}?.fence?{supportsLanguage:${hl}.supportsLanguage,highlight:($cs,$co)=>${hl}.highlight($cs,{...$co,fence:${opts}.fence})}:${hl},` +
    `${code},${lang},${opts}?.work,${opts}?.fence?(${opts}?.theme??"")+"\\x00fence":${opts}?.theme):${code}}`;
  return `${src.slice(0, at)}${next}${src.slice(at + all.length)}`;
}

export const patches = [slotCodeTheme, slotCodeFence];

export const features: Feature[] = [{ name: "codeTheme", patches: ["slotCodeTheme", "slotCodeFence"], unique: true, slots: ["code.theme"] }];
