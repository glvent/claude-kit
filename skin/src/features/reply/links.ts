// Command links: a link to `claude-skin://command/<name>`, such as the status
// line's reload marker, runs the slash command `/<name>` when clicked, and
// gets a curly underline on hover. Only the listed commands run, so a link in
// a reply cannot run anything else. Clicks reach links only in the fullscreen
// layout.
import { runCommand } from "@host";
import type { BundleFeature } from "../feature.ts";

const PREFIX = "claude-skin://command/";

/** The listed command a link to `url` names, or undefined. */
export const commandOf = (url: unknown, commands: readonly string[]): string | undefined => {
  if (typeof url !== "string" || !url.startsWith(PREFIX)) return undefined;
  const name = url.slice(PREFIX.length);
  return commands.includes(name) ? name : undefined;
};

export const commandLinks = ({ commands = ["reload"] }: { commands?: string[] } = {}): BundleFeature => ({
  name: "commandLinks",
  host: ["enqueue", "mainAgentId"],
  value: {
    "link.opener": (stock, ctx) => {
      const name = commandOf((ctx as { url: unknown }).url, commands);
      return name === undefined ? stock : () => void runCommand(`/${name}`);
    },
    "link.underline": (stock, ctx) => (commandOf((ctx as { link: unknown }).link, commands) === undefined ? stock : "curly"),
  },
});
