// What the launcher passes in, and the state that more than one area reads.
import type { Register } from "claude-code";
import type { PluginOptions } from "../src/plugin/build.ts";
import { markdownOptions } from "./reply/prose.ts";
import type { Heading } from "./session/header.ts";
import type { Picture } from "./images.ts";

declare const __OPTIONS__: PluginOptions;
export const opts = __OPTIONS__;
export const enabled = (key: string) => !opts.disabled.includes(key);
export const renderMarkdown = enabled("replyBullet") || enabled("insetMessages") || enabled("codePanel");

export type On = Parameters<Register>[0];

export const shared = () => ({
  session: { directory: "", title: "", branch: "" } as Heading,
  /** Code blocks and tool rows the user opened. */
  open: new Set<string>(),
  /** Sent prompts whose fold differs from the default. */
  promptOverrides: new Set<string>(),
  folded: opts.foldPrompts,
  firstPrompt: undefined as string | undefined,
  /** The first prompt is scrolled out of view. */
  away: false,
  /** Paths of sent images by number, and image counts by prompt row. */
  images: new Map<string, string>(),
  imageCounts: new Map<string, number>(),
  /** The image in the preview pane. */
  picture: undefined as Picture | undefined,
  mode: "",
  shell: false,
  markdown: markdownOptions(opts, "dark"),
});
export type Shared = ReturnType<typeof shared>;
