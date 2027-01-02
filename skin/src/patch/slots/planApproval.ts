// The dialog that asks to approve a plan. Stock draws it as two parts: a
// scrolling one with the plan under a "Ready to code?" heading, and a fixed
// one below it with the question, the choices and an editor hint. The bundle
// can ask for both parts to be one frame, give each choice a row of its own
// and reword the plan's text. With no bundle every slot gives the stock value
// back.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string): RegExp => new RegExp(source.replaceAll("ID", id));
const esc = (s: string): string => s.replace(/[$]/g, "\\$");

/** The one match of `r`; throws when there is none. */
const must = (src: string, r: RegExp, what: string): RegExpMatchArray => {
  const m = one(src, r, `plan approval: ${what}`);
  if (!m) throw new Error(`plan approval: ${what} not found`);
  return m;
};

/** Replaces the one match of `r` with what `fn` makes of it. */
const swap = (src: string, r: RegExp, what: string, fn: (...m: string[]) => string): string => {
  const m = must(src, r, what);
  const at = m.index as number;
  return src.slice(0, at) + fn(...(m as unknown as string[])) + src.slice(at + m[0].length);
};

/**
 * In the dialog itself:
 * - `value` slot `plan.frame`, ctx `{ requestSource, yesOrNoOnly,
 *   screenReader }`: whether the two parts draw as one frame. Stock is false.
 *   `requestSource` is set when a subagent or a plugin asks. A framed dialog
 *   leaves out its heading, the question and the editor hint; their keys
 *   still work. The slots below count only in a framed dialog.
 * - `value` slot `plan.options`, ctx `{ modes }`: the select's options. `modes`
 *   maps an option's value to the permission mode it switches to. An option
 *   with a `row` draws through the `select.row` slot.
 * - `value` slot `plan.inputChrome`: the columns around the feedback input
 *   that the frame and the row take, past the ones stock counts.
 * - `value` slot `plan.text`: the plan's markdown, before it draws.
 * - `fill` slot `plan.body`, props `{ marginTop }`: the scrolling part.
 *   `value` slot `plan.bodyRows`, ctx `{ marginTop }`: the rows the fill adds
 *   around it, which the scrolling part gives up. Stock fills the screen; a
 *   framed plan is as tall as its text, up to that.
 * - `props` slot `plan.choices`: the props of the box around the choices.
 */
export function slotPlanApproval(src: string): string | null {
  if (src.includes('__claudeSkin.value("plan.frame",')) return src;
  if (!src.includes('title:"Ready to code?"')) return null;

  // "zn=re(()=>aKt({showClearContext:io,...}),[io,...]),vn=zn.options,"
  const options = must(src, re(`(ID)=(ID)\\(\\(\\)=>ID\\(\\{showClearContext:[^;]*?\\}\\),\\[[^\\]]*\\]\\),(ID)=\\1\\.options,`), "options");
  const [found, built, useMemo, list] = options as unknown as [string, string, string, string];
  const start = src.lastIndexOf("function ", options.index);
  const tail = src.indexOf('title:"Ready to code?"', options.index);
  const end = src.indexOf("}function ", tail);
  const stop = end < 0 ? src.length : end;
  let body = src.slice(start, stop);

  const payload = must(body, re(`^function ID\\(\\{payload:(ID),`), "payload")[1] as string;
  const only = must(body, re(`(ID)=${esc(payload)}\\.yesOrNoOnly===!0`), "decline-only flag")[1] as string;
  // "ns=null,ua=Qe(),[gi,Hi]=y(!1)"
  const reader = must(body, re(`ID=null,ID=(ID)\\(\\),\\[ID,ID\\]=ID\\(!1\\)`), "screen reader hook")[1] as string;

  const frame = "__csFrame";
  body = body.replace(
    found,
    () =>
      `${found.slice(0, -`${list}=${built}.options,`.length)}` +
      `${frame}=__claudeSkin.value("plan.frame",!1,{requestSource:${payload}.requestSource,yesOrNoOnly:${only},screenReader:${reader}()}),` +
      `${list}=${useMemo}(()=>${frame}?__claudeSkin.value("plan.options",${built}.options,{modes:${built}.keepContextModes}):${built}.options,[${built},${frame}]),`,
  );

  // The scrolling part, up to the fixed part: "e(W0,{ref:Dr?.attach,...height:ar?Ar:void 0,...})})]})})}),s(g,{ref:Zr,"
  const scroll = must(
    body,
    re(
      `(ID)\\(ID,\\{ref:ID\\?\\.attach,flexDirection:"column",height:(ID)\\?(ID):void 0,stickyScroll:!1,children:\\1\\(ID,\\{title:"Ready to code\\?",[^]*?marginTop:(ID),hideBorder:ID,[^]*?\\}\\)(?=,ID\\(ID,\\{ref:ID,flexDirection:"column",borderStyle:"round")`,
    ),
    "plan part",
  );
  const [stock, jsx, sized, rows, margin] = scroll as unknown as [string, string, string, string, string];
  let inner = swap(stock, re(`height:${esc(sized)}\\?${esc(rows)}:void 0`), "height", () =>
    `...(${frame}?{maxHeight:${sized}?Math.max(1,${rows}-__claudeSkin.value("plan.bodyRows",0,{marginTop:${margin}})):void 0}:{height:${sized}?${rows}:void 0})`,
  );
  inner = swap(inner, re(`title:"Ready to code\\?",subtitle:([^,]*),`), "heading", (_, subtitle) => `title:${frame}?"":"Ready to code?",subtitle:${frame}?void 0:${subtitle},`);
  // "marginTop:hs,hideBorder:is,children:s(g,{flexDirection:"column",marginTop:hs,children:[e(Qh,{marginBottom:1,children:$o!==null?e(kf,{children:$o}):"
  inner = swap(
    inner,
    re(`marginTop:${esc(margin)},hideBorder:(ID),children:ID\\((ID),\\{flexDirection:"column",marginTop:${esc(margin)},children:\\[${esc(jsx)}\\((ID),\\{marginBottom:1,children:(ID)!==null\\?${esc(jsx)}\\((ID),\\{children:\\4\\}\\)`),
    "plan text",
    (all, hide, box, rule, text, markdown) =>
      all
        .replace(`marginTop:${margin},hideBorder:${hide}`, () => `marginTop:${frame}?0:${margin},hideBorder:${frame}||${hide}`)
        .replace(`{flexDirection:"column",marginTop:${margin}`, () => `{flexDirection:"column",marginTop:${frame}?0:${margin}`)
        .replace(`${jsx}(${rule},{marginBottom:1,`, () => `${jsx}(${frame}?${box}:${rule},{marginBottom:${frame}?0:1,flexDirection:"column",`)
        .replace(`${jsx}(${markdown},{children:${text}})`, () => `${jsx}(${markdown},{children:${frame}?__claudeSkin.value("plan.text",${text}):${text}})`),
  );
  const fill = `((__stock)=>${frame}?__claudeSkin.fill("plan.body",{marginTop:${margin}},__stock):__stock())(()=>${inner})`;
  const at = scroll.index as number;
  let rest = body.slice(at + stock.length);

  // "s(g,{ref:Zr,flexDirection:"column",borderStyle:"round",...,flexShrink:0,children:[e(o,{children:"Would you like to proceed?"}),"
  rest = swap(
    rest,
    re(`\\{(ref:ID,flexDirection:"column",borderStyle:"round",borderColor:"permission",borderLeft:!1,borderRight:!1,borderBottom:!1,paddingX:1,flexShrink:0),children:\\[(ID\\(ID,\\{children:"Would you like to proceed\\?"\\}\\)),`),
    "choices part",
    (_, box, question) => `{...(${frame}?__claudeSkin.props("plan.choices",{${box}}):{${box}}),children:[!${frame}&&${question},`,
  );
  rest = swap(rest, re(`(\\{marginTop:)(${esc(margin)})(,children:ID\\?ID:ID\\(ID,\\{refuseInput:)`), "select", (_, open, m, more) =>
    `${open}${frame}?0:${m},...(${frame}&&{flexDirection:"column"})${more}`,
  );
  rest = swap(rest, re(`opensOnLastingAllow:`), "select props", (all) => `...(${frame}&&{inputChromeWidth:__claudeSkin.value("plan.inputChrome",0)}),${all}`);
  rest = swap(rest, re(`(ID&&!ID&&)(ID\\(ID,\\{marginTop:1,children:ID\\(ID,\\{editorName:)`), "editor hint", (_, when, hint) => `!${frame}&&${when}${hint}`);

  return src.slice(0, start) + body.slice(0, at) + fill + rest + src.slice(stop);
}

/** `logic`: a permission dialog with an empty title leaves out its title row, unless the row has an aside to show. */
export function logicDialogTitle(src: string): string | null {
  // "function ql(l){let c=A(64),{title:t,subtitle:r,color:f,innerPaddingX:S,hasPanelInset:O,requestSource:m,titleRight:a,srPrefix:"
  const head = one(src, re(`\\{title:(ID),subtitle:ID,color:ID,innerPaddingX:ID,hasPanelInset:ID,requestSource:(ID),titleRight:ID,srPrefix:`), "permission dialog");
  if (!head) return null;
  const [, title, source] = head as unknown as [string, string, string];
  const start = head.index as number;
  const from = src.slice(start);
  if (re(`=${esc(title)}===""&&!ID\\.length&&!${esc(source)}\\?null:`).test(from)) return src;
  // "M=[...k,N].filter(Mt),c[13]=k,c[14]=N,c[15]=M;else M=c[15];let h=M"
  const asides = must(from, re(`(ID)=\\[\\.\\.\\.ID,ID\\]\\.filter\\(ID\\)[^}]*?;let (ID)=\\1[,;]`), "dialog asides")[2] as string;
  return (
    src.slice(0, start) +
    swap(from, re(`(ID)=(ID\\(ID,\\{paddingX:ID,flexDirection:"column",children:ID\\}\\))`), "dialog title row", (_, out, row) =>
      `${out}=${title}===""&&!${asides}.length&&!${source}?null:${row}`,
    )
  );
}

/**
 * In the select: `fill` slot `select.row`, props `{ row, rowValue, isFocused,
 * isSelected, onClick, children }`, for an option with a `row` of its own, in
 * place of its pointer, number and label. `row` is that object, `rowValue` the
 * text typed so far and `children` the stock content, which for an input
 * option is its field. `row.indent` is how far in the images pasted into that
 * field start. Stock is the row without `row`.
 */
export function slotSelectRow(src: string): string | null {
  if (src.includes('__claudeSkin.fill("select.row",')) return src;
  // "function VVe(t){let B=A(10),{isFocused:i,idle:a,isSelected:p,children:l,shouldShowDownArrow:f,shouldShowUpArrow:c,declareCursor:v,"
  const row = one(src, re(`function (ID)\\((ID)\\)\\{(?=let ID=ID\\(\\d+\\),\\{isFocused:ID,idle:ID,isSelected:ID,children:ID,shouldShowDownArrow:ID,shouldShowUpArrow:ID,declareCursor:)`), "select row");
  if (!row) return null;
  const [open, name, props] = row as unknown as [string, string, string];
  const field = must(src, re(`let (ID)=ID\\(\\d+\\),\\{option:(ID),isFocused:ID,isSelected:ID,shouldShowDownArrow:ID,[^}]*?index:ID,hideIndex:ID,inputValue:(ID),`), "input row");
  const [, , option, value] = field as unknown as string[];
  const jsx = must(src, re(`(ID)\\(${esc(name)},\\{isFocused:(ID),isSelected:(ID),shouldShowDownArrow:ID,shouldShowUpArrow:ID,declareCursor:!1,`), "input row's frame");
  let out = swap(src, re(`\\(${esc(name)},\\{(?=isFocused:${esc(jsx[2] as string)},isSelected:${esc(jsx[3] as string)},shouldShowDownArrow:ID,shouldShowUpArrow:ID,declareCursor:!1,)`), "input row's props", () =>
    `(${name},{row:${option}.row,rowValue:${value},`,
  );
  // "ot=!M&&e(g,{flexShrink:0,children:e(o,{dimColor:!0,children:`${v}.`.padEnd(c+2)})})"
  out = swap(out, re(`(ID=!ID&&)(ID\\(ID,\\{flexShrink:0,children:ID\\(ID,\\{dimColor:!0,children:\`\\$\\{ID\\}\\.\`\\.padEnd\\(ID\\+2\\)\\}\\)\\}\\),ID\\[)`), "input row's number", (_, when, number) =>
    `${when}!${option}.row&&${number}`,
  );
  // "Oo=B==="expanded"?c+3:c+4", how far in the pasted images under the field start.
  out = swap(out, re(`((?:,|let )ID=)(ID==="expanded"\\?(ID)\\+3:\\3\\+4)(?=,)`), "input row's indent", (_, set, indent) => `${set}${option}.row?.indent??(${indent})`);
  // The compact list's text row, the one that also draws checkboxes and a tick.
  out = swap(
    out,
    re(`let ID=(ID)\\.disabled===!0;return [^]{0,200}?ID\\(${esc(name)},\\{idle:[^]{0,200}?onClick:ID\\(\\1\\),hoverStyle:ID,(?=children:\\[)`),
    "text row",
    (all, opt) => `${all}row:${opt}.row,`,
  );
  const fill = `if(${props}.row)return __claudeSkin.fill("select.row",${props},()=>${jsx[1]}(${name},{...${props},row:void 0}));`;
  return out.replace(open, () => open + fill);
}

export const patches = [slotPlanApproval, logicDialogTitle, slotSelectRow];

export const features: Feature[] = [
  {
    name: "planApproval",
    patches: patches.map((p) => p.name),
    unique: true,
    slots: ["plan.frame", "plan.options", "plan.inputChrome", "plan.text", "plan.body", "plan.bodyRows", "plan.choices", "select.row"],
  },
];
