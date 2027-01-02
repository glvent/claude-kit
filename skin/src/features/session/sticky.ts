import { StickyPrompt } from "../../components/session/StickyPrompt.tsx";
import type { BundleFeature } from "../feature.ts";

/** The pinned prompt at the top, drawn apart from a sent prompt. */
export const stickyPrompt = (): BundleFeature => ({
  name: "stickyPrompt",
  host: ["jsx", "jsxs", "Box", "Text"],
  fill: { "sticky.prompt": StickyPrompt },
});
