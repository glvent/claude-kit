// A finished background task (agent, shell command, monitor) draws as a tool
// row, with its tool's icon, instead of a bullet heading.
import { TaskNotice } from "../../components/activity/TaskNotice.tsx";
import type { BundleFeature } from "../feature.ts";

/** Finished background tasks as tool rows. */
export const taskNotice = (): BundleFeature => ({
  name: "taskNotice",
  host: ["jsx", "jsxs", "Text"],
  fill: { "task.notice": TaskNotice },
});
