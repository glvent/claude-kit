// The engine's render hook, which draws every component that plugins can
// hook (tool rows, prompts, replies, the spinner, the turn-end line), and the
// band above the prompt box.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/** The components whose rows run through the render hook, as `render.<name>` slots. */
export const RENDER_COMPONENTS = [
  "AssistantMessage",
  "CommandOutput",
  "Spinner",
  "ToolGroup",
  "ToolProgress",
  "ToolResult",
  "ToolUse",
  "TurnDuration",
  "UserMessage",
] as const;

/**
 * `fill` slots `render.<component>`, props `{ input, props, stock }`: the row a
 * hookable component draws. `input` is the engine's render input
 * (`{ surface, component, requestId, props, viewport }`); `stock(nextInput?)`
 * draws the engine's row, from `nextInput` when given. A component with no
 * fill runs the engine's hook inline, as before.
 */
export function slotRender(src: string): string | null {
  if (src.includes("=>__claudeSkin.render(")) return src;
  if (!src.includes(").node;")) return null;
  const m = one(src, re(`var (ID)=\\((ID),(ID),(ID)\\)=>(ID)\\(\\2,\\3,\\4\\)\\.node;`), "render hook");
  if (!m) return null;
  const [all, name, o, s, l, draw] = m as unknown as [string, string, string, string, string, string];
  const at = m.index as number;
  const next = `var ${name}=(${o},${s},${l})=>__claudeSkin.render(${o},${s},${l},(${o},${s},${l})=>${draw}(${o},${s},${l}).node);`;
  return src.slice(0, at) + next + src.slice(at + all.length);
}

/**
 * `fill` slot `prompt.above`, props `{ draft }`: the band above the prompt
 * box (surveys, plugin rows). `draft` is the prompt box's store; its state
 * holds the typed text as `value`. Stock is the engine's band.
 */
export function slotPromptAbove(src: string): string | null {
  if (src.includes('__claudeSkin.fill("prompt.above",')) return src;
  if (!src.includes(",onHoldsBandChange:")) return null;
  const head = one(src, re(`function ID\\(ID\\)\\{let ID=ID\\(\\d+\\),\\{slot:ID,turn:ID,transcript:ID,draft:(ID),submit:ID,scope:ID\\}=ID`), "prompt band");
  if (!head) return null;
  const draft = head[1] as string;
  const at = head.index as number;
  // 2.1.337 draws the site's component directly: `e(z9e,{survey:io,…})`.
  const site = re(`(ID)\\((?:ID\\.AbovePromptSite|ID),\\{survey:ID,working:ID,setInputValue:${draft.replace(/\$/g, "\\$")}\\.replaceValue,onHoldsBandChange:ID\\}\\)`, "g");
  const rest = src.slice(at);
  const found = [...rest.matchAll(site)];
  if (found.length !== 1) throw new Error(`prompt band: expected one AbovePromptSite, found ${found.length}`);
  const [el] = found as [RegExpMatchArray];
  const from = at + (el.index as number);
  const wrapped = `__claudeSkin.fill("prompt.above",{draft:${draft}},()=>${el[0]})`;
  return src.slice(0, from) + wrapped + src.slice(from + el[0].length);
}

export const patches = [slotRender, slotPromptAbove];

export const features: Feature[] = [
  {
    name: "render",
    patches: ["slotRender"],
    unique: true,
    slots: RENDER_COMPONENTS.map((c) => `render.${c}`),
    requires: ["host:react", "host:jsx"],
  },
  {
    name: "promptAbove",
    patches: ["slotPromptAbove"],
    unique: true,
    slots: ["prompt.above"],
    requires: ["host:react", "host:jsx", "host:ink"],
  },
];
