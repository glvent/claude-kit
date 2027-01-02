// What Claude Code prints on its way out. The slots expose things and make no
// look decisions; with no bundle every slot gives the stock value back.
import type { Feature } from "../../../types.ts";
import { one } from "../../inject.ts";

const GATE = '__claudeSkin.show("exit.resumeHint")';

/**
 * `gate` slot `exit.resumeHint`, no context: false skips the dim
 * "Resume this session with:" block, local and cloud, that Claude Code
 * prints to stdout when it exits. Stock is true.
 */
export function slotExitResumeHint(src: string): string | null {
  if (src.includes(GATE)) return src;
  if (!src.includes("printResumeHint(){")) return null;
  const m = one(src, /printResumeHint\(\)\{if\(this\.resumeHintPrinted\)return;/, "printResumeHint");
  if (!m) return null;
  const at = (m.index as number) + m[0].length;
  return `${src.slice(0, at)}if(!${GATE})return;${src.slice(at)}`;
}

export const patches = [slotExitResumeHint];

export const features: Feature[] = [{ name: "exitResumeHint", patches: ["slotExitResumeHint"], unique: true, slots: ["exit.resumeHint"] }];
