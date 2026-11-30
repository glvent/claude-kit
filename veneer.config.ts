// The look: which features are on, and their options.
import { defineConfig } from "./src/config.ts";
import { agentIcons, agentSummary } from "./src/features/agents.ts";
import { commandGold, commandOutput } from "./src/features/commands.ts";
import { flow, flowMentions } from "./src/features/flow.ts";
import { agentsHint, footerRow, interruptHint, modeLabel } from "./src/features/footer.ts";
import { header } from "./src/features/header.tsx";
import { insetMessages } from "./src/features/inset.ts";
import { compactNotice, effortHint, imageRow, panelMarker, pasteHint, promptOverlay, sessionBanner } from "./src/features/notices.ts";
import { modeIcon, placeholder, promptBar } from "./src/features/prompt.ts";
import { resume } from "./src/features/resume.ts";
import { slashName, suggestions } from "./src/features/suggestions.ts";

export default defineConfig({
  features: [
    effortHint(),
    panelMarker(),
    imageRow(),
    commandOutput(),
    commandGold(),
    compactNotice(),
    promptOverlay(),
    pasteHint(),
    sessionBanner(),
    suggestions(),
    slashName(),
    agentIcons(),
    agentSummary(),
    modeLabel(),
    agentsHint(),
    interruptHint(),
    footerRow(),
    header(),
    promptBar(),
    modeIcon(),
    placeholder(),
    resume(),
    flow(),
    flowMentions(),
    insetMessages(),
  ],
});
