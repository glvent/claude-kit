// Patches that rewrite the stock UI directly, with no slot for the bundle to fill.
// A patch that no feature lists runs as a feature of its own.
import type { Feature, Patch } from "../../types.ts";
import { macClipboardImage } from "./clipboard.ts";
import { hideReloadCommands } from "./commands.ts";
import { hideManageHint, hideTasksHint } from "./footer.ts";
import { limitNoticeAbove } from "./notices.ts";
import { agentPanelAbove, agentPanelCollapse, agentPanelShade, agentRowsMinimal } from "./panel.ts";
import { queuedLineFill } from "./prompt.ts";
import { dollarSkillsMenu, dollarSkillsSubmit } from "./skills.ts";
import { stickyPadding } from "./sticky.ts";
import { suggestionBleed, suggestionNameFit, suggestionShade } from "./suggestions.ts";

// In the order they run: some anchor on what an earlier one left.
export const patches: Patch[] = [
  hideReloadCommands,
  hideTasksHint,
  macClipboardImage,
  suggestionShade,
  suggestionBleed,
  suggestionNameFit,
  dollarSkillsMenu,
  dollarSkillsSubmit,
  queuedLineFill,
  stickyPadding,
  agentPanelAbove,
  agentPanelCollapse,
  agentPanelShade,
  agentRowsMinimal,
  limitNoticeAbove,
  hideManageHint,
];

export const features: Feature[] = [
  // The bleed drops the overlay's side padding that the shade moves into each row.
  { name: "suggestionShade", patches: ["suggestionShade", "suggestionBleed"] },
  // The "$" menu fills "$name", which only the submit patch turns into a run.
  { name: "dollarSkills", patches: ["dollarSkillsMenu", "dollarSkillsSubmit"] },
];
