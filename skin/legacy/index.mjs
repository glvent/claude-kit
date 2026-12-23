// Every patch, in the order custom-patches.mjs applies them.
import { macClipboardImage } from "./patches/clipboard.mjs";
import { agentIcons, plainSummary } from "./patches/agents.mjs";
import { goldCommandRow, hideCommandOutput, hideReloadCommands } from "./patches/commands.mjs";
import { hideInterruptHint, flushLeftFooterRow, hideAgentsHint, hideManageHint, hideTasksHint, oneRowFooter, slimCycleHint, slimModeLabel } from "./patches/footer.mjs";
import { headerRows, stickyHeader } from "./patches/header.mjs";
import { hideModeLabel, modeIcon } from "./patches/mode.mjs";
import { compactPercent, hideCompactNotice, hideEffortHint, hideImageRow, hidePanelMarker, hidePasteHint, hidePromptOverlay, limitNoticeAbove } from "./patches/notices.mjs";
import { noPointer, noSessionBanner, promptBox, promptRow, promptWrap, queuedLineFill, slimPlaceholder } from "./patches/prompt.mjs";
import { resumeHints, resumeRows, resumeRule, resumeStripes, searchFill, stripeRows, treeStripes } from "./patches/resume.mjs";
import { flowHover, flowIcons, flowMentions } from "./patches/flow.mjs";
import { moreSuggestions, slashNameEnd, suggestionBleed, suggestionNameFit, suggestionShade } from "./patches/suggestions.mjs";
import { dollarSkillsMenu, dollarSkillsSubmit } from "./patches/skills.mjs";
import { insetMessages } from "./patches/indent.mjs";
import { stickyPadding } from "./patches/sticky.mjs";
import { agentPanelAbove, agentPanelCollapse, agentPanelShade, agentRowsMinimal } from "./patches/panel.mjs";

export const lookPatches = [
  macClipboardImage,
  noPointer,
  promptBox,
  promptWrap,
  slimPlaceholder,
  slimModeLabel,
  slimCycleHint,
  oneRowFooter,
  hideCompactNotice,
  compactPercent,
  moreSuggestions,
  slashNameEnd,
  suggestionShade,
  suggestionBleed,
  suggestionNameFit,
  dollarSkillsMenu,
  dollarSkillsSubmit,
  hideAgentsHint,
  stickyHeader,
  headerRows,
  agentIcons,
  plainSummary,
  hideModeLabel,
  modeIcon,
  promptRow,
  queuedLineFill,
  noSessionBanner,
  resumeRows,
  resumeHints,
  searchFill,
  resumeStripes,
  treeStripes,
  resumeRule,
  stripeRows,
  goldCommandRow,
  flowIcons,
  flowHover,
  flowMentions,
  insetMessages,
  stickyPadding,
  agentPanelAbove,
  agentPanelCollapse,
  agentPanelShade,
  agentRowsMinimal,
  limitNoticeAbove,
  hideManageHint,
];

export const patches = [hideEffortHint, hidePanelMarker, hidePromptOverlay, hideImageRow, hidePasteHint, hideCommandOutput, hideReloadCommands, flushLeftFooterRow, hideInterruptHint, hideTasksHint, ...lookPatches];
