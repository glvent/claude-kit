// The transcript row's side margins. The message row passes the terminal
// width to the message component as containerWidth, which the message uses as
// its box width; an inset row wraps the message in a padded box and passes
// that width minus both margins. With no bundle the slot gives the stock
// value back.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { boxName } from "../rewrite.ts";

const re = (source: string): RegExp => new RegExp(source.replaceAll("ID", "[$\\w]+"));

/**
 * `value` slot `message.inset`, ctx `{ message }`: the columns of margin on
 * each side of one transcript row. Stock is 0, which draws the row as stock
 * does. `message` is the row's message, as the message component gets it.
 */
export function slotMessageInset(src: string): string | null {
  if (src.includes('__claudeSkin.value("message.inset",')) return src;
  // "Gt=e(Fre,{message:h,lookups:Pe,addMargin:yo,joinsTopNotices:lt,containerWidth:Et,tools:W," ... "hasLaterTurn:$e})"
  // 2.1.337 passes a key after the props: "to=e(Qle,{message:ue,...,hasLaterTurn:xe},yt)"
  const m = one(
    src,
    re(`(ID)=(ID)\\((ID),\\{message:(ID),lookups:(ID),addMargin:(ID),joinsTopNotices:(ID),containerWidth:(ID),([^{}]*?hasLaterTurn:ID)\\}(,ID)?\\)`),
    "message row",
  );
  if (!m) return null;
  const box = boxName(src);
  if (!box) throw new Error("message row: Box not found");
  const [all, out, jsx, Message, msg, lookups, margin, joins, width, rest, key = ""] = m as unknown as string[];
  const row =
    `${jsx}(${Message},{message:${msg},lookups:${lookups},addMargin:${margin},joinsTopNotices:${joins},` +
    `containerWidth:__csX&&typeof ${width}==="number"?Math.max(1,${width}-__csX*2):${width},${rest}}${key})`;
  const at = m.index as number;
  return (
    src.slice(0, at) +
    `${out}=((__csX)=>{let __csRow=${row};return __csX?${jsx}(${box},{flexDirection:"column",paddingX:__csX,children:__csRow}):__csRow})` +
    `(__claudeSkin.value("message.inset",0,{message:${msg}}))` +
    src.slice(at + (all as string).length)
  );
}

export const patches = [slotMessageInset];

export const features: Feature[] = [{ name: "insetMessages", patches: ["slotMessageInset"], unique: true, slots: ["message.inset"] }];
