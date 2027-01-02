import { boxName, esc, id, rewrite } from "../rewrite.ts";

// Each row of the suggestion list (slash commands, files, agents) sits on the
// same sidebar fill as the agent panel's rows (dark: rgb(38, 38, 38)). The
// "more above/below" row and the padding rows keep the terminal background.
// flexGrow fills the row's width, since the click wrapper is a row box. In
// the fullscreen overlay ("/" commands, "$" skills, files), suggestionBleed
// drops the overlay's side padding, so the fill and the rows run edge to edge
// with no indent. Each row gets a `bleed` prop there and lays out for 4 more
// columns, the 2 on each side that stock reserves for that padding. The empty
// message keeps its 2-column indent.
export const suggestionShade = (src: string): string | null => {
  const marker = "/*suggestion-shade*/";
  if (src.includes(marker)) return src;
  // `C=e(pt,{item:m,maxColumnWidth:E,...,allowWrap:P&&(V||w&&W+T===S)},m.id);if(f!=null&&m.id===f)`
  const row = new RegExp(`(,${id}=)((${id})\\(${id},\\{)(item:(${id}),maxColumnWidth:${id},describedNameWidth:[^}]*\\},\\5\\.id\\));(?=if\\(${id}!=null&&\\5\\.id===${id}\\))`);
  // 2.1.335 builds the props first and may wrap the row in a command keybinding:
  // `,L={item:m,...},J=I&&m.command?e(Je,{…children:(Q)=>e(Ue,{...L,label:Q})},m.id):e(Ue,{...L},m.id);if(f!=null&&m.id===f)`
  const split = new RegExp(`(,(${id})=\\{)(item:(${id}),maxColumnWidth:${id},describedNameWidth:[^}]*\\}),(${id})=([^;]*?(${id})\\(${id},\\{\\.\\.\\.\\2\\},\\4\\.id\\));(?=if\\(${id}!=null&&\\4\\.id===${id}\\))`);
  const m = src.match(row);
  const n = m ? null : src.match(split);
  if (!m && !n) return null;
  const need = (re: RegExp, what: string) => {
    const found = src.match(re);
    if (!found) throw new Error(`suggestionShade: ${what} anchor not found`);
    return found;
  };
  // `function Nst({suggestions:t,selectedSuggestion:s,maxColumnWidth:o,emptyMessage:i,overlay:d,`
  const overlay = need(new RegExp(`\\{suggestions:${id},selectedSuggestion:${id},maxColumnWidth:${id},emptyMessage:${id},overlay:(${id}),`), "overlay prop")[1];
  // `justifyContent:d?void 0:"flex-end",children:[e(po,{children:i})`
  const empty = new RegExp(`(justifyContent:${esc(overlay as string)}\\?void 0:"flex-end",children:\\[)(${id}\\(${id},\\{children:${id}\\}\\))`);
  need(empty, "empty message");
  // The row's width budget: `{item:o,...,allowWrap:a}=s,c=a===void 0?!0:a,l=Ge().columns,`
  const width = new RegExp(`(\\{item:${id},maxColumnWidth:${id},describedNameWidth:${id},isSelected:${id},allowWrap:${id}(?:,label:${id})?\\}=(${id}),${id}=${id}===void 0\\?!0:${id},${id}=)(${id}\\(\\)\\.columns),`);
  need(width, "row width");
  const box = boxName(src);
  if (!box) throw new Error("suggestionShade: Box not found");
  const jsx = m ? m[3] : n?.[7];
  const shaded = m
    ? src.replace(row, (_, head, open, jsx, rest, item) => `${head}${marker}${jsx}(${box},{flexGrow:1,backgroundColor:"composerSidebarBackground",children:${open}bleed:${overlay},${rest}},${item}.id);`)
    : src.replace(split, (_, head, _props, rest, item, el, expr, jsx) => `${head}bleed:${overlay},${rest},${el}=${marker}${jsx}(${box},{flexGrow:1,backgroundColor:"composerSidebarBackground",children:${expr}},${item}.id);`);
  return shaded
    .replace(empty, (_, start, msg) => `${start}${jsx}(${box},{paddingX:${overlay}?2:0,children:${msg}})`)
    .replace(width, (_, start, props, cols) => `${start}${cols}+(${props}.bleed?4:0),`);
};

// The fullscreen suggestion overlay keeps its top padding but drops its side
// padding, so suggestionShade's rows run edge to edge.
export const suggestionBleed = (src: string): string | null =>
  rewrite(
    src,
    "/*suggestion-bleed*/",
    new RegExp(`(left:0,right:0,)paddingX:2(,paddingTop:1,flexDirection:"column",opaque:!0,children:${id}\\(${id},\\{suggestions:)`),
    (_, head, tail) => `${head}paddingX:0${tail}`,
  );

// Stock sizes the name column to the longest name in the whole list, so one
// long "/plugin:skill" name pushes every description right and cuts it short.
// The "/" and "$" menus also pass a width taken from every command, so the
// column stays wide while filtering. Each row's maxColumnWidth now comes from
// the rows on screen instead. The column can shift as the list scrolls.
export const suggestionNameFit = (src: string): string | null => {
  const marker = "/*suggestion-name-fit*/";
  if (src.includes(marker)) return src;
  // `E=te(()=>o??t.reduce((m,T)=>Math.max(m,oe(Bto(T.displayText))),0)+5,[t,o])`
  const def = src.match(new RegExp(`(${id})=${id}\\(\\(\\)=>(${id})\\?\\?(${id})\\.reduce\\(\\((${id}),(${id})\\)=>Math\\.max\\(\\4,(${id}\\((?:${id}\\()?)\\5\\.displayText\\)\\)?\\),0\\)\\+5,\\[\\3,\\2\\]\\)`));
  if (!def) return null;
  const [, width, , , , , measure] = def as unknown as string[];
  const close = ")".repeat((measure as string).split("(").length - 1);
  // `children:[Oe.map((m,T)=>{let L=D+W+T,`
  const shown = src.match(new RegExp(`children:\\[(${id})\\.map\\(\\((${id}),(${id})\\)=>\\{let ${id}=${id}\\+${id}\\+\\3,`));
  if (!shown) throw new Error("suggestionNameFit: visible rows not found");
  const use = new RegExp(`(item:${esc(shown[2] as string)},maxColumnWidth:)${esc(width as string)}(,describedNameWidth:)`);
  if (!use.test(src)) throw new Error("suggestionNameFit: row width prop not found");
  const fit = `${shown[1]}.reduce(($w,$r)=>Math.max($w,${measure}$r.displayText${close}),0)+5`;
  return src.replace(use, (_, head, tail) => `${marker}${head}${fit}${tail}`);
};
