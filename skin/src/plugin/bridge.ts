// Invoked by the local plugin with a fixed executable and argument vector.
// No shell, command text, or paths from the conversation.
import fs from "node:fs";
import path from "node:path";
import { resolvePaths } from "../paths.ts";
import { recent } from "./recent.ts";

const [action, target, home, id] = process.argv.slice(2);
if (action === "recent" && target) {
  process.stdout.write(JSON.stringify(recent(target)));
} else if (action === "reload" && target && home) {
  const { plugin } = await import("./build.ts");
  const paths = resolvePaths({
    CLAUDE_SKIN_TWEAKCC_DIR: target,
    CLAUDE_SKIN_HOME: home,
    CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
  });
  await plugin(paths, path.join(paths.home, "plugin"));
  // An unchanged custom-commands worker survives /reload-plugins. Clear only
  // its skin notice for this session, leaving any binary notices intact.
  if (id && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) {
    const marker = path.join(paths.claudeDir, "state/reload/stale", id);
    try {
      if (fs.lstatSync(marker).isFile() && fs.readFileSync(marker, "utf8").trim() === "bundle-source") fs.unlinkSync(marker);
    } catch {
      // No marker or the watcher already withdrew it.
    }
  }
} else {
  process.exitCode = 1;
}
