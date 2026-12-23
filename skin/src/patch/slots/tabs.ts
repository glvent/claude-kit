// The agents view's attach loop: when an attached background session detaches
// with a message, a slot may name another session to open instead of the list.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);
const lit = (name: string): string => name.replaceAll("$", "\\$");

const need = (m: RegExpMatchArray | null, what: string): RegExpMatchArray => {
  if (!m) throw new Error(`tabs: ${what} not found`);
  return m;
};

/**
 * `value` slot `tabs.target`, ctx `{ msg }`: the job id to open after a
 * session detaches with the message `msg`, or undefined for the list. Stock
 * is undefined. The loop reloads the jobs, queues the open the way a picked
 * row does, and skips drawing the list in between.
 */
export function slotTabsTarget(src: string): string | null {
  if (src.includes('__claudeSkin.value("tabs.target",')) return src;
  if (!src.includes('("fleet_view_open")}') || !src.includes(".seedJobs(await ")) return null;
  // Before the loop: the queued open, the jobs cache, its loader and the options.
  // 2.1.335 declares the queued open first in a longer `let` list.
  const pre = one(
    src,
    re(`let (ID)(?:,[^;]*)?;if\\((ID)!==void 0\\)\\{if\\((ID)\\.jobs===null\\)\\3\\.seedJobs\\(await (ID)\\(void 0,(ID)\\?\\.storageV5\\)\\);`),
    "agents view jobs",
  );
  if (!pre) return null;
  const [, next, , jobs, load, opts] = pre as unknown as [string, string, string, string, string, string];
  // Whether the loop returns to its caller after this attach, rather than to the list.
  const [, back] = need(one(src, re(`if\\(ID\\.type==="open"&&ID\\.job\\.id!==ID\\)(ID)=!1;`), "agents view back"), "agents view back");
  const end = need(
    one(src, re(`else\\{if\\((ID)\\.msg\\)(ID)\\.setError\\(\\1\\.msg\\);(ID)\\("fleet_view_open"\\)\\}`), "agents view detach"),
    "agents view detach",
  );
  const [endAll, result, list, track] = end as unknown as [string, string, string, string];
  // The list redraw after an attach, which a queued open skips the way a native tab switch does.
  // 2.1.335 puts a team-open branch ahead of the tab switch.
  const redraw = need(one(src, re(`\\(\\);(?=let ID=!1;(?:if\\(ID\\)ID=\\{type:"team"\\},ID=ID\\.job\\.id;else )?if\\(ID&&!${lit(back as string)}&&ID\\(\\)\\)\\{if\\(ID=await )`), "agents view redraw"), "agents view redraw");
  const [, restore] = need(one(src, re(`ID\\("\\[PERF:bg-remount-start\\]"\\),(ID)\\(\\)`), "agents view restore"), "agents view restore");

  const endAt = end.index as number;
  const redrawAt = (redraw.index as number) + 3;
  if (redrawAt < endAt) throw new Error("tabs: agents view redraw before the detach");
  const opened =
    `else{let __csTab=__claudeSkin.value("tabs.target",void 0,{msg:${result}.msg});` +
    `if(__csTab!==void 0){let __csJobs=await ${load}(void 0,${opts}?.storageV5).catch(()=>null);if(__csJobs)${jobs}.seedJobs(__csJobs);` +
    `let __csJob=${jobs}.jobs?.find((j)=>j.id===__csTab);` +
    `if(__csJob)${next}={type:"open",job:__csJob},${back}=!1,${list}.setError(null);else ${list}.setError(${result}.msg)}` +
    `else if(${result}.msg)${list}.setError(${result}.msg);${track}("fleet_view_open")}`;
  const skip = `if(${next}!==void 0){${restore}();continue}`;
  return src.slice(0, endAt) + opened + src.slice(endAt + endAll.length, redrawAt) + skip + src.slice(redrawAt);
}

export const patches = [slotTabsTarget];

export const features: Feature[] = [{ name: "tabs", patches: ["slotTabsTarget"], unique: true, slots: ["tabs.target"] }];
