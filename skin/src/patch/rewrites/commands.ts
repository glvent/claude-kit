import { id, rewrite } from "../rewrite.ts";

// Drops /reload-plugins and /reload-skills from the slash menu and /help.
// Hidden commands still run when typed in full.
export const hideReloadCommands = (src: string): string | null =>
  rewrite(
    src,
    "/*hide-reload-commands*/",
    /\{type:"local",name:"reload-plugins",[\s\S]*?\{type:"local",name:"reload-skills",/,
    (all) => all.replace(/name:"(reload-plugins|reload-skills)",/g, "isHidden:!0,$&"),
  );
