// Session tabs. The header draws the row; this feature is the agents view's
// side, which opens the session a tab asked for.
import { switchTarget } from "../../components/session/Tabs.tsx";
import type { BundleFeature } from "../feature.ts";

/** When a background session detaches to switch tabs, the agents view opens the tab's session instead of its list. */
export const tabs = (): BundleFeature => ({
  name: "tabs",
  host: [],
  value: { "tabs.target": (stock, ctx) => switchTarget((ctx as { msg?: unknown } | undefined)?.msg) ?? stock },
});
