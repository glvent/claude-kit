// The footer under the prompt: the permission mode's box and label, the
// "shift+tab to cycle" hint, the idle agents pill, and "esc to interrupt",
// each a slot the bundle decides on, and the hint and status on one row, a
// `logic` rewrite.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/** Throws unless `r` matches `src` exactly once. */
const once = (src: string, r: RegExp, what: string): void => {
  const n = src.match(new RegExp(r.source, "g"))?.length ?? 0;
  if (n !== 1) throw new Error(`${what}: ${n} matches`);
};

/**
 * `value` slot `mode.label`, ctx `{ mode }`: the mode's name in its label
 * ("bypass permissions"). `value` slot `mode.suffix`: the " on" after it.
 */
export function slotModeLabel(src: string): string | null {
  if (src.includes('__claudeSkin.value("mode.label",')) return src;
  const m = one(src, re(`=(ID\\((ID)\\))(,ID\\[6\\]=ID,ID\\[7\\]=ID;else ID=ID\\[7\\];const ID=)(ID\\?"":" on")`), "mode label");
  if (!m) return null;
  const at = m.index as number;
  const [all, label, mode, mid, suffix] = m;
  return `${src.slice(0, at)}=__claudeSkin.value("mode.label",${label},{mode:${mode}})${mid}__claudeSkin.value("mode.suffix",${suffix})${src.slice(at + all.length)}`;
}

const CYCLE = `ID\\(\\{chord:ID,action:"cycle",parens:!0,format:\\{keyCase:"lower"\\}\\}\\)`;

/**
 * `gate` slot `mode.cycleHint`: the "(shift+tab to cycle)" hint, both in the
 * narrow layout's hint string and after the mode in the narrow mode box.
 */
export function slotCycleHint(src: string): string | null {
  if (src.includes('__claudeSkin.show("mode.cycleHint")')) return src;
  const narrow = re(`((?:let |,|\\))ID=ID==="cycle"&&!ID\\?)(${CYCLE})`);
  if (!narrow.test(src)) return null;
  const row = re(`children:((?:ID&&){2,}ID\\(ID,\\{dimColor:!0,children:\\[" ",ID\\(ID,${CYCLE.replace("ID\\(", "")}\\]\\}\\))`);
  once(src, narrow, "cycle hint: narrow hint");
  once(src, row, "cycle hint: mode row");
  return src
    .replace(narrow, (_, head, hint) => `${head}(__claudeSkin.show("mode.cycleHint")?${hint}:"")`)
    .replace(row, (_, hint) => `children:__claudeSkin.show("mode.cycleHint")&&${hint}`);
}

/** `gate` slot `footer.mode`: the mode box, in both footer layouts. */
export function slotFooterMode(src: string): string | null {
  if (src.includes('__claudeSkin.show("footer.mode")&&')) return src;
  const wide = re(`(ID=)(ID&&ID\\?ID\\(ID,\\{flexShrink:0,children:\\[ID\\(ID,\\{mode:ID\\}\\),ID\\]\\},"mode"\\):null)`);
  if (!wide.test(src)) return null;
  const narrow = re(`(ID=)(ID&&ID\\?ID\\(ID,\\{flexShrink:0,children:ID\\(ID,\\{mode:ID,children:)`);
  once(src, wide, "footer mode: wide footer");
  once(src, narrow, "footer mode: narrow footer");
  const gate = (_: string, head: string, box: string): string => `${head}__claudeSkin.show("footer.mode")&&${box}`;
  return src.replace(wide, gate).replace(narrow, gate);
}

/** `gate` slot `footer.agents`: the idle agents pill's "↓ for agents". */
export function slotAgentsHint(src: string): string | null {
  if (src.includes('||!__claudeSkin.show("footer.agents")?')) return src;
  const m = one(src, re(`(ID=ID)(\\?null:ID\\(ID,\\{dimColor:!0,children:\\[ID," for agents"\\]\\}\\))`), "agents hint");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}||!__claudeSkin.show("footer.agents")${m[2]}${src.slice(at + m[0].length)}`;
}

/** `gate` slot `footer.interrupt`: "esc to interrupt". Esc still interrupts. */
export function slotInterruptHint(src: string): string | null {
  if (src.includes('&&__claudeSkin.show("footer.interrupt")?')) return src;
  const m = one(
    src,
    re(`(ID)(\\?\\[(ID)\\(ID,\\{dimColor:!0,children:\\3\\(ID,\\{chord:ID,action:"interrupt",format:\\{keyCase:"lower"\\}\\}\\)\\},"esc"\\)\\]:\\[\\])`),
    "interrupt hint",
  );
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}&&__claudeSkin.show("footer.interrupt")${m[2]}${src.slice(at + m[0].length)}`;
}

/** `gate` slot `footer.shell`: "! for shell mode" in the footer while in shell mode. */
export function slotShellHint(src: string): string | null {
  if (src.includes('__claudeSkin.show("footer.shell")')) return src;
  if (!src.includes('"! for shell mode"')) return null;
  const m = one(src, re(`((?:\\(|,)ID==="bash"\\)\\{let ID;if\\(ID\\[\\d+\\]===ID\\)ID=)(ID\\(ID,\\{color:"bashBorder",children:"! for shell mode"\\}\\))`), "shell hint");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}(__claudeSkin.show("footer.shell")?${m[2]}:null)${src.slice(at + m[0].length)}`;
}

/**
 * `gate` slot `footer.pr`: the PR link, or the "gh auth login for PR status"
 * hint, in the footer's status row. The poller that finds the PR still runs.
 */
export function slotFooterPr(src: string): string | null {
  if (src.includes('=__claudeSkin.show("footer.pr")&&')) return src;
  if (!src.includes("!==null||")) return null;
  const m = one(src, re(`(ID=ID\\(ID\\),(ID)=ID\\(ID\\),(ID)=ID\\(ID\\),ID=)(ID&&\\(\\2!==null\\|\\|\\3\\);)`), "footer pr");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}__claudeSkin.show("footer.pr")&&${m[4]}${src.slice(at + m[0].length)}`;
}

/**
 * `gate` slot `footer.prLink`: the PR's entry in the footer's link list, which
 * draws when the status row does not. Gated off, the entry is removed.
 */
export function slotFooterPrLink(src: string): string | null {
  if (src.includes('||!__claudeSkin.show("footer.prLink"))return null;')) return src;
  if (!src.includes('="current-pr";function ')) return null;
  const m = one(src, re(`(="current-pr";function ID\\((ID),(ID)\\)\\{if\\(!\\2\\|\\|!\\3)(\\)return null;)`), "footer pr link");
  if (!m) return null;
  const at = m.index as number;
  return `${src.slice(0, at)}${m[1]}||!__claudeSkin.show("footer.prLink")${m[4]}${src.slice(at + m[0].length)}`;
}

/**
 * `logic`: the footer's hint and status share one row, hint first at its own
 * width, the status after it, free to truncate. Stock stacks them in a
 * column. The hint sits flush with the prompt bar's left edge: its box takes
 * back the footer's horizontal padding on the left and gives it back on the
 * right, so the status does not slide over the hint's end. Each of the hint's
 * returns ends with the separator (`value` slot `footer.separator`), so an
 * empty hint leaves none, and the hint's blank placeholder rows go.
 */
export function logicFooterRow(src: string): string | null {
  if (src.includes('__claudeSkin.value("footer.separator",')) return src;
  // The column shape alone also matches other modules once `,!1` is optional.
  if (!re(`ID\\(ID(?:\\.FooterHintLine)?,\\{exitMessage:ID,row1Hint:`).test(src)) return null;
  // 2.1.335 drops the trailing `,!1` from the column's children.
  const column = re(`(ID\\((ID),\\{flexDirection:)"column"(,flexShrink:1,(?:paddingBottom:ID,)?children:\\[)(ID),(ID)((?:,!1)?\\]\\}\\))`);
  const m = one(src, column, "footer row");
  if (!m) return null;
  const pick = (what: string, ...rs: RegExp[]): RegExpMatchArray => {
    for (const r of rs) {
      const hit = src.match(r);
      if (hit) return hit;
    }
    throw new Error(`footer row: ${what} not found`);
  };
  // 2.1.337 renders the hint line as a component of its own, not a member.
  const jsx = pick("hint line", re(`(ID)\\(ID(?:\\.FooterHintLine)?,\\{exitMessage:ID,row1Hint:`))[1] as string;
  const gutter = pick("gutter", re(`paddingX:(ID),columnGap:`))[1] as string;
  const blank = re(`return ID\\?(ID)\\((ID),\\{children:" "\\}\\):null`, "g");
  // 2.1.337 is compiled with memo caches: the blank row is a `&&` operand.
  const [, e, text] = pick("blank row", new RegExp(blank.source), re(`=ID&&(ID)\\((ID),\\{children:" "\\}\\)`));
  const sep = `${e}(${text},{dimColor:!0,children:__claudeSkin.value("footer.separator"," \\u2022 ")})`;
  if (src.match(new RegExp(blank.source))) {
    // The row with only the mode in it, and the two ends of the hint's row.
    // 2.1.332 ends the row with a fragment variable instead of the ref'd box,
    // and keeps the plain row in a variable it returns beside an overlay.
    const modeOnly = re(`if\\((ID)&&(ID)\\)return (ID\\(ID,\\{height:1,overflow:"hidden",children:)(ID)\\}\\);let`);
    const copperTail = re(`(,(?:ID\\?ID\\(ID,\\{ref:ID,flexShrink:0,children:ID\\}\\):)?ID)(\\]\\}\\)\\}let ID=ID\\.map\\()`);
    const plainTail = re(
      `(ID\\.length>0&&ID\\(ID,\\{wrap:"truncate",children:ID\\(ID,\\{children:ID\\}\\)\\}\\))(\\]\\}\\)(?:\\}function ID\\(|;return ID\\(ID,\\{children:\\[ID,))`,
    );
    for (const [what, r] of [["mode-only row", modeOnly], ["row end", copperTail], ["plain row end", plainTail]] as const) pick(what, r);
    // 2.1.332 draws the empty row inline instead of through the blank return.
    const emptyRow = re(`(let (ID)=ID\\.length===0&&![^;]*;if\\(\\2)&&!ID(\\)return null;)`);
    return rowSwap(src, m, jsx, gutter)
      .replace(blank, "return null")
      .replace(emptyRow, (_, h, _empty, t) => `${h}${t}`)
      .replace(modeOnly, (_, a, b, h, mode) => `if(${a}&&${b})return ${h}[${mode},${sep}]});let`)
      .replace(copperTail, (_, h, t) => `${h},${sep}${t}`)
      .replace(plainTail, (_, h, t) => `${h},${sep}${t}`);
  }
  // 2.1.337 is compiled with memo caches. Both rows (with PR links and
  // plain) cache the mode-only box on the mode alone, and their children are
  // plain variables.
  const blank337 = re(`(ID)=ID\\?ID\\(ID,\\{children:" "\\}\\):null`);
  const modeOnly = re(`(if\\(ID&&(ID)\\)\\{let (ID);if\\(ID\\[\\d+\\]!==\\2\\)\\3=ID\\(ID,\\{height:1,overflow:"hidden",children:)(\\2)(\\}\\))`, "g");
  const linkTail = re(`(ID\\(ID,\\{height:1,overflow:"hidden",maxWidth:ID,children:\\[ID,null,ID,ID)(\\]\\}\\))`);
  const plainTail = re(`(ID\\(ID,\\{ref:ID,height:1,overflow:"hidden",children:\\[ID(?:,ID)+)(\\]\\}\\))`);
  const emptyRow = re(`(let ID=ID\\.length===0&&![^;]*;if\\(ID)&&!ID(\\)\\{return null\\})`);
  for (const [what, r] of [["blank row", blank337], ["row end", linkTail], ["plain row end", plainTail], ["empty row", emptyRow]] as const) {
    if (!one(src, r, `footer row: ${what}`)) throw new Error(`footer row: ${what} not found`);
  }
  if ([...src.matchAll(modeOnly)].length !== 2) throw new Error("footer row: expected 2 mode-only rows");
  return rowSwap(src, m, jsx, gutter)
    .replace(blank337, "$1=null")
    .replace(emptyRow, (_, h, t) => `${h}${t}`)
    .replace(modeOnly, (_, h, _mode, _v, mode, t) => `${h}[${mode},${sep}]${t}`)
    .replace(linkTail, (_, h, t) => `${h},${sep}${t}`)
    .replace(plainTail, (_, h, t) => `${h},${sep}${t}`);
}

function rowSwap(src: string, m: RegExpMatchArray, jsx: string, gutter: string): string {
  const at = m.index as number;
  const [all, head, box, mid, status, hint, tail] = m as unknown as [string, string, string, string, string, string, string];
  const row = `${head}"row"${mid}${jsx}(${box},{flexShrink:0,marginLeft:-${gutter},marginRight:${gutter},children:${hint}}),${status}${tail}`;
  return src.slice(0, at) + row + src.slice(at + all.length);
}

// slotFooterMode first: its narrow anchor is the stock mode box, before
// slotCycleHint gates the hint inside it.
export const patches = [
  slotModeLabel,
  slotFooterMode,
  slotCycleHint,
  slotAgentsHint,
  slotInterruptHint,
  slotShellHint,
  slotFooterPr,
  slotFooterPrLink,
  logicFooterRow,
];

export const features: Feature[] = [
  {
    name: "modeLabel",
    patches: ["slotModeLabel", "slotFooterMode", "slotCycleHint"],
    unique: true,
    slots: ["mode.label", "mode.suffix", "mode.cycleHint", "footer.mode"],
  },
  { name: "agentsHint", patches: ["slotAgentsHint"], unique: true, slots: ["footer.agents"] },
  { name: "interruptHint", patches: ["slotInterruptHint"], unique: true, slots: ["footer.interrupt"] },
  { name: "shellHint", patches: ["slotShellHint"], unique: true, slots: ["footer.shell"] },
  { name: "footerPr", patches: ["slotFooterPr", "slotFooterPrLink"], unique: true, slots: ["footer.pr", "footer.prLink"] },
  { name: "footerRow", patches: ["logicFooterRow"], unique: true, slots: ["footer.separator"] },
];
