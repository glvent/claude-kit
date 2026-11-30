// Veneer's own patches: host bindings and slots. They expose things and make
// no look decisions; what a slot draws is in the bundle. The engine loads this
// module in each worker thread.
import type { Feature, Patch } from "../types.ts";
import * as agents from "./slots/agents.ts";
import * as host from "./host/bindings.ts";
import * as commands from "./slots/commands.ts";
import * as flow from "./slots/flow.ts";
import * as header from "./slots/header.ts";
import * as inset from "./slots/inset.ts";
import * as notices from "./slots/notices.ts";
import * as prompt from "./slots/prompt.ts";
import * as resume from "./slots/resume.ts";
import * as footer from "./slots/footer.ts";
import * as suggestions from "./slots/suggestions.ts";

const groups = [host, header, notices, commands, suggestions, agents, footer, prompt, resume, flow, inset];

export const patches: Patch[] = groups.flatMap((g) => g.patches);
export const features: Feature[] = groups.flatMap((g) => g.features);
