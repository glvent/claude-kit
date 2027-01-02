// Transcript inset: every transcript row except the user's own prompts sits
// inside a margin on both sides (assistant text, tool rows, tool results,
// notices). Prompts, queued prompts, bash input and slash command rows keep
// the full width. Command output (`<local-command-stdout>`, `<bash-stdout>`)
// arrives as a user message but is not the user's words, so it is inset too.
import { space } from "../../tokens/space.ts";
import type { BundleFeature } from "../feature.ts";

type Block = { type: string; text?: string };
type Message = {
  type: string;
  isCompactSummary?: boolean;
  attachment?: { type?: string };
  message?: { content?: string | Block[] };
};

const COMMAND_OUTPUT = /^\s*<(?:local-command-std|bash-std)/;

/** Whether a transcript row is the user's own words: a prompt, a queued prompt, or bash or slash command input. */
export const isPrompt = (m: Message): boolean => {
  if (m.type === "attachment") return m.attachment?.type === "queued_command";
  if (m.type !== "user" || m.isCompactSummary) return false;
  const content = m.message?.content;
  if (typeof content === "string") return true;
  return Array.isArray(content) && content.some((b) => b.type === "image" || (b.type === "text" && !COMMAND_OUTPUT.test(b.text ?? "")));
};

export const insetMessages = (): BundleFeature => ({
  name: "insetMessages",
  host: [],
  value: { "message.inset": (stock, ctx) => (isPrompt((ctx as { message: Message }).message) ? stock : space.messageInset) },
});
