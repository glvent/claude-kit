// The prompt bar: the input's pointer, the bands above and below it, the input
// row between them, and the input's wrap width; the permission mode's icon at
// the bar's left end; and the input's placeholder. The bar's fill and padding
// and the wrap width's inset are the bundle's choice, so the two cannot drift
// apart. With no bundle every slot gives the stock value back.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { boxName, id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Replaces the one match of `r`, which `one` has already found. */
const splice = (src: string, m: RegExpMatchArray, text: string): string => {
  const at = m.index as number;
  return src.slice(0, at) + text + src.slice(at + m[0].length);
};

/**
 * `gate` slot `prompt.pointer`: the pointer and space before the input text.
 * The screen-reader "$" prompt stays.
 */
export function slotPromptPointer(src: string): string | null {
  if (src.includes('__claudeSkin.show("prompt.pointer")')) return src;
  const m = one(src, re(`(\\{children:"\\$\\\\xA0"\\}\\):ID\\(ID,\\{children:)(\\[ID\\.pointer,"\\\\xA0"\\])`), "prompt pointer");
  if (!m) return null;
  return splice(src, m, `${m[1]}__claudeSkin.show("prompt.pointer")?${m[2]}:[]`);
}

/**
 * `props` slot `prompt.band`: the box style of the empty bands above and below
 * the input, which stock draws as the top and bottom rules. Fullscreen takes
 * an earlier `return{}` and has no slot.
 */
export function slotPromptBand(src: string): string | null {
  if (src.includes('__claudeSkin.props("prompt.band",')) return src;
  const m = one(
    src,
    re(`return(\\{borderColor:ID\\(ID\\),borderStyle:(?:undefined|"round"|"single"),borderLeft:!1,borderRight:!1,borderBottom:![01]\\})`),
    "prompt band",
  );
  if (!m) return null;
  return splice(src, m, `return __claudeSkin.props("prompt.band",${m[1]})`);
}

// The viewport height that follows the wrap width: `,h=fullscreen()?Math.max(`. tweakcc 4.5.0's
// fix-input-task-list-overflow wraps it in an arrow it calls at once: `,h=((v,t,b)=>fullscreen()?Math.max(`.
const HEIGHT = `(?=,ID=(?:\\(\\([^)]*\\)=>)?ID\\(\\)\\?Math\\.max\\()`;
// The input's wrap width: `fullscreen?Math.max(min,a-b):x-y`, just before the viewport height.
const WRAP = `=(ID)\\?Math\\.max\\((ID),(ID)-(ID)\\):(ID)-(ID)${HEIGHT}`;
const inset = (fullscreen: boolean): string => `__claudeSkin.value("prompt.inset",0,{fullscreen:${fullscreen ? "!0" : "!1"}})`;
// The same width once slotPromptWrap has run, in parentheses so the mode icon can take its width off.
const WRAPPED = `=\\((ID)\\?Math\\.max\\(ID,ID-ID-${escape(inset(true))}\\):ID-ID-${escape(inset(false))}\\)`;

/**
 * `value` slot `prompt.inset`, ctx `{ fullscreen }`: columns taken off the
 * input's wrap width, for the bar's padding. Stock is 0.
 */
export function slotPromptWrap(src: string): string | null {
  if (src.includes('__claudeSkin.value("prompt.inset",')) return src;
  const m = one(src, re(WRAP), "prompt wrap");
  if (!m) return null;
  const [, flag, min, a, b, x, y] = m as unknown as [string, string, string, string, string, string, string];
  return splice(src, m, `=(${flag}?Math.max(${min},${a}-${b}-${inset(true)}):${x}-${y}-${inset(false)})`);
}

/**
 * `props` slot `prompt.row`, ctx `{ fullscreen }`: extra props for the row
 * that holds the input, between the two bands. Stock is `{}`. `fullscreen` is
 * the flag the wrap width tests, read from either form of it.
 */
export function slotPromptRow(src: string): string | null {
  if (src.includes('__claudeSkin.props("prompt.row",')) return src;
  const m = one(
    src,
    re(
      `(\\?ID\\(ID,\\{width:ID-1,flexShrink:0\\}\\):ID,[^;]*;else ID=ID\\[\\d+\\];let ID;if\\([^)]*\\)ID=ID\\(ID,\\{)(flexDirection:"row",width:"100%",children:\\[)`,
    ),
    "prompt row",
  );
  if (!m) return null;
  const flag = (src.match(re(WRAP)) ?? src.match(re(WRAPPED)))?.[1];
  if (flag === undefined) throw new Error("prompt row: wrap width not found");
  return splice(src, m, `${m[1]}...__claudeSkin.props("prompt.row",{},{fullscreen:${flag}}),${m[2]}`);
}

/**
 * `value` slot `mode.icon`, ctx `{ mode, symbol }`: the permission mode's icon
 * at the left end of the bar, before the "!" of bash mode, in the mode's
 * color. `symbol` is the host's symbol for the mode. Stock is "", no icon,
 * and the prefix draws as stock. The wrap width loses the icon and its space,
 * counted in code points; needs slotPromptWrap's form of the width. The icon's
 * column is unselectable from the left edge down the input's full height, as
 * stock does for its pointer, so a mouse selection covers only the text.
 */
export function slotModeIcon(src: string): string | null {
  if (src.includes("function __VnModeLead(")) return src;
  const label = one(
    src,
    re(
      `function ID\\((ID)\\)\\{let ID=ID\\(14\\),\\{mode:ID,bare:ID,children:ID\\}=\\1,ID;` +
        `if\\([^)]*\\)ID=(ID)\\(ID\\),[^;]*;else [^;]*;let ID;` +
        `if\\([^)]*\\)ID=(ID)\\(ID\\),[^;]*;else [^;]*;let ID;` +
        `if\\([^)]*\\)ID=(ID)\\((ID),\\{"aria-hidden":!0,children:\\[ID," "\\]\\}\\)`,
    ),
    "mode label",
  );
  if (!label) return null;
  const [, , color, symbol, jsxs, text] = label as unknown as [string, string, string, string, string, string];
  const hook = src.match(re(`(ID)\\(\\(ID\\)=>ID\\.toolPermissionContext\\.mode\\)`))?.[1];
  if (hook === undefined) throw new Error("mode icon: mode selector not found");
  const prefix = one(src, re(`=(ID)\\((ID,\\{mode:(ID),isLoading:ID,viewingAgentName:ID,viewingAgentColor:ID\\}\\))(?=,)`), "mode prefix");
  if (!prefix) throw new Error("mode icon: prompt prefix not found");
  const wrap = one(src, re(`${WRAPPED}${HEIGHT}`), "mode wrap");
  if (!wrap) throw new Error("mode icon: wrap width not found; slotPromptWrap runs first");
  const box = boxName(src);
  if (box === undefined) throw new Error("mode icon: Box not found");
  const helpers =
    `function __csModeSel(a){return a.toolPermissionContext.mode}` +
    `function __csModeIcon(__csMode,__csInput){return __claudeSkin.value("mode.icon","",{mode:__csMode,input:__csInput,symbol:${symbol}(__csMode)})}` +
    `function __VnModeLead(__csProps){let __csMode=${hook}(__csModeSel),__csIcon=__csModeIcon(__csMode,__csProps.input);` +
    `return __csIcon?${jsxs}(${box},{flexShrink:0,alignSelf:"stretch",noSelect:"from-left-edge",children:[${jsxs}(${text},{"aria-hidden":!0,color:__claudeSkin.value("mode.iconColor",${color}(__csMode),{mode:__csMode,input:__csProps.input}),children:[__csIcon," "]}),__csProps.children]}):__csProps.children}` +
    `function __csModeWidth(){let __csMode=${hook}(__csModeSel),__csIcon=__csModeIcon(__csMode);return __csIcon?[...__csIcon].length+1:0}`;
  const [, jsx, rest, input] = prefix as unknown as [string, string, string, string];
  // Back to front, so each match's index still holds.
  const edits = [
    { m: label, text: helpers + label[0] },
    { m: prefix, text: `=${jsx}(__VnModeLead,{input:${input},children:${jsx}(${rest}})` },
    { m: wrap, text: `${wrap[0]}-__csModeWidth()` },
  ].sort((p, q) => (q.m.index as number) - (p.m.index as number));
  return edits.reduce((s, e) => splice(s, e.m, e.text), src);
}

/**
 * `gate` slot `prompt.shellPrefix`: the "!" stock draws before the input in
 * shell mode. With the gate closed the input has no prefix there, and the
 * mode icon can stand in for it.
 */
export function slotShellPrefix(src: string): string | null {
  if (src.includes('__claudeSkin.show("prompt.shellPrefix")')) return src;
  if (!src.includes('color:"bashBorder",dimColor:')) return null;
  const m = one(src, re(`\\?(ID\\(ID,\\{color:"bashBorder",dimColor:ID,children:"!\\\\xA0"\\}\\))`), "shell prefix");
  if (!m) return null;
  return splice(src, m, `?(__claudeSkin.show("prompt.shellPrefix")?${m[1]}:null)`);
}

/**
 * `gate` slot `prompt.banner`: the rules with a banner in them (the viewed
 * agent, a tmux hint, the session's title) drawn in place of the bands. With
 * the gate closed the prompt takes the bands' branch.
 */
export function slotPromptBanner(src: string): string | null {
  if (src.includes('__claudeSkin.show("prompt.banner")')) return src;
  if (!src.includes("{banner:")) return null;
  const m = one(
    src,
    re(`if\\((ID)&&!(ID)\\)\\{(?=let ID;if\\([^)]*\\)ID=\\[ID,ID\\]\\.filter\\(Boolean\\)[^]{0,800}?\\{banner:\\1,columns:)`),
    "prompt banner",
  );
  if (!m) return null;
  return splice(src, m, `if(${m[1]}&&!${m[2]}&&__claudeSkin.show("prompt.banner")){`);
}

/** `value` slot `prompt.placeholder`: the "Try …" example in an empty input. */
export function slotPlaceholder(src: string): string | null {
  // 2.1.335: the text moved into a built-in plugin, and the index is `Math.abs(hash)>>>8`.
  if (src.includes('__claudeSkin.value("prompt.placeholder",')) return src;
  const m = one(src, re('return(`Try "\\$\\{ID\\[\\((?:Math\\.abs\\(ID\\)|ID)>>>8\\)%ID\\.length\\]\\}"`)'), "placeholder");
  if (!m) return null;
  return splice(src, m, `return __claudeSkin.value("prompt.placeholder",${m[1]})`);
}

// slotPromptWrap before slotModeIcon, whose wrap anchor is its output.
// slotModeIcon before slotPromptRow, which takes one of the module's
// `Box(…,{flexDirection:` calls that boxName counts.
export const patches = [slotPromptPointer, slotPromptBand, slotPromptWrap, slotModeIcon, slotShellPrefix, slotPromptRow, slotPlaceholder, slotPromptBanner];

export const features: Feature[] = [
  {
    name: "promptBar",
    patches: ["slotPromptPointer", "slotPromptBand", "slotPromptRow", "slotPromptWrap", "slotPromptBanner"],
    unique: true,
    slots: ["prompt.pointer", "prompt.band", "prompt.row", "prompt.inset", "prompt.banner"],
  },
  {
    name: "modeIcon",
    patches: ["slotModeIcon", "slotShellPrefix"],
    requires: ["promptBar"],
    unique: true,
    slots: ["mode.icon", "mode.iconColor", "prompt.shellPrefix"],
  },
  { name: "placeholder", patches: ["slotPlaceholder"], unique: true, slots: ["prompt.placeholder"] },
];
