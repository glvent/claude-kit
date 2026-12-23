// Markdown blocks in replies and other rendered text. The markdown component
// walks its top-level tokens and draws each as a block or as part of the prose
// run; these slots let the bundle swap a token and draw a marked one as a block
// of its own. With no bundle every token draws as stock does.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const esc = (s: string): string => s.replace(/[$]/g, "\\$");
const re = (source: string): RegExp => new RegExp(source.replaceAll("ID", id));

/**
 * `value` slot `markdown.token`, ctx `{ promptMode }`: each top-level markdown
 * token before it draws. `promptMode` is true when the text is a sent prompt.
 * Stock is the token as lexed.
 *
 * `fill` slot `markdown.panel`, props `{ token }`: a token the bundle returned
 * with `panel: true` draws as its own block, set off from the prose around it.
 * Stock is the token formatted as stock formats it, as one text element. It
 * takes an optional token and formats that one instead, so a fill can draw a
 * changed copy of its token (the text cut short, say) with the stock formatter
 * and highlighting: `stock({ ...token, text })`.
 */
export function slotMarkdownToken(src: string): string | null {
  if (src.includes('__claudeSkin.value("markdown.token",')) return src;
  // 2.1.332: "Q.forEach((Y,ee)=>{let ye=Y.type===\"code\"?N?.(Y):void 0;if(ye!==void 0)se(ye,\"code\")"
  // 2.1.335: "G.forEach((Z,oe)=>{if(oe<Wt)return;if(oe===tt.length&&oe>Wt)D.current={...};let Ce=Z.type===\"code\"?V?.(Z):void 0;if(Ce!==void 0)et(Ce,\"code\")"
  // The prelude resumes from cached elements; the slot goes after it, before the token's own work.
  const head = one(src, re(`(ID)\\.forEach\\(\\((ID),(ID)\\)=>\\{(?:if\\(ID<ID\\)return;if\\(ID===ID\\.length&&ID>ID\\)ID\\.current=\\{[^{}]*\\};)?let (ID)=\\2\\.type==="code"\\?ID\\?\\.\\(\\2\\):void 0;if\\(\\4!==void 0\\)(ID)\\(\\4,"code"\\)`), "markdown token loop");
  if (!head) return null;
  const [, , tok, , decl, block] = head as unknown as string[];
  const t = esc(tok as string);
  const loop = src.slice(head.index as number);
  // "let Ue=Oz(Y,_,{listDepth:0,...,promptMode:m,windowed:F});if(E!==void 0&&Y.type===\"code\"){"
  const fmt = loop.match(re(`let (ID)=(ID)\\(${t},(ID),(\\{listDepth:0,[^{}]*?promptMode:(ID),[^{}]*\\})\\);if\\(ID!==void 0&&${t}\\.type==="code"\\)\\{`));
  if (!fmt) throw new Error("markdown token loop: formatter call not found");
  const [, text, format, theme, opts, promptMode] = fmt as unknown as string[];
  // "e(mo,{dimColor:l,italic:p,monochrome:a,wrap:$e,children:_h(Ue,`\n`)})"
  const el = loop.match(re(`(ID)\\((ID),\\{dimColor:(ID),italic:(ID),monochrome:(ID),wrap:ID,children:(ID)\\(${esc(text as string)},\`\\n\`\\)\\}\\)`));
  if (!el) throw new Error("markdown token loop: code text element not found");
  const [, jsx, Ansi, dim, italic, mono, trim] = el as unknown as string[];

  // The parameter is named apart from every minified name in the formatter call.
  const stock = `${jsx}(${Ansi},{dimColor:${dim},italic:${italic},monochrome:${mono},children:${trim}(${format}(__t,${theme},${opts}),"\\n")})`;
  const slot =
    `${tok}=__claudeSkin.value("markdown.token",${tok},{promptMode:${promptMode}});` +
    `if(${tok}.panel===true){${block}(__claudeSkin.fill("markdown.panel",{token:${tok}},(__t=${tok})=>${stock}),"block");return}`;
  const at = (head.index as number) + head[0].indexOf(`let ${decl}=${tok}.type`);
  return src.slice(0, at) + slot + src.slice(at);
}

export const patches = [slotMarkdownToken];

export const features: Feature[] = [
  { name: "codePanel", patches: ["slotMarkdownToken"], unique: true, slots: ["markdown.token", "markdown.panel"] },
];
