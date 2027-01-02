// The look: which features are on, and their options.
import { defineConfig } from "./src/config.ts";
import { agentIcons, agentRowHover, agentSummary } from "./src/features/agents.ts";
import { listMarker, replyBullet } from "./src/features/bullets.ts";
import { commandGold, commandOutput } from "./src/features/commands.ts";
import { flow, flowMentions } from "./src/features/flow.ts";
import { agentsHint, artifactsPill, footerRow, interruptHint, modeLabel, shellHint } from "./src/features/footer.ts";
import { hangingIndent } from "./src/features/hang.ts";
import { header } from "./src/features/header.tsx";
import { insetMessages } from "./src/features/inset.ts";
import { commandLinks } from "./src/features/links.ts";
import { codePanel } from "./src/features/markdown.ts";
import { compactNotice, effortHint, imageRow, panelMarker, pasteHint, pastingHint, promptOverlay, sessionBanner } from "./src/features/notices.ts";
import { planApproval } from "./src/features/planApproval.ts";
import { modeIcon, placeholder, promptBar } from "./src/features/prompt.ts";
import { quietReload } from "./src/features/quietReload.ts";
import { resume } from "./src/features/resume.ts";
import { colorSwatch } from "./src/features/swatch.ts";
import { slashName, suggestions } from "./src/features/suggestions.ts";
import { codeKinds, codeTheme } from "./src/features/syntax.ts";
import { stickyPrompt } from "./src/features/sticky.ts";
import { taskNotice } from "./src/features/tasks.ts";
import { textTiers } from "./src/features/tiers.ts";
import { tidyCommands } from "./src/features/tidy/commands.ts";
import { tidyImages } from "./src/features/tidy/images/index.tsx";
import { tidyPrompts } from "./src/features/tidy/prompts.tsx";
import { tidyTools } from "./src/features/tidy/tools/index.tsx";
import { tidyDuration, tidySpinner } from "./src/features/tidy/turn.tsx";

import { tabs } from "./src/features/tabs.ts";
import type { SkinSettings } from "./src/settings.ts";

declare const __TWEAKCC_SKIN__: SkinSettings;
const options: SkinSettings = typeof __TWEAKCC_SKIN__ === "undefined"
  ? { tabs: false, images: "chips", disabledFeatures: [] }
  : __TWEAKCC_SKIN__;

export default defineConfig({
  features: [
    effortHint(),
    panelMarker(),
    imageRow(),
    commandOutput(),
    commandGold(),
    taskNotice(),
    compactNotice(),
    promptOverlay(),
    pasteHint(),
    pastingHint(),
    sessionBanner(),
    suggestions(),
    slashName(),
    agentIcons(),
    agentSummary(),
    agentRowHover(),
    modeLabel(),
    agentsHint(),
    artifactsPill(),
    interruptHint(),
    shellHint(),
    footerRow(),
    ...(options.tabs ? [tabs()] : []),
    header({ tabs: options.tabs }),
    stickyPrompt(),
    promptBar(),
    modeIcon(),
    placeholder(),
    resume(),
    planApproval(),
    // /reload resumes the session itself: no "Resume this session with:" on the way out.
    quietReload(),
    flow(),
    flowMentions(),
    // After flow: its value slots chain, so the swatch adds to what flow drew.
    colorSwatch(),
    codeKinds(),
    codeTheme(),
    // After flow too: it curls the hover underline of command links as well.
    commandLinks(),
    insetMessages(),
    codePanel({ images: options.images }),
    replyBullet(),
    listMarker(),
    // After listMarker: it colors the numbers that listMarker leaves alone.
    textTiers(),
    // A wrapped paragraph row starts 2 columns in, so it reads as the same line.
    hangingIndent(),
    // Ported from the tidy mod: fold tool calls and long prompts, hide the
    // spinner line, shorten the turn-end line, quiet state-only command rows,
    // thumbnails for [Image #N].
    tidyTools(),
    tidyPrompts(),
    tidyImages(),
    tidySpinner(),
    tidyDuration(),
    tidyCommands(),
  ].filter(feature => !options.disabledFeatures.includes(feature.name)),
});
