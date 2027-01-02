// Claude-skin's patches: host bindings and slots, then the direct rewrites. Slots
// make no look decisions; what one draws is in the bundle. Rewrites come last, as
// slots anchor on stock shapes. The engine loads this module in each worker thread.
import type { Feature, Patch } from "../types.ts";
import * as agents from "./slots/agents.ts";
import * as artifacts from "./slots/artifacts.ts";
import * as bullets from "./slots/bullets.ts";
import * as host from "./host/bindings.ts";
import * as commands from "./slots/commands.ts";
import * as flow from "./slots/flow.ts";
import * as hang from "./slots/hang.ts";
import * as highlight from "./slots/highlight.ts";
import * as header from "./slots/header.ts";
import * as overlay from "./slots/overlay.ts";
import * as dim from "./slots/dim.ts";
import * as exit from "./slots/exit.ts";
import * as inset from "./slots/inset.ts";
import * as links from "./slots/links.ts";
import * as markdown from "./slots/markdown.ts";
import * as notices from "./slots/notices.ts";
import * as planApproval from "./slots/planApproval.ts";
import * as prose from "./slots/prose.ts";
import * as prompt from "./slots/prompt.ts";
import * as render from "./slots/render.ts";
import * as resume from "./slots/resume.ts";
import * as footer from "./slots/footer.ts";
import * as suggestions from "./slots/suggestions.ts";
import * as tabs from "./slots/tabs.ts";
import * as sticky from "./slots/sticky.ts";
import * as tasks from "./slots/tasks.ts";
import * as rewrites from "./rewrites/index.ts";

const groups = [host, header, notices, commands, suggestions, agents, footer, artifacts, prompt, resume, flow, inset, markdown, bullets, prose, hang, highlight, tasks, tabs, render, sticky, overlay, dim, links, exit, planApproval, rewrites];

export const patches: Patch[] = groups.flatMap((g) => g.patches);
export const features: Feature[] = groups.flatMap((g) => g.features);
