import { useEffect, useState } from "react";
import { Box, PrLink, Text, gitBranch, onTitleChange, sessionId, sessionTitle, useAppState, useStore, useTerminalSize } from "@host";
import type { AppState, Store, TurnState } from "@host";
import type { FillProps } from "../features/feature.ts";
import { color } from "../tokens/color.ts";
import { glyph } from "../tokens/glyph.ts";
import { motion } from "../tokens/motion.ts";
import { space } from "../tokens/space.ts";
import { glimmer, useGlimmerFrame } from "./primitives/Glimmer.tsx";
import { Tabs, ownJob, tabsShown } from "./Tabs.tsx";

/** The header's rows: the session tabs' row too when they are on and shown. The slot reserves the same. */
export const headerHeight = (tabs = true): number => space.headerRows + (tabs && tabsShown() ? space.tabsRows : 0);

// Module-level, so the store sees one selector across renders.
const isBusy = (s: TurnState) => s.isLoading;
// The footer's PR poller keeps this current; the footer's own PR link is gated off.
const openPr = (s: AppState) => s.prStatus;

const trailingSlash = /[\\/]+$/;
const cut = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + glyph.ellipsis : s);

/** `tabs: false` leaves out the session tabs' row. */
export function Header({ turn, tabs: tabsOn = true }: { turn: Store<TurnState>; tabs?: boolean } & FillProps) {
  const [title, setTitle] = useState(() => sessionTitle(sessionId()));
  const [branch, setBranch] = useState("");
  const { rows } = useTerminalSize();
  const busy = useStore(turn, isBusy);
  const pr = useAppState(openPr);
  useEffect(() => {
    const refresh = () => {
      setTitle(sessionTitle(sessionId()));
      gitBranch().then((v) => setBranch(v || "")).catch(() => {});
    };
    const off = onTitleChange(refresh);
    const timer = setInterval(refresh, motion.headerRefreshMs);
    refresh();
    return () => {
      typeof off === "function" && off();
      clearInterval(timer);
    };
  }, []);
  const frame = useGlimmerFrame(busy, motion.glimmerStepMs);
  const tabs = tabsOn && tabsShown();
  if (rows < space.headerMinRows) return null;

  const cwd = process.cwd().replace(trailingSlash, "");
  const home = (process.env.HOME || "").replace(trailingSlash, "");
  const dir = cut(!cwd ? "/" : cwd === home ? "~" : (cwd.split(/[\\/]/).pop() ?? ""), space.directoryMax);
  const name = cut(String(title || "New chat").replace(/\s+/g, " ").trim() || "New chat", space.titleMax);
  const titleEl = busy ? (
    glimmer(name, { base: color.title, shimmer: color.titleShimmer, frame, gap: motion.glimmerGap })
  ) : (
    <Text bold color={color.title}>{name}</Text>
  );

  return (
    <Box flexDirection="column" width="100%" height={headerHeight(tabsOn)} backgroundColor={color.terminalBackground} opaque>
      {tabs ? <Tabs job={ownJob()} /> : null}
      <Box flexDirection="row" paddingLeft={space.headerInset} width="100%" height={1}>
        <Text wrap="truncate-end">
          <Text color={color.directory}>{dir}</Text>
          <Text dimColor>{` ${glyph.crumb} `}</Text>
          <Text>{titleEl}</Text>
          {branch ? <Text color={color.branchDivider}>{` ${glyph.titleDivider} ${glyph.gitBranch} `}</Text> : null}
          {branch ? <Text color={color.branch}>{branch}</Text> : null}
          {pr ? <Text color={color.branchDivider}>{` ${glyph.prDivider} `}</Text> : null}
          {pr ? <PrLink number={pr.number} url={pr.url} reviewState={pr.reviewState} kind={pr.kind} /> : null}
        </Text>
      </Box>
    </Box>
  );
}
