import { boxName, id, rewrite } from "../lib/rewrite.mjs";

// Transcript inset: every transcript row except the user's own prompts sits
// inside a 2-column margin on both sides (assistant text, tool rows, tool
// results, notices). Prompts, queued prompts, bash input and slash command
// rows keep the full width. Command output (`<local-command-stdout>`,
// `<bash-stdout>`) arrives as a user message but is not the user's words, so
// it is inset too.
//
// The anchor is the message row's call to the message component. The row
// passes the terminal width as containerWidth, which the message uses as its
// box width, so the inset row passes that width minus the margins.
export const INSET = 2;

const isPrompt = (m) =>
  `(${m}.type==="attachment"&&${m}.attachment?.type==="queued_command"||${m}.type==="user"&&!${m}.isCompactSummary&&` +
  `(typeof ${m}.message?.content==="string"||Array.isArray(${m}.message?.content)&&${m}.message.content.some((b)=>` +
  `b.type==="image"||b.type==="text"&&!/^\\s*<(?:local-command-std|bash-std)/.test(b.text))))`;

export const insetMessages = (src) => {
  const box = boxName(src);
  return rewrite(
    src,
    "/*inset-messages*/",
    new RegExp(
      `(${id})=(${id})\\((${id}),\\{message:(${id}),lookups:(${id}),addMargin:(${id}),joinsTopNotices:(${id}),containerWidth:(${id}),([^{}]*?hasLaterTurn:${id})\\}\\)`,
    ),
    (_, out, jsx, Message, msg, lookups, margin, joins, width, rest) => {
      if (!box) throw new Error("insetMessages: Box not found");
      const row = `${jsx}(${Message},{message:${msg},lookups:${lookups},addMargin:${margin},joinsTopNotices:${joins},containerWidth:inset&&typeof ${width}==="number"?Math.max(1,${width}-${INSET * 2}):${width},${rest}})`;
      return `${out}=((inset)=>{let row=${row};return inset?${jsx}(${box},{flexDirection:"column",paddingX:${INSET},children:row}):row})(!${isPrompt(msg)})`;
    },
  );
};
