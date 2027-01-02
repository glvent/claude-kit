import { esc, id } from "../rewrite.ts";

// Agent rows above the prompt sit on the theme's sidebar fill (dark: rgb(38, 38, 38)),
// between the terminal background and the prompt bar's userMessageBackground.
const SHADE = '"composerSidebarBackground"';


// Moves the agent panel (the "main" row, forks, background agents and
// workflows) from under the footer to above the prompt box. The footer stops
// drawing the panel, and PromptInput draws it in the same ref'd box right
// before the editor, so the rows-around-input math still leaves it out. The
// panel's blank row above it goes, so it sits right on the prompt bar.
export const agentPanelAbove = (src: string): string | null => {
  const marker = "/*agent-panel-above*/";
  if (src.includes(marker)) return src;

  // Footer: `const ma=at==="prompt"&&!_e.show&&!Wo;cl=e(D9,{showWorkflows:ma});
  // Zl=e(g,{ref:Qo,...,children:cl});Ml=r(ie,{children:[Mi,Zl]})`.
  const footer = new RegExp(
    `const (${id})=${id}==="prompt"&&!${id}\\.show&&!${id};let (${id});if\\(${id}\\[\\d+\\]!==\\1\\)\\2=(${id})\\((${id}),\\{showWorkflows:\\1\\}\\),[^;]*;else \\2=${id}\\[\\d+\\];let (${id});if\\([^)]*\\)\\5=${id}\\((${id}),\\{ref:${id},flexDirection:"column",flexShrink:0,children:\\2\\}\\),[^;]*;else \\5=${id}\\[\\d+\\];let (${id});if\\([^)]*\\)\\7=${id}\\(${id},\\{children:\\[${id},\\5\\]\\}\\)`,
  );
  const f = src.match(footer);
  if (!f) return null;
  const [, , , jsx, panel, zl, box] = f;

  // PromptInput's footer call names the mode, exit message, paste flag and ref.
  const call = new RegExp(
    `exitMessage:(${id}),[^}]*?,mode:(${id}),[^}]*?,isPasting:(${id}),[^}]*?,agentPanelRef:(${id})\\}\\)`,
  );
  const c = src.match(call);
  if (!c) throw new Error("agentPanelAbove: footer call anchor not found");
  const [, exit, mode, pasting, ref] = c;

  // `WX=!Xf&&v0` sits before the footer, `KGe=Xf&&v0` at the end.
  const stack = new RegExp(
    `(=${id}\\(${id},\\{ref:${id},gapRows:${id},isCovered:${id},isWorking:${id},children:\\[${id},${id},)(${id})(,${id},${id},${id},${id},${id},)(${id})(\\]\\}\\))`,
  );
  const s = src.match(stack);
  if (!s) throw new Error("agentPanelAbove: prompt stack anchor not found");
  const flag = src.match(new RegExp(`const ${esc(s[2] as string)}=!(${id})&&${id}[,;]`))?.[1];
  if (!flag) throw new Error("agentPanelAbove: editor flag anchor not found");

  // `GF=Le(Yn.drawn,kne),Kq=Le(Yn,kne)`: Kq is whether the suggestion menu
  // (slash commands, files) has rows. The `.drawn` flags stay false while the
  // fullscreen menu shows, so use the live one. The panel takes it as
  // `collapsed`, which agentPanelCollapse reads.
  const menu = src.match(new RegExp(`(?<![$\\w])${id}=(${id})\\((${id})\\.drawn,(${id})\\),(${id})=\\1\\(\\2,\\3\\)[,;]`))?.[4];
  if (!menu) throw new Error("agentPanelAbove: suggestion menu flag anchor not found");

  const gap = new RegExp(`(${id}\\(${id},\\{marginTop:)${id}(,paddingRight:${id},children:\\[${id},${id},${id},${id}\\]\\}\\))`);
  if ((src.match(new RegExp(gap, "g")) ?? []).length !== 1) throw new Error("agentPanelAbove: panel margin anchor not found once");

  // The stack is memoized on its children, which don't include the menu flag:
  // `if(Do[706]!==cC||...)FXt=r(fH,{ref:cC,gapRows:...`. Escape can close the
  // menu without changing them, so the flag joins the check.
  const memo = new RegExp(`if\\((${id})\\[(\\d+\\]!==[^)]*\\)${id}=${id}\\(${id},\\{ref:${id},gapRows:${id},isCovered:)`);
  if (!memo.test(src)) throw new Error("agentPanelAbove: prompt stack memo anchor not found");

  const el = `${jsx}(${box},{ref:${ref},flexDirection:"column",flexShrink:0,children:${jsx}(${panel},{showWorkflows:${mode}==="prompt"&&!${exit}.show&&!${pasting},collapsed:${menu}})})`;
  return src
    .replace(footer, (m) => `${m.slice(0, -((zl as string).length + 3))}null]})`)
    .replace(stack, (_, head, wx, mid, kge, tail) => `${head}${marker}!${flag}&&${el},${wx}${mid}${flag}&&${el},${kge}${tail}`)
    .replace(memo, (_, cache, rest) => `if(${cache}.$menu!==(${cache}.$menu=${menu})||${cache}[${rest}`)
    .replace(gap, (_, a, b) => `${a}0${b}`);
};

// While the suggestion menu is open, the panel above the prompt shrinks to one
// row ("○ 3 agents · 1 workflow"), so the menu and the panel don't stack into
// one long list. The full panel comes back when the menu closes. Runs after
// agentPanelAbove, which passes the `collapsed` prop.
export const agentPanelCollapse = (src: string): string | null => {
  const marker = "/*agent-panel-collapse*/";
  if (src.includes(marker)) return src;

  // The panel: `function ACe(h){let je=k(61),{showWorkflows:L}=h,...`.
  const head = src.match(new RegExp(`function ${id}\\((${id})\\)\\{let ${id}=${id}\\(\\d+\\),\\{showWorkflows:`));
  if (!head) return null;
  const props = head[1];
  const body = src.slice(head.index);
  const need = (re: RegExp, what: string) => {
    const m = body.match(re);
    if (!m) throw new Error(`agentPanelCollapse: ${what} anchor not found`);
    return m;
  };

  // `let Od;if(...)Od=r(ec,{marginBottom:Sc,paddingRight:fi,children:[Hi,Nd,bl,$d]}),...;else Od=je[60];return Od}`
  const tail = need(
    new RegExp(
      `let (${id});if\\([^)]*\\)\\1=(${id})\\((${id}),\\{(margin(?:Top|Bottom)):(${id}),paddingRight:(${id}),children:\\[${id},${id},${id},(${id})\\]\\}\\),[^;]*;else \\1=${id}\\[\\d+\\];return \\1\\}`,
    ),
    "panel return",
  );
  const [, od, jsxs, wrap, margin, gapRows, padRight, workflowRows] = tail;
  const rows = need(new RegExp(`if\\(${id}\\|\\|(${id})\\.length===0&&!${id}&&!${id}\\)\\{return null\\}`), "agent rows")[1];
  const flows = need(new RegExp(`(?<![$\\w])${esc(workflowRows as string)}=(${id})\\.map\\(`), "workflow rows")[1];
  // Grouped idle agents: `if(Gp(yl)){return e(ICe,{count:yl.taskIds.length,...`.
  const [, isGroup, , groupRow] = need(
    new RegExp(`if\\((${id})\\((${id})\\)\\)\\{return ${id}\\((${id}),\\{count:\\2\\.taskIds\\.length`),
    "group row",
  );
  // The group row's own text supplies the Text component, circle glyph and pluralizer.
  const groupAt = src.indexOf(`function ${groupRow}(`);
  if (groupAt < 0) throw new Error("agentPanelCollapse: group row definition not found");
  const group = src.slice(groupAt, groupAt + 2000);
  const plural = group.match(new RegExp(`(${id})\\(${id},"agent"\\)`))?.[1];
  const text = group.match(new RegExp(`(${id}),\\{color:${id},dimColor:${id},wrap:"truncate",children:\\[(${id}\\.circle),`));
  if (!plural || !text) throw new Error("agentPanelCollapse: group row text anchor not found");
  const [, textComp, circle] = text;
  // Rows sit behind the selection pointer's gutter: `function LC(){return xCe+Math.max(oe(Me.circle),...`.
  const gutter = src.match(new RegExp(`function ${id}\\(\\)\\{return (${id})\\+Math\\.max\\(${id}\\(${id}\\.circle\\)`))?.[1];
  if (!gutter) throw new Error("agentPanelCollapse: row gutter anchor not found");

  const summary =
    `(()=>{let $cA=${rows}.reduce(($a,$t)=>$a+(${isGroup}($t)?$t.taskIds.length:1),0),$cW=${flows}.length,` +
    `$cS=[$cA>0&&$cA+" "+${plural}($cA,"agent"),$cW>0&&$cW+" "+${plural}($cW,"workflow")].filter(Boolean).join(" \\xB7 ");` +
    `return $cS?${jsxs}(${wrap},{${margin}:${gapRows},backgroundColor:${SHADE},paddingLeft:${gutter},paddingRight:${padRight},children:[${jsxs}(${textComp},{dimColor:!0,wrap:"truncate",children:[${circle}," ",$cS]})]}):${od}})()`;
  const ret = `return ${od}}`;
  const at = (head.index as number) + (tail.index as number) + tail[0].length - ret.length;
  return `${src.slice(0, at)}${marker}return ${props}.collapsed?${summary}:${od}}${src.slice(at + ret.length)}`;
};

// Gives the main row and each agent and workflow row the SHADE fill, edge to
// edge. The panel's right padding moves from its wrapper onto each row so the
// fill reaches the right edge. The "more below" row stays unfilled. Runs after
// agentPanelCollapse, whose summary row carries the same fill.
export const agentPanelShade = (src: string): string | null => {
  const marker = "/*agent-panel-shade*/";
  if (src.includes(marker)) return src;

  // `Od=r(ec,{marginTop:0,paddingRight:fi,children:[Hi,Nd,bl,$d]})`
  const wrap = new RegExp(
    `(${id}\\(${id},\\{margin(?:Top|Bottom):${id}),paddingRight:(${id}),children:\\[(${id}),(${id}),(${id}),(${id})\\]\\}\\)`,
  );
  const w = src.match(wrap);
  if (!w) return null;
  const [, head, pad, main, rows, more, flows] = w as unknown as [string, string, string, string, string, string, string];
  // `bl=Eo.length>p9&&e(g,{height:1,children:e(sp,{direction:"below",...`
  const box = src.match(new RegExp(`(?<![$\\w])${esc(more as string)}=${id}\\.length>${id}&&(${id})\\((${id}),\\{height:1,children:`));
  if (!box) throw new Error("agentPanelShade: more-below row anchor not found");
  const [, jsx, boxComp] = box;

  // The list wrapper keys its children, so each filled row keeps its row's key.
  const plain = (el: string) => `${el}&&${jsx}(${boxComp},{paddingRight:${pad},children:${el}})`;
  const fill = (list: string) =>
    `${list}.map(($r)=>${jsx}(${boxComp},{backgroundColor:${SHADE},paddingRight:${pad},children:$r},$r.key))`;
  const filled = (el: string) => `${el}&&${jsx}(${boxComp},{backgroundColor:${SHADE},paddingRight:${pad},children:${el}})`;
  return src.replace(wrap, `${head},children:[${marker}${filled(main)},${fill(rows)},${plain(more)},${fill(flows)}]})`);
};

// Trims each agent row to "○ Test agent one        22s · 44.1k". The default
// "general-purpose" type label goes (other types still show), the label column
// shrinks to nothing when no row has a label, and "↓ 44.1k tokens" becomes "44.1k".
// The row keeps its task description instead of switching to the latest tool
// call's description ("Sleeping 90 seconds via perl").
export const agentRowsMinimal = (src: string): string | null => {
  const marker = "/*agent-rows-minimal*/";
  if (src.includes(marker)) return src;
  const strip = (call: string) => `(($s)=>$s==="general-purpose"?"":$s)(${call})`;

  // Row label: `children:[z??E9(L),gt&&e(n,{dimColor:!0,children:gt})]`.
  const label = new RegExp(`(children:\\[${id}\\?\\?)(${id}\\(${id}\\))(,(${id})&&${id}\\(${id},\\{dimColor:!0,children:\\4\\}\\)\\])`);
  if (!label.test(src)) return null;
  const need = (re: RegExp, what: string) => {
    if (!re.test(src)) throw new Error(`agentRowsMinimal: ${what} anchor not found`);
    return re;
  };
  // Label width per row in the panel: `oe(Dr.get(mi.id)??E9(mi))`, floored at 4.
  const width = need(new RegExp(`(${id}\\((${id})\\.get\\((${id})\\.id\\)\\?\\?)(${id}\\(\\3\\))\\)`), "label width");
  const floor = need(/Math\.min\(28,Math\.max\(4,/, "label width floor");
  // Description column: `e(g,{width:Ln,...}),e(g,{flexGrow:1,width:0,paddingLeft:2,children:e(n,{color:bo,...`.
  const desc = need(
    new RegExp(`(\\{width:(${id}),flexShrink:0,children:${id}\\(${id},\\{color:${id},bold:${id},dimColor:[^}]*\\}\\)\\]\\}\\)\\}\\),${id}\\(${id},\\{flexGrow:1,width:0,)paddingLeft:2,`),
    "description column",
  );
  // Token text: `ft=ze!==void 0&&ze>0?`${Xe} ${ru(ze)} tokens`:""`.
  const tokens = need(
    new RegExp(`(\\.lastActivity\\?${id}\\.arrowDown:${id}\\.arrowUp,${id}=(${id})!==void 0&&\\2>0\\?)\`\\$\\{${id}\\} \\$\\{(${id}\\(\\2\\))\\} tokens\``),
    "token text",
  );
  // Row text: `fr(L.progress?.summary??"")||fr(L.description)`.
  const summary = need(
    new RegExp(`(${id})\\((${id})\\.progress\\?\\.summary\\?\\?""\\)\\|\\|(\\1\\(\\2\\.description\\))`),
    "row summary",
  );

return src
    .replace(label, (_, a, call, b) => `${a}${marker}${strip(call)}${b}`)
    .replace(width, (_, a, _map, _row, call) => `${a}${strip(call)})`)
    .replace(floor, "Math.min(28,Math.max(0,")
    .replace(desc, (_, a, w) => `${a}paddingLeft:${w}>0?2:0,`)
    .replace(tokens, (_, a, _count, call) => `${a}${call}`)
    .replace(summary, (_, _fr, _row, desc) => desc);
};
