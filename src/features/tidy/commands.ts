// Slash commands that only change state: the status line, the footer or the
// screen already shows the result, so the row that echoes the sent command is
// noise. The output row under it is the `commandOutput` feature's: it shows
// only stderr, so a failed command still says why. Both rows stay in the
// model's context; this is drawing only.
//
// /compact stays: its row leads to the before/after view.
import type { BundleFeature } from "../feature.ts";

export const QUIET = new Set([
  "clear",
  "reload",
  "reload-plugins",
  "reload-skills",
  "restart",
  "model",
  "theme",
  "color",
  "rename",
  "fast",
  "vim",
  "config",
  "exit",
  "plan",
  // Panels: they draw their own view, then print that they were closed.
  "agents",
  "help",
  "hooks",
  "mcp",
  "memory",
  "permissions",
  "plugin",
  "privacy-settings",
  "skills",
  "stats",
  "status",
]);

const ECHO = /<command-name>\/([^<\s]+)<\/command-name>/;

/** The command a sent command row echoes, as in `model` for `<command-name>/model</command-name>`. */
export const echoedCommand = (text: string): string | undefined => ECHO.exec(text)?.[1];

/** Whether a sent command row draws: not for a quiet command. */
export const showCommandRow = (stock: boolean, ctx: { text: string }): boolean => {
  const command = echoedCommand(ctx.text);
  return stock && !(command !== undefined && QUIET.has(command));
};

export const tidyCommands = (): BundleFeature => ({
  name: "tidyCommands",
  host: [],
  gate: { "command.row": (stock, ctx) => showCommandRow(stock, ctx as { text: string }) },
});
