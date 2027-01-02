import { id } from "../rewrite.ts";

// The sticky prompt, the row that shows the last prompt scrolled above the
// transcript in fullscreen, gets one blank row of its background above and
// below the text, as tidy draws the prompt rows themselves. The row grows from
// 1 to 3 lines, and the toasts that sit under it move down by the same 3.
export const stickyPadding = (src: string): string | null => {
  const marker = "/*sticky-pad*/";
  if (src.includes(marker)) return src;
  const row = new RegExp(`(\\{noSelect:!0,flexShrink:0,width:"100%",)height:1(,flexDirection:"row",paddingLeft:${id},children:${id}\\})`);
  const fill = new RegExp(`(\\{flexGrow:1,paddingRight:1,)(backgroundColor:${id},onClick:${id},onMouseEnter:${id},onMouseLeave:${id},children:${id}\\})`);
  // The sticky row's height, handed to the toasts so they sit under it.
  const rows = new RegExp(`(const ${id}=${id}\\?)1(:0;let ${id};if\\(${id}\\[\\d+\\]!==${id}\\|\\|${id}\\[\\d+\\]!==${id}\\)${id}=e\\(${id},\\{value:${id},children:${id}\\}\\))`);
  if (!row.test(src)) return null;
  if (!fill.test(src)) throw new Error("stickyPadding: fill anchor not found");
  if (!rows.test(src)) throw new Error("stickyPadding: toast offset anchor not found");
  return src
    .replace(row, (_, a, b) => `${a}${marker}height:3${b}`)
    .replace(fill, (_, a, b) => `${a}paddingY:1,${b}`)
    .replace(rows, (_, a, b) => `${a}3${b}`);
};
