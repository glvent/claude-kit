import { Header } from "../components/Header.tsx";
import { space } from "../tokens/space.ts";
import type { BundleFeature } from "./feature.ts";

export const header = (): BundleFeature => ({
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
  ],
  fill: { header: Header },
  // The slot's height and the component's height read the same token.
  value: { "header.rows": () => space.headerRows },
});
