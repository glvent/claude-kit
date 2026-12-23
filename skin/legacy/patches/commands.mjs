import { id, rewrite } from "../lib/rewrite.mjs";

// The gold that slash command names take in the transcript. Keep it equal to
// the "Slash commands" foregroundColor in ~/.tweakcc/config.json
// (inputPatternHighlighters), which colors them in the prompt bar.
export const GOLD = "rgb(255,158,100)";

// Gold slash command rows: a sent "/resume foo" row shows "/resume" in gold
// and bold, the same as the prompt bar's highlighter, and the arguments in the
// stock text color. A path such as "/Users/me/a.txt" keeps the stock color.
// Skill-format rows ("Skill(name)") stay as they are. The row
// component builds its text twice, once after a speaker label and once after
// the pointer; both get the gold name.
export const goldCommandRow = (src) => {
  const marker = "/*gold-command*/";
  if (src.includes(marker)) return src;
  const fn = new RegExp(`function ${id}\\(${id}\\)\\{let ${id}=${id}\\(\\d+\\),\\{addMargin:${id},param:${id},followsSpeakerLabel:${id}\\}=${id}[\\s\\S]*?\\}(?=function )`);
  const body = src.match(fn)?.[0];
  if (!body) return null;
  const row = new RegExp(`(${id})\\((${id}),\\{children:\\[${id}," ",(${id})\\(\\2,\\{color:"text",children:(${id})\\}\\)\\]\\}\\)`);
  const m = body.match(row);
  if (!m) throw new Error("goldCommandRow: pointer row not found");
  const [, jsxs, text, jsx, label] = m;
  const plain = `${jsx}(${text},{color:"text",children:${label}})`;
  const name = `${label}.split(" ")[0]`;
  const gold = `${marker}(${label}.startsWith("/")&&!/[/.]/.test(${name}.slice(1))?${jsxs}(${text},{color:"text",children:[${jsx}(${text},{color:"${GOLD}",bold:!0,children:${name}}),${label}.slice(${name}.length)]}):${plain})`;
  const next = body.split(plain).join(gold);
  if (next.split(marker).length !== 3) throw new Error("goldCommandRow: expected two text nodes");
  return src.replace(body, () => next);
};

// Drops /reload-plugins and /reload-skills from the slash menu and /help.
// Hidden commands still run when typed in full.
export const hideReloadCommands = (src) =>
  rewrite(
    src,
    "/*hide-reload-commands*/",
    /\{type:"local",name:"reload-plugins",[\s\S]*?\{type:"local",name:"reload-skills",/,
    (all) => all.replace(/name:"(reload-plugins|reload-skills)",/g, "isHidden:!0,$&"),
  );

// No output row under a sent slash command: "⎿ Resume cancelled", "Set model
// to …", /cost totals and the like. Rows with error output (stderr) stay, so a
// failed command still says why. The model still receives the output. The
// legacy row and the system-line row share this component. The check runs
// after the memo cache hook, so the hook count never changes.
export const hideCommandOutput = (src) =>
  rewrite(
    src,
    "/*hide-command-output*/",
    new RegExp(`function ${id}\\((${id})\\)\\{let ${id}=${id}\\(\\d+\\),\\{content:(${id}),addMargin:${id},systemLine:${id},command:${id},capProseWidth:${id}\\}=\\1;`),
    (all, _props, content) => `${all}if(!/<local-command-stderr>\\s*\\S/.test(${content}))return null;`,
  );
