// The /resume picker: its row labels and metadata, its row height, layout and
// widths, its hint row and the rule above it, and its search box. Stock draws
// three rows per session, a label and a description, inside the dialog's
// inset; every choice the look makes about that is a slot. The shared search
// box learns a `filled` prop and the shared compact list a per-option stripe,
// both `logic` rewrites that change nothing until the picker asks for them.
// With no bundle every slot gives the stock value back.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { boxName, id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The picker module: the one whose component takes these props. */
const isPicker = (src: string): boolean => re(`listsConversations:ID=!0,title:ID="Resume session"`).test(src);

/** The one match of `r`; throws when there is none. */
const must = (src: string, r: RegExp, what: string): RegExpMatchArray => {
  const m = one(src, r, what);
  if (!m) throw new Error(`${what} not found`);
  return m;
};

/** Replaces every match of `r`, of which there must be exactly `n`. */
const each = (src: string, r: RegExp, n: number, what: string, fn: (...m: string[]) => string): string => {
  let found = 0;
  const out = src.replace(new RegExp(r.source, "g"), (...m) => (found++, fn(...(m as string[]))));
  if (found !== n) throw new Error(`${what}: expected ${n}, found ${found}: ${[...src.matchAll(new RegExp(r.source, "g"))].map((x) => src.slice(x.index - 40, x.index + 80)).join(" | ")}`);
  return out;
};

/**
 * In the label and description helpers:
 * - `value` slot `resume.meta`, ctx `{ log }`: a row's metadata ("3 weeks ago
 *   · main · 12 KB"). `log` carries the row's archived flag.
 * - `value` slot `resume.project`: the project path after it in
 *   all-projects mode.
 * - `value` slot `resume.forks`, ctx `{ count }`: a group header's
 *   " (+2 other sessions)".
 * - `value` slot `resume.artifacts`, ctx `{ icon, count }`: a label's
 *   artifact badge, "  <icon> 3".
 */
export function slotResumeLabels(src: string): string | null {
  if (!isPicker(src)) return null;
  if (src.includes('__claudeSkin.value("resume.meta",')) return src;
  let out = src;
  const swap = (r: RegExp, what: string, fn: (...m: string[]) => string): void => {
    out = each(out, r, 1, what, fn);
  };
  swap(re('` \\(\\+\\$\\{(ID)\\} other \\$\\{\\1===1\\?"session":"sessions"\\}\\)`'), "resume forks", (all, n) =>
    `__claudeSkin.value("resume.forks",${all},{count:${n}})`,
  );
  swap(re("`  \\$\\{(ID)\\} \\$\\{(ID)\\.artifactCount\\}`"), "resume artifacts", (all, icon, log) =>
    `__claudeSkin.value("resume.artifacts",${all},{icon:${icon},count:${log}.artifactCount})`,
  );
  // The description helper: `L=rjo({...a,isArchived:m}),v=u&&a.projectPath?` · ${a.projectPath}`:""`.
  swap(
    re(
      `(function ID\\((ID),ID\\)\\{let\\{isChild:ID=!1,showProjectPath:(ID)=!1,isArchived:(ID)=!1\\}=ID\\|\\|\\{\\},ID=ID\\?"    ":"",ID=)` +
        `(ID)\\((\\{\\.\\.\\.\\2,isArchived:\\4\\})\\)(,ID=\\3&&\\2\\.projectPath\\?\` \\\\xB7 \\$\\{)(\\2\\.projectPath)\\}`,
    ),
    "resume metadata",
    (_, head, _l, _p, _a, meta, log, mid, path) =>
      `${head}((l)=>__claudeSkin.value("resume.meta",${meta}(l),{log:l}))(${log})${mid}__claudeSkin.value("resume.project",${path})}`,
  );
  return out;
}

/**
 * `props` slot `resume.row`: the label, description and dimDescription of
 * each of the three kinds of row (a session, a group header, a group's
 * child). ctx:
 * - `title(n)`: the label as stock builds it, `n` columns narrower.
 * - `meta`, `snippet`: the description's metadata line and search snippet,
 *   which may be null.
 * - `width`: the row's width. `kind`: the label helper's options, if any.
 * - `repeat`: the row above has the same title.
 * - `text`: the host's `width`, `truncate` and `dim` string helpers.
 */
export function slotResumeRows(src: string): string | null {
  if (!isPicker(src)) return null;
  if (src.includes('__claudeSkin.props("resume.row",')) return src;
  const label = must(src, re(`function (ID)\\(ID,ID,ID\\)\\{let\\{isGroupHeader:`), "resume label helper")[1] as string;
  const title = must(src, re(`;return\`\\$\\{ID\\((ID)\\(ID\\),ID\\)\\}\\$\\{ID\\}\\$\\{ID\\}\\$\\{ID\\}\`\\}`), "resume title")[1] as string;
  const width = must(src, re(`,ID=ID-ID-ID\\.length-ID\\.length-(ID)\\(ID\\);return\``), "resume width helper")[1] as string;
  const truncate = must(src, re(`function ID\\(ID,ID\\)\\{let (ID)=ID\\.replace\\(/\\\\s\\+/g," "\\)\\.trim\\(\\);return (ID)\\(\\1,`), "resume truncate")[2] as string;
  const chalk = must(src, re(`\\{before:ID,match:ID,after:ID\\},ID\\)\\{return (ID)\\.dim\\(`), "resume chalk")[1] as string;
  const text = `{width:${width},truncate:${truncate},dim:${chalk}.dim}`;

  // The previous group's newest session, and a child's previous sibling.
  let out = src;
  const map = re(`(Array\\.from\\(ID\\.entries\\(\\)\\)\\.map\\(\\(\\[ID,(ID)\\])\\)=>\\{let (ID)=\\2\\[0\\]`);
  out = each(out, map, 1, "resume row map", (_, head, w, x) => `${head},__csI,__csA)=>{let __csP=__csI>0?__csA[__csI-1][1][0]:null,${x}=${w}[0]`);
  const kids = must(out, re(`(ID)\\.slice\\(1\\)\\.map\\(\\((ID),(ID)\\)=>\\{let ID=ID\\.get\\(\\2\\)`), "resume child rows");
  const [, group, , index] = kids as unknown as [string, string, string, string];

  const pair = re(`label:${escape(label)}\\((ID),(ID)(,\\{[^}]*\\})?\\),description:(ID)\\?\`\\$\\{(ID)\\}\\n +\\$\\{\\4\\}\`:\\5,dimDescription:!0`);
  return each(out, pair, 3, "resume row builders", (all, log, w, opts, snippet, meta) => {
    const prev = opts?.includes("isChild") ? `${group}[${index}]` : "__csP";
    const ctx =
      `{title:(__n)=>${label}(${log},${w}-__n${opts ?? ""}),meta:${meta},snippet:${snippet},width:${w},kind:${opts ? opts.slice(1) : "void 0"},` +
      `repeat:!!${prev}&&${title}(${prev})===${title}(${log}),text:${text}}`;
    return `...__claudeSkin.props("resume.row",{${all}},${ctx})`;
  });
}

/**
 * The picker's frame and list:
 * - `value` slot `resume.rowHeight`: terminal rows per session, 4 or 3.
 * - `value` slot `resume.layout`: the list's layout, "expanded".
 * - `value` slot `resume.width`, ctx `{ columns }`: the list's width,
 *   `columns` less the dialog's inset. `value` slot `resume.rowWidth`, ctx
 *   `{ width }`: a row's width inside it.
 * - `props` slot `resume.dialog`: the dialog's props, `{ color }`.
 * - `value` slot `resume.columns`, ctx `{ terminal }`: the columns the
 *   picker lays out in, stock the modal's. `props` slot `resume.frame`, ctx
 *   `{ columns, terminal }`: extra props for the picker's outer box, which
 *   sits inside the modal's padding.
 * - `value` slot `resume.search`: the search box's `filled` prop, the box
 *   props of a filled bar. Stock is undefined, the bordered box.
 */
export function slotResumeLayout(src: string): string | null {
  if (!isPicker(src)) return null;
  if (src.includes('__claudeSkin.value("resume.layout",')) return src;
  let out = src;
  const swap = (r: RegExp, what: string, fn: (...m: string[]) => string): void => {
    out = each(out, r, 1, what, fn);
  };
  swap(re(`(ID)=(ID\\.size>0\\?4:3),`), "resume row height", (_, n, h) => `${n}=__claudeSkin.value("resume.rowHeight",${h}),`);
  swap(/layout:"expanded",overflowHint:/, "resume list layout", () => 'layout:__claudeSkin.value("resume.layout","expanded"),overflowHint:');
  swap(re(`(ID)=((ID)-2\\*ID),(ID)=(Math\\.max\\(30,\\1-4\\))`), "resume row width", (_, yt, list, cols, et, row) =>
    `${yt}=__claudeSkin.value("resume.width",${list},{columns:${cols}}),${et}=__claudeSkin.value("resume.rowWidth",${row},{width:${yt}})`,
  );
  // 2.1.332: the dialog is `L=r(N_,{color:"permission",children:[h,u]}),m[3]=u,m[4]=h,`.
  // 2.1.335: the Pane has no color prop (its rule's color comes from context), so the same
  // call is `I=r(hS,{children:[h,u]}),m[3]=u,m[4]=h,`.
  // 2.1.337: the picker draws the shared Dialog, `e(Ve,{onCancel:()=>v?.(),exitOnCtrlCD:…`, with no color.
  const dialog337 = re(`(ID\\(ID,\\{)(onCancel:\\(\\)=>ID\\?\\.\\(\\),exitOnCtrlCD:)`);
  if (dialog337.test(out))
    swap(dialog337, "resume dialog", (_, head, tail) => `${head}...__claudeSkin.props("resume.dialog",{}),${tail}`);
  else
    swap(
      re(`(ID\\(ID,\\{)(?:color:"permission",)?(children:\\[(ID),(ID)\\]\\}\\))(?=,ID\\[\\d+\\]=\\4,ID\\[\\d+\\]=\\3,)`),
      "resume dialog",
      (_, head, tail) => `${head}...__claudeSkin.props("resume.dialog",{color:"permission"}),${tail}`,
    );
  // `ge=ps(Ge())`, in the component's first `let`. 2.1.337: `Te=Gs(ze()),xe=Al(),Ie=_e(dy),…,lt=x===void 0?Te.columns:x`.: the modal's size from the terminal's.
  const viewport = re(`(?<=\\}=ID\\(\\),)(ID)=(ID)\\((ID)\\(\\)\\),(ID=ID\\(\\),ID=ID\\((?:null|ID)\\),[^;]{0,200}?===void 0\\?)\\1\\.columns:`);
  const size = must(out, viewport, "resume viewport")[1] as string;
  swap(viewport, "resume viewport", (_, modal, sized, terminal, mid) =>
    `__csRsTerm=${terminal}(),${modal}=${sized}(__csRsTerm),${mid}__claudeSkin.value("resume.columns",${modal}.columns,{terminal:__csRsTerm.columns}):`,
  );
  swap(re(`(flexDirection:"column",maxHeight:ID-1,)(onKeyDownCapture:)`), "resume frame", (_, head, tail) =>
    `${head}...__claudeSkin.props("resume.frame",{},{columns:${size}.columns,terminal:__csRsTerm.columns}),${tail}`,
  );
  swap(re(`(cursorOffset:ID,isSearchLineUnpadded:!0)\\}`), "resume search box", (_, head) => `${head},filled:__claudeSkin.value("resume.search",void 0)}`);
  return out;
}

/**
 * The hint row under the list:
 * - `value` slots `resume.keyFormat` and `resume.ctrlFormat`: the props the
 *   key hints and the Ctrl hints spread in, stock `{}` and
 *   `{ format: { modCase: "title", charCase: "upper" } }`.
 * - `value` slot `resume.label`: each toggle hint's action, stock
 *   "show all projects", "only show current branch" and the like.
 * - `props` slots `resume.enterHint` and `resume.closeHint`: extra props
 *   for the "enter to resume" and "esc to close" hints. Stock `{}`.
 * - `gate` slot `resume.italic`: whether the hint rows are italic.
 * - `gate` slot `resume.typeHint`: the list's "Type to search".
 * - `props` slot `resume.hintRow`: extra props for the hint row's box, and
 *   `value` slot `resume.hintRows`: the rows the list leaves for it.
 */
export function slotResumeHints(src: string): string | null {
  if (!isPicker(src)) return null;
  if (src.includes('__claudeSkin.value("resume.label",')) return src;
  // 2.1.337: the picker lists its hints as `{on,hint}` items for a shared
  // hint row, which takes no formats, italics or row props. Only the toggle
  // labels and the close hint are left to expose.
  if (src.includes(',hint:"close"}]}),')) {
    let out = each(src, re(`ID\\?"only show current (?:repo|branch|worktree)":"show all (?:projects|branches|worktrees)"`), 3, "resume toggle hints", (all) =>
      `__claudeSkin.value("resume.label",${all})`,
    );
    out = each(out, re(`(\\{on:ID,hint:"close")\\}\\]\\}\\),`), 1, "resume close hint", (_, head) =>
      `${head},...__claudeSkin.props("resume.closeHint",{})}]}),`,
    );
    return out;
  }
  const ctrl = must(src, re(`var (ID)=\\{format:\\{modCase:"title",charCase:"upper"\\}\\}`), "resume ctrl format")[1] as string;
  let out = src;
  const swap = (r: RegExp, n: number, what: string, fn: (...m: string[]) => string): void => {
    out = each(out, r, n, what, fn);
  };
  swap(re(`,(ID)=(ID\\(!1\\)),(ID)=${escape(ctrl)},`), 1, "resume hint formats", (_, key, stock, c) =>
    `,${key}=__claudeSkin.value("resume.keyFormat",${stock}),${c}=__claudeSkin.value("resume.ctrlFormat",${ctrl}),`,
  );
  swap(re(`ID\\?"only show current (?:repo|branch|worktree)":"show all (?:projects|branches|worktrees)"`), 4, "resume toggle hints", (all) =>
    `__claudeSkin.value("resume.label",${all})`,
  );
  swap(/description:"close",format:/, 1, "resume close hint", () => 'description:"close",...__claudeSkin.props("resume.closeHint",{}),format:');
  // 2.1.335: the hints are no longer italic, so there is nothing to gate.
  if (/italic:!0,/.test(out)) swap(/italic:!0,/, 4, "resume italic hints", () => 'italic:__claudeSkin.show("resume.italic"),');
  swap(re(`(!ID&&)("Type to search",)`), 1, "resume typing hint", (_, head, tail) => `${head}__claudeSkin.show("resume.typeHint")&&${tail}`);
  swap(re(`(>=60&&ID\\(ID,\\{chord:"enter",action:"resume")\\}`), 1, "resume enter hint", (_, head) => `${head},...__claudeSkin.props("resume.enterHint",{})}`);
  swap(re(`(marginTop:ID\\?1:0,)(children:ID\\.pending\\?)`), 1, "resume hint row", (_, head, tail) => `${head}...__claudeSkin.props("resume.hintRow",{}),${tail}`);
  swap(re(`(ID)=(Math\\.max\\(ID\\?3:2,ID\\)\\+\\(ID\\?1:0\\)),`), 1, "resume hint rows", (_, n, rows) => `${n}=__claudeSkin.value("resume.hintRows",${rows}),`);
  return out;
}

/** `logic`: the tree select passes a node's `stripe` on to its list option. */
export function logicTreeStripes(src: string): string | null {
  if (src.includes(".node.stripe,")) return src;
  const m = one(src, re(`\\(\\{label:(ID)\\((ID)\\),description:\\2\\.node\\.description,`), "tree option");
  if (!m) return null;
  const at = (m.index as number) + m[0].length;
  return `${src.slice(0, at)}stripe:${m[2]}.node.stripe,${src.slice(at)}`;
}

/**
 * `logic`: the shared search box takes a `filled` prop, box props for a bar
 * with no border. A filled box is borderless, spreads `filled` into both of
 * its boxes, and moves the caret by the bar's paddingX and paddingY.
 * Unset, the box is stock.
 */
export function logicSearchFill(src: string): string | null {
  if (src.includes("filled:__csF,")) return src;
  const props = one(src, re(`borderless:(ID),isSearchLineUnpadded:`), "search box props");
  if (!props || !src.includes('"Search\\u2026"')) return null;
  const borderless = props[1] as string;
  let out = each(src, re(`borderless:(ID),isSearchLineUnpadded:`), 1, "search box props", (_, b) => `borderless:${b},filled:__csF,isSearchLineUnpadded:`);
  out = each(out, re(`(ID)=${escape(borderless)}===void 0\\?!1:${escape(borderless)},`), 1, "search box borderless", (all, flag) =>
    `${flag}=!!__csF||(${all.slice(flag.length + 1, -1)}),`,
  );
  const offsets = re(`,(ID)=(ID)\\?2:0,(ID)=(ID&&!ID\\?1:0),(ID)=\\2\\?1:\\3,`);
  // 2.1.337: no column offset; the caret line is `top+pos.line`, and the
  // boxes pad top and bottom apart, so the filled bar sets both.
  if (!offsets.test(out)) {
    out = each(out, re(`(const ID=)(ID)(\\+(ID)\\.line,)`), 1, "search box caret line", (_, head, top, tail) =>
      `${head}(__csF?__csF.paddingY??0:${top})${tail}`,
    );
    out = each(out, re(`(\\{line:ID,column:)(ID\\.column),`), 1, "search box caret column", (_, head, col) =>
      `${head}${col}+(__csF?__csF.paddingX??0:0),`,
    );
    return each(out, re(`paddingTop:(ID),paddingBottom:(ID),width:`), 2, "search boxes", (_, top, bottom) =>
      `...(__csF?{...__csF,paddingTop:__csF.paddingY??0,paddingBottom:__csF.paddingY??0}:{paddingTop:${top},paddingBottom:${bottom}}),width:`,
    );
  }
  out = each(out, offsets, 1, "search box caret", (_, col, framed, pad, padExpr, line) =>
    `,${col}=${framed}?2:__csF?__csF.paddingX??0:0,${pad}=${padExpr},${line}=${framed}?1:__csF?__csF.paddingY??0:${pad},`,
  );
  const pad = (src.match(offsets) as RegExpMatchArray)[3] as string;
  return each(out, new RegExp(escape(`paddingY:${pad},width:`)), 2, "search boxes", () => `paddingY:${pad},...__csF,width:`);
}

/**
 * `props` slot `modelPicker.options`, stock `{ options }`, ctx
 * `{ focusedValue }`: add a subtle stripe to each model row and mark the
 * keyboard-focused row for a stronger fill.
 */
export function slotModelPickerOptions(src: string): string | null {
  if (src.includes('__claudeSkin.props("modelPicker.options",')) return src;
  if (!src.includes('"Select model"')) return null;
  const picker = one(
    src,
    re("function " + id + "\\(\\{initial:" + id + ",sessionModel:" + id + ",onSelect:" + id + ",onSetDefault:" + id),
    "model picker",
  );
  if (!picker) return null;
  const focused = one(src, re("\\[(" + id + ")," + id + "," + id + "\\]=" + id + "\\(" + id + "\\),\\[" + id + "\\]=" + id + "\\(\\{current:"), "model picker focus");
  const options = one(src, re("options:(" + id + "),columnSizingOptions:"), "model picker options");
  if (!focused || !options) throw new Error("model picker: option props not found");
  const anchor = "options:" + options[1] + ",columnSizingOptions:";
  const hit = one(src, new RegExp(escape(anchor)), "model picker option props");
  if (!hit) throw new Error("model picker: option props not found");
  const replacement =
    '...__claudeSkin.props("modelPicker.options",{options:' +
    options[1] +
    "},{focusedValue:" +
    focused[1] +
    "}),columnSizingOptions:";
  return src.replace(anchor, replacement);
}

/**
 * `value` slot `list.stripe`, ctx `{ index, modelPickerFocus }`: fill behind a
 * compact list option that has `stripe` set. `index` is the row's place in the
 * whole list, from 1, so stripes stay put while the list scrolls.
 */
export function slotListStripes(src: string): string | null {
  if (src.includes('__claudeSkin.value("list.stripe",')) return src;
  const m = one(
    src,
    re(`(let (ID)=ID\\.visibleFromIndex\\+ID\\+1;let ID=[^;]*;let ID=[^;]*;let ID=(ID)\\.disabled===!0;return )((ID)\\(ID,\\{idle:[^]*?\\]\\},String\\(\\3\\.value\\)\\))\\}`),
    "list option",
  );
  if (!m) return null;
  const [all, head, index, opt, el, jsxs] = m as unknown as [string, string, string, string, string, string];
  const box = el.match(re(`children:\\[${escape(jsxs)}\\((ID),\\{flexDirection:"row"`))?.[1] ?? boxName(src);
  if (box === undefined) throw new Error("list option: Box not found");
  const at = m.index as number;
  const row =
    head +
    "((__el)=>" +
    opt +
    ".stripe?" +
    jsxs +
    "(" +
    box +
    ',{width:"100%",backgroundColor:__claudeSkin.value("list.stripe",void 0,{index:' +
    index +
    ",modelPickerFocus:" +
    opt +
    ".__csModelPickerFocus}),children:[__el]},__el.key):__el)(" +
    el +
    ")}";
  return src.slice(0, at) + row + src.slice(at + all.length);
}

// slotResumeLabels before slotResumeRows, whose title anchor is the label
// helper's last line, which slotResumeLabels leaves as it was.
export const patches = [slotResumeLabels, slotResumeRows, slotResumeLayout, slotResumeHints, logicTreeStripes, logicSearchFill, slotModelPickerOptions, slotListStripes];

export const features: Feature[] = [
  {
    name: "resume",
    patches: patches.map((p) => p.name),
    unique: true,
    slots: [
      "resume.meta",
      "resume.project",
      "resume.forks",
      "resume.artifacts",
      "resume.row",
      "resume.rowHeight",
      "resume.layout",
      "resume.width",
      "resume.rowWidth",
      "resume.dialog",
      "resume.columns",
      "resume.frame",
      "resume.search",
      "resume.keyFormat",
      "resume.ctrlFormat",
      "resume.label",
      "resume.closeHint",
      "resume.enterHint",
      "resume.italic",
      "resume.typeHint",
      "resume.hintRow",
      "resume.hintRows",
      "modelPicker.options",
      "list.stripe",
    ],
  },
];
