import { esc, id } from "../rewrite.ts";

// Moves the notices area under the prompt bar (the usage-limit block:
// "Usage limit reached · limit resets …", "Continuing automatically at … · Esc
// to cancel", "/usage-credits to continue now", and the other pinned notices
// such as failing transcript writes) to right above the prompt box. The footer
// stops drawing it, and the prompt stack draws it just before the editor, in
// both of the stack's layouts. Runs after agentPanelAbove, so it lands between
// the agent panel and the editor.
export const limitNoticeAbove = (src: string): string | null => {
  const marker = "/*limit-notice-above*/";
  if (src.includes(marker)) return src;

  // Footer: `D$=e(HZ,{})` ... `VGe=r(ie,{children:[D$,e(sAe,{scope:J,transcript:z,`.
  const footer = new RegExp(
    `(=${id}\\(${id},\\{children:\\[)(${id}),(${id}\\(${id},\\{scope:${id},transcript:${id},turn:${id},chrome:${id},exitMessage:)`,
  );
  const f = src.match(footer);
  if (!f) return null;
  const notices = f[2] as string;
  if (!new RegExp(`(?<![$\\w])${esc(notices)}=${id}\\(${id},\\{\\}\\)`).test(src))
    throw new Error("limitNoticeAbove: notices element anchor not found");

  // `const WX=!Xf&&v0` draws the editor before the footer, `const KGe=Xf&&v0` at the end.
  const pair = src.match(new RegExp(`const (${id})=!(${id})&&(${id})[,;][\\s\\S]{0,4000}?const (${id})=\\2&&\\3[,;]`));
  if (!pair) throw new Error("limitNoticeAbove: editor flag anchor not found");
  const [, before, flag, , after] = pair;

  const stack = new RegExp(
    `(${id}\\(${id},\\{ref:${id},gapRows:${id},isCovered:${id},isWorking:${id},children:\\[[^\\]]*?,)(${esc(before as string)},[^\\]]*?,)(${esc(after as string)}\\]\\}\\))`,
  );
  if (!stack.test(src)) throw new Error("limitNoticeAbove: prompt stack anchor not found");

  return src
    .replace(footer, (_, head, _n, rest) => `${head}${rest}`)
    .replace(stack, (_, head, mid, tail) => `${head}${marker}!${flag}&&${notices},${mid}${flag}&&${notices},${tail}`);
};
