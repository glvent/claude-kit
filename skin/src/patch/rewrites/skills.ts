import { id } from "../rewrite.ts";

// Skills move from the "/" menu to a "$" menu. A prompt that starts with "$"
// lists only skills (commands of type "prompt", which the menu's kind lane
// already calls skills), and "/" lists only the rest. Picking a skill fills
// "$name ". Typing "/skill" still runs it; only the menu hides it.
export const dollarSkillsMenu = (src: string): string | null => {
  const marker = "/*dollar-skills*/";
  if (src.includes(marker)) return src;
  const parse = new RegExp(`function (${id})\\((${id})\\)\\{if\\(!\\2\\.startsWith\\("/"\\)\\)return!1;(?=let (${id})=\\2\\.indexOf\\(" "\\),(${id})=\\3===-1\\?\\2\\.slice\\(1\\):\\2\\.slice\\(1,\\3\\);return ${id}\\(\\4\\)\\})`);
  if (!parse.test(src)) return null;
  const rows = new RegExp(`function (${id})\\((${id}),(${id}),(${id}),(${id})=\\(\\)=>!0\\)\\{(if\\(!${id}\\(\\3\\)\\)return\\[\\];if\\(\\3\\.includes\\(" "\\)&&!\\3\\.endsWith\\(" "\\)\\)return\\[\\];)`);
  const insert = new RegExp(`(\\{suggestion:(${id}),shouldExecute:${id},commands:[^]{0,900}?let ${id}=)\`/(\\$\\{${id}\\} \`;)`);
  const exact = /\/\^\\\/\\S\+\$\/\.test\(/g;
  const empty = new RegExp(`\`No commands match "\\$\\{(${id})\\}"\``);
  const missing = Object.entries({ rows, insert, empty }).filter(([, re]) => !re.test(src)).map(([name]) => name);
  if (missing.length || (src.match(exact) ?? []).length !== 2) throw new Error(`dollarSkillsMenu: anchors not found: ${missing.join(", ") || "exact"}`);
  return src
    .replace(parse, (_, fn, text) => `${marker}function ${fn}(${text}){if(!/^[/$]/.test(${text}))return!1;`)
    // The stock generator becomes <name>$skin. The wrapper asks it for "/"
    // rows, keeps skills only for "$", and gives skill rows a "$" label,
    // which the insert below reads. The label also drops a "parent:" prefix,
    // so "$plugin:skill" reads "$skill"; picking still fills the full name.
    .replace(rows, (_, fn, s, text, cmds, keep, head) =>
      `function ${fn}(${s},${text},${cmds},${keep}=()=>!0){let d=${text}[0]==="$",r=${fn}$skin(${s},d?"/"+${text}.slice(1):${text},${cmds},(c)=>${keep}(c)&&(c.type==="prompt")===d);return d?r.map((o)=>o.displayText?.[0]==="/"?{...o,displayText:"$"+o.displayText.slice(1).replace(/^\\S*:/,"")}:o):r}` +
      `function ${fn}$skin(${s},${text},${cmds},${keep}){${head}`)
    .replace(insert, (_, head, pick, tail) => `${head}\`\${typeof ${pick}!=="string"&&${pick}.displayText?.[0]==="$"?"$":"/"}${tail}`)
    .replace(exact, "/^[/$]\\S+$/.test(")
    .replace(empty, (_, text) => `\`No \${${text}[0]==="$"?"skills":"commands"} match "\${${text}}"\``);
};

// A submitted prompt that starts with "$name", where name is a skill, runs as
// "/name". Anything else that starts with "$" (a price, a shell variable) is
// sent unchanged.
export const dollarSkillsSubmit = (src: string): string | null => {
  const marker = "/*dollar-skills-submit*/";
  if (src.includes(marker)) return src;
  const head = new RegExp(`(if\\((${id})==="prompt"&&typeof (${id})==="string"&&\\3!==""&&\\3\\.trim\\(\\)===""&&(${id})\\.options\\.isNonInteractiveSession[^;]*\\("prompt_submit_empty"\\)[^;]*;)(let ${id}=null,)`);
  if (!head.test(src)) return null;
  return src.replace(head, (_, check, mode, text, ctx, next) =>
    `${check}${marker}if(${mode}==="prompt"&&typeof ${text}==="string"){let m=${text}.match(/^\\$([a-zA-Z0-9.:_-]+)(?=\\s|$)/);if(m&&${ctx}.options.commands.some((c)=>c.type==="prompt"&&(c.name===m[1]||c.aliases?.includes(m[1]))))${text}="/"+${text}.slice(1)}${next}`);
};
