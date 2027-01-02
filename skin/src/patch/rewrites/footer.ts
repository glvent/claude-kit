import { id, rewrite } from "../rewrite.ts";

// Drops "↓ to manage" (and "↓ resume subagent") from the footer while agents run.
// ↓ still selects the agent panel. Each place that draws it keeps only its
// "view tasks" case, so the hint slot stays claimed and no other hint moves in:
// - the hint branches `Sd==="manage"&&Oc&&(!Et||ii)` and `...&&!Oc&&(!Et||ii)`
// - the hint list's `if(...&&(!Et||ii))qa.push(...,"manage-tasks")`
// - the busy hint's `kn&&zc&&e(Ce,{chord:"down",action:An})`, which goes
export const hideManageHint = (src: string): string | null => {
  const marker = "/*hide-manage-hint*/";
  if (src.includes(marker)) return src;
  // `An=Hn?"resume subagent":"manage"`
  const action = src.match(new RegExp(`(${id})=${id}\\?"resume subagent":"manage"`))?.[1]?.replace(/\$/g, "\\$");
  if (!action) return null;
  const gates = new RegExp(`(${id}==="manage"&&!?${id}&&)\\(!(${id})\\|\\|(${id})\\)`, "g");
  const list = new RegExp(
    `\\(!(${id})\\|\\|(${id})\\)\\)(${id}\\.push\\(${id}\\(${id},\\{dimColor:!0,children:\\1\\?[^"]*"view tasks"[^}]*\\}\\}\\):${id}\\(${id},\\{chord:"down",action:${action}\\}\\)\\},"manage-tasks"\\))`,
  );
  // 2.1.337 memoizes the list item: `(!Mt||Ps)){let Ec;if(...)Ec=e(o,{...},"manage-tasks")`.
  const list337 = new RegExp(
    `\\(!(${id})\\|\\|(${id})\\)\\)(\\{let ${id};if\\([^{]*\\)${id}=${id}\\(${id},\\{dimColor:!0,children:\\1\\?[^"]*"view tasks"[^}]*\\}\\}\\):${id}\\(${id},\\{chord:"down",action:${action}\\}\\)\\},"manage-tasks"\\))`,
  );
  const item = list.test(src) ? list : list337;
  const busy = new RegExp(`${id}&&${id}&&${id}\\(${id},\\{chord:"down",action:${action}\\}\\)`);
  if ((src.match(gates) ?? []).length !== 2 || !item.test(src) || !busy.test(src))
    throw new Error("hideManageHint: manage hint anchors not found");
  return src
    .replace(gates, (_, a, et, ii) => `${marker}${a}(${et}&&${ii})`)
    .replace(item, (_, et, ii, push) => `(${et}&&${ii}))${push}`)
    .replace(busy, "!1");
};

// Drops "/tasks to see subagents" from the footer. Forcing its flag false
// keeps both footer layouts from rendering it or a separator for it.
export const hideTasksHint = (src: string): string | null =>
  rewrite(
    src,
    "/*hide-tasks-hint*/",
    new RegExp(`(,${id}=)!${id}&&${id}\\(${id},${id}\\)(;if\\(${id}\\)return ${id}\\(${id},\\{height:1,overflow:"hidden",children:${id}\\(${id},\\{\\}\\)\\}\\);)`),
    (_, head, tail) => `${head}!1${tail}`,
  ) ??
  // 2.1.337 memoizes the flag (`let ld=Cd;`) and gates the agent-panel return
  // on a separate flag: `if(Kn){let Fd;if(Oo[59]===R)Fd=e(g,{height:1,...`.
  rewrite(
    src,
    "/*hide-tasks-hint*/",
    new RegExp(`(;let ${id}=)${id}(;if\\(${id}\\)\\{let ${id};if\\(${id}\\[\\d+\\]===${id}\\)${id}=${id}\\(${id},\\{height:1,overflow:"hidden",children:${id}\\(${id},\\{\\}\\)\\}\\))`),
    (_, head, tail) => `${head}!1${tail}`,
  );
