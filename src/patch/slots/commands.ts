// Sent slash commands in the transcript: the row that shows the command, and
// the output row under it.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

/**
 * `gate` slot `command.output`, ctx `{ content, command }`: whether the output
 * row under a sent command draws. `content` is the row's raw text, with its
 * `<local-command-stdout>` or `<local-command-stderr>` tags. The legacy row and
 * the system-line row share this component. The gate runs after the memo cache
 * hook, so the hook count never changes. Stock shows the row.
 */
export function slotCommandOutput(src: string): string | null {
  if (src.includes('__veneer.show("command.output",')) return src;
  if (!src.includes(",systemLine:") || !src.includes(",capProseWidth:")) return null;
  const m = one(
    src,
    re(`function ID\\((ID)\\)\\{let ID=ID\\(\\d+\\),\\{content:(ID),addMargin:ID,systemLine:ID,command:(ID),capProseWidth:ID\\}=\\1;`),
    "command output",
  );
  if (!m) return null;
  const end = (m.index as number) + m[0].length;
  return `${src.slice(0, end)}if(!__veneer.show("command.output",{content:${m[2]},command:${m[3]}}))return null;${src.slice(end)}`;
}

/**
 * `fill` slot `command.text`, props `{ text }`: the text of a sent command
 * row, as in `/resume foo`. The row component builds it twice, once after a
 * speaker label and once after the pointer; both are the slot. Stock is the
 * text in the `text` color.
 */
export function slotCommandText(src: string): string | null {
  if (src.includes('__veneer.fill("command.text",')) return src;
  if (!src.includes(",followsSpeakerLabel:")) return null;
  const head = one(src, re(`function ID\\(ID\\)\\{let ID=ID\\(\\d+\\),\\{addMargin:ID,param:ID,followsSpeakerLabel:ID\\}=ID`), "command row");
  if (!head) return null;
  const at = head.index as number;
  // The component runs to the first `}` that the next function follows.
  const close = src.slice(at).search(/\}(?=function )/);
  if (close < 0) throw new Error("command row: end of component not found");
  const body = src.slice(at, at + close + 1);
  const row = body.match(re(`(ID)\\((ID),\\{children:\\[ID," ",(ID)\\(\\2,\\{color:"text",children:(ID)\\}\\)\\]\\}\\)`));
  if (!row) throw new Error("command row: pointer row not found");
  const [, , text, jsx, label] = row as unknown as [string, string, string, string, string];
  const plain = `${jsx}(${text},{color:"text",children:${label}})`;
  const parts = body.split(plain);
  if (parts.length !== 3) throw new Error(`command row: expected two text nodes, found ${parts.length - 1}`);
  const next = parts.join(`__veneer.fill("command.text",{text:${label}},()=>${plain})`);
  return src.slice(0, at) + next + src.slice(at + body.length);
}

export const patches = [slotCommandOutput, slotCommandText];

export const features: Feature[] = [
  { name: "commandOutput", patches: ["slotCommandOutput"], unique: true, slots: ["command.output"] },
  {
    name: "commandGold",
    patches: ["slotCommandText"],
    unique: true,
    slots: ["command.text"],
    requires: ["host:react", "host:jsx", "host:ink"],
  },
];
