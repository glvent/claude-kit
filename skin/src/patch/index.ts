// Claude-skin's patches: host bindings and slots, then the direct rewrites. Slots
// make no look decisions; what one draws is in the bundle. Rewrites come last, as
// slots anchor on stock shapes. The engine loads this module in each worker thread.
import type { Feature, Patch } from "../types.ts";
import * as agents from "./slots/session/agents.ts";
import * as artifacts from "./slots/prompt/artifacts.ts";
import * as bullets from "./slots/reply/bullets.ts";
import * as host from "./host/bindings.ts";
import * as commands from "./slots/activity/commands.ts";
import * as flow from "./slots/reply/flow.ts";
import * as hang from "./slots/reply/hang.ts";
import * as highlight from "./slots/reply/highlight.ts";
import * as header from "./slots/session/header.ts";
import * as overlay from "./slots/shared/overlay.ts";
import * as dim from "./slots/shared/dim.ts";
import * as exit from "./slots/shared/exit.ts";
import * as inset from "./slots/reply/inset.ts";
import * as links from "./slots/reply/links.ts";
import * as markdown from "./slots/reply/markdown.ts";
import * as notices from "./slots/prompt/notices.ts";
import * as planApproval from "./slots/activity/planApproval.ts";
import * as prose from "./slots/reply/prose.ts";
import * as prompt from "./slots/prompt/prompt.ts";
import * as render from "./slots/shared/render.ts";
import * as resume from "./slots/session/resume.ts";
import * as footer from "./slots/prompt/footer.ts";
import * as suggestions from "./slots/prompt/suggestions.ts";
import * as tabs from "./slots/session/tabs.ts";
import * as sticky from "./slots/session/sticky.ts";
import * as tasks from "./slots/activity/tasks.ts";
import * as rewrites from "./rewrites/index.ts";

const groups = [host, header, notices, commands, suggestions, agents, footer, artifacts, prompt, resume, flow, inset, markdown, bullets, prose, hang, highlight, tasks, tabs, render, sticky, overlay, dim, links, exit, planApproval, rewrites];

export const patches: Patch[] = groups.flatMap((g) => g.patches);
export const features: Feature[] = groups.flatMap((g) => g.features);
