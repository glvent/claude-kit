import { id, rewrite } from "../lib/rewrite.mjs";

// The agents view takes two static row icons from the spinner's frame list
// (frame 4 for a finished session, frame 1 for one with unread output). With
// tweakcc's braille spinner frames those become stray dots, so use the stock
// glyphs directly.
export const agentIcons = (src) =>
  rewrite(
    src,
    "/*agent-icons*/",
    new RegExp(`function (${id})\\(\\)\\{return (${id})\\(\\)\\[4\\]\\}function (${id})\\(\\)\\{return \\2\\(\\)\\[1\\]\\}`),
    (_, done, _frames, unread) => `function ${done}(){return"\\u273B"}function ${unread}(){return"\\u2722"}`,
  );

// Row summaries are the session's last message as plain text, so markdown
// markers show raw. Drop "**" and backticks along with the tags it already drops.
export const plainSummary = (src) =>
  rewrite(
    src,
    "/*plain-summary*/",
    new RegExp(`(function ${id}\\((${id})\\)\\{return )(${id}\\(${id}\\(\\2\\)\\)\\.replace\\(/<\\\\/\\?\\[\\\\w-\\]\\+>/g," "\\))`),
    (_, head, _arg, body) => `${head}${body}.replace(/\\*\\*|\`/g,"")`,
  );
