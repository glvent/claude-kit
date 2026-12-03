// Groups the legacy patches into features: patches that only make sense
// together. A feature applies all-or-nothing, so a missing anchor skips its
// whole group and leaves the rest of the look intact. A patch that no feature
// lists runs as a feature of its own.
import type { Feature } from "../../types.ts";

export const features: Feature[] = [
  { name: "effortHint", patches: ["hideEffortHint"] },
  { name: "panelMarker", patches: ["hidePanelMarker"] },
  { name: "imageRow", patches: ["hideImageRow"] },
  { name: "commandOutput", patches: ["hideCommandOutput"] },
  { name: "commandGold", patches: ["goldCommandRow"] },
  // oneRowFooter consumes flushLeftFooterRow's marker.
  { name: "footerRow", patches: ["flushLeftFooterRow", "oneRowFooter"] },
  // The percentage the notice row drops moves into the status line JSON.
  { name: "compactNotice", patches: ["hideCompactNotice", "compactPercent"] },
  { name: "interruptHint", patches: ["hideInterruptHint"] },
  { name: "promptOverlay", patches: ["hidePromptOverlay"] },
  { name: "pasteHint", patches: ["hidePasteHint"] },
  { name: "sessionBanner", patches: ["noSessionBanner"] },
  { name: "promptBar", patches: ["noPointer", "promptBox", "promptWrap", "promptRow"] },
  { name: "placeholder", patches: ["slimPlaceholder"] },
  // hideModeLabel anchors on the footer as slimModeLabel leaves it, so the
  // footer's mode text is one feature and the prompt bar's icon another.
  { name: "modeLabel", patches: ["slimModeLabel", "slimCycleHint", "hideModeLabel"] },
  { name: "suggestions", patches: ["moreSuggestions"] },
  { name: "slashName", patches: ["slashNameEnd"] },
  // The bleed drops the overlay's side padding that the shade moves into each row.
  { name: "suggestionShade", patches: ["suggestionShade", "suggestionBleed"] },
  // The "$" menu fills "$name", which only the submit patch turns into a run.
  { name: "dollarSkills", patches: ["dollarSkillsMenu", "dollarSkillsSubmit"] },
  { name: "agentsHint", patches: ["hideAgentsHint"] },
  { name: "header", patches: ["stickyHeader", "headerRows"] },
  { name: "agentIcons", patches: ["agentIcons"] },
  { name: "agentSummary", patches: ["plainSummary"] },
  // The icon sits in the prompt bar, and its wrap anchor expects promptWrap's width.
  { name: "modeIcon", patches: ["modeIcon"], requires: ["promptBar"] },
  { name: "resume", patches: ["resumeRows", "resumeHints", "searchFill", "resumeStripes", "treeStripes", "resumeRule", "stripeRows"] },
  { name: "flow", patches: ["flowIcons", "flowHover"] },
  { name: "flowMentions", patches: ["flowMentions"] },
  { name: "insetMessages", patches: ["insetMessages"] },
];
