// The dialog that asks to approve a plan, as one frame: the plan under its
// title, a rule, then the choices, the chosen one on a fill. Left out: the
// heading, the question, the option numbers and the ctrl+g hint. The number
// keys and ctrl+g still work.
import { PlanBody, PlanChoice, type PlanRow } from "../../components/activity/PlanApproval.tsx";
import { color } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import { space } from "../../tokens/space.ts";
import type { BundleFeature } from "../feature.ts";

type Option = { value: string; label?: unknown; description?: string; row?: PlanRow };
type Mode = "bypassPermissions" | "acceptEdits" | "auto" | "default";

const INDENT = space.planChoicePadX + space.planChoiceIcon;

const MODES: Record<Mode, string> = {
  bypassPermissions: "bypass permissions",
  acceptEdits: "accept edits",
  auto: "use auto mode",
  default: "ask before each edit",
};

/** The options that also clear the context, and the mode each continues in. */
const CLEARS: Record<string, Mode> = {
  "yes-bypass-permissions": "bypassPermissions",
  "yes-auto-clear-context": "auto",
  "yes-accept-edits": "acceptEdits",
};

const approve = (mode: Mode, clear = ""): PlanRow => ({
  icon: glyph.plan[mode],
  label: `Approve, ${clear}${MODES[mode]}`,
  ...(mode === "bypassPermissions" && { danger: true }),
  indent: INDENT,
});

const rowOf = ({ value, label, description }: Option, modes: Record<string, string>): PlanRow | undefined => {
  const clears = CLEARS[value];
  // Stock's label says how full the context is: "Yes, clear context (34% used) and ...".
  if (clears) return approve(clears, `clear context${/ \(\d+% used\)/.exec(String(label))?.[0] ?? ""}, `);
  const mode = modes[value];
  if (mode !== undefined && mode in MODES) return approve(mode as Mode);
  if (value === "ultraplan") return { icon: glyph.plan.cloud, label: "Refine with Ultraplan in the cloud", indent: INDENT };
  if (value === "no")
    return { icon: glyph.plan.feedback, label: "", input: true, ...(description && { hint: "shift+tab approves with this feedback" }), indent: INDENT };
  return undefined;
};

/** Each option with its row. An option this does not know keeps its stock look. */
export const planOptions = (options: Option[], modes: Record<string, string> = {}): Option[] =>
  options.map((option) => {
    const row = rowOf(option, modes);
    if (!row) return option;
    // The row draws the hint itself, and only once there is feedback to send.
    const { description: _, ...rest } = option;
    return { ...rest, row };
  });

const HEADING = /^ {0,3}#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
// A line that would change meaning right under a paragraph: indented code, a
// rule or setext underline, a list not starting at 1, a link definition, a
// table, HTML or another heading.
const NEEDS_GAP = /^(?: {4}|\t| {0,3}(?:-{2,}[ \t]*$|=+[ \t]*$|(?!1[.)])\d+[.)][ \t]|\[[^\]]+\]:|\||<|#{1,6}[ \t]))/;

/**
 * The plan with each heading as a bold line, right above the text it heads.
 * Stock underlines a top heading and leaves a blank row under every heading.
 */
export const planText = (markdown: string): string => {
  const lines = markdown.split("\n");
  const out: string[] = [];
  let fence = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const mark = FENCE.exec(line)?.[1];
    if (fence) {
      if (mark?.startsWith(fence) && line.trim() === mark) fence = "";
      out.push(line);
      continue;
    }
    if (mark) fence = mark;
    const text = HEADING.exec(line)?.[1]?.replaceAll("**", "").trim();
    if (!text) {
      out.push(line);
      continue;
    }
    if (out.length && out.at(-1)?.trim()) out.push("");
    out.push(`**${text}**`);
    let next = i + 1;
    while (next < lines.length && !lines[next]?.trim()) next++;
    if (next === lines.length) break;
    if (NEEDS_GAP.test(lines[next] as string)) out.push("");
    i = next - 1;
  }
  return out.join("\n");
};

type FrameContext = { requestSource?: unknown; yesOrNoOnly: boolean; screenReader: boolean };

export const planApproval = (): BundleFeature => ({
  name: "planApproval",
  host: ["jsx", "jsxs", "useState", "Box", "Text"],
  fill: {
    "plan.body": PlanBody,
    "select.row": PlanChoice,
  },
  props: {
    "plan.choices": (stock) => ({
      ...(stock as object),
      borderStyle: glyph.planFrame,
      borderColor: color.planFrame,
      borderLeft: true,
      borderRight: true,
      borderBottom: true,
      paddingX: space.planPadX,
    }),
  },
  value: {
    // A request from a subagent names who asks, and one that can only be
    // declined has its own choices: both keep the stock dialog.
    "plan.frame": (stock, ctx) => {
      const { requestSource, yesOrNoOnly, screenReader } = ctx as FrameContext;
      return requestSource === undefined && !yesOrNoOnly && !screenReader ? true : stock;
    },
    "plan.options": (stock, ctx) => planOptions(stock as Option[], (ctx as { modes?: Record<string, string> }).modes),
    "plan.text": (stock) => planText(stock as string),
    // The frame's top border, and the margin above it.
    "plan.bodyRows": (_, ctx) => 1 + (ctx as { marginTop: number }).marginTop,
    // Stock counts 5 columns around the field. The frame and the row take both
    // borders, the padding inside them, the fill's padding and the icon.
    "plan.inputChrome": () => 2 * (1 + space.planPadX + space.planChoicePadX) + space.planChoiceIcon - 5,
  },
});
