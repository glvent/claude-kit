import { Header, headerHeight } from "../components/Header.tsx";
import type { BundleFeature } from "./feature.ts";

/** `tabs: false` turns off the session tabs' row above the header. */
export const header = ({ tabs = true }: { tabs?: boolean } = {}): BundleFeature => ({
  name: "header",
  host: [
    "jsx",
    "jsxs",
    "useState",
    "useEffect",
    "Box",
    "Text",
    "useTerminalSize",
    "sessionId",
    "sessionTitle",
    "onTitleChange",
    "gitBranch",
    "useStore",
    "useAppState",
    "PrLink",
  ],
  fill: { header: tabs ? Header : (props: Parameters<typeof Header>[0]) => <Header {...props} tabs={false} /> },
  // The slot's height and the component's height read the same token.
  value: { "header.rows": () => headerHeight(tabs) },
  // The header shows the PR next to the branch, so the footer's copies are off.
  gate: { "footer.pr": () => false, "footer.prLink": () => false },
});
