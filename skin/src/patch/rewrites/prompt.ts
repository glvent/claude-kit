import { id, rewrite } from "../rewrite.ts";

// The "⎿ Queued · ctrl+enter to send now" line under a queued prompt, filled
// with #262626.
export const queuedLineFill = (src: string): string | null =>
  rewrite(
    src,
    "/*queued-line-fill*/",
    new RegExp(`(${id}\\(${id},\\{)(paddingLeft:${id},marginTop:${id},height:1,overflow:"hidden",children:${id}\\}\\))`),
    (_, head, rest) => `${head}backgroundColor:"#262626",${rest}`,
  );
