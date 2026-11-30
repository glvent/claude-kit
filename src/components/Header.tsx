import { useEffect, useState } from "react";
import { Box, Text, gitBranch, onTitleChange, sessionId, sessionTitle, useStore, useTerminalSize } from "@host";
import type { Store, TurnState } from "@host";
import type { FillProps } from "../features/feature.ts";
import { color } from "../tokens/color.ts";
import { glyph } from "../tokens/glyph.ts";
import { motion } from "../tokens/motion.ts";
import { space } from "../tokens/space.ts";
import { glimmer, useGlimmerFrame } from "./primitives/Glimmer.tsx";

// Module-level, so the store sees one selector across renders.
const isBusy = (s: TurnState) => s.isLoading;

const trailingSlash = /[\\/]+$/;
const cut = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + glyph.ellipsis : s);

export function Header({ turn }: { turn: Store<TurnState> } & FillProps) {
  const [title, setTitle] = useState(() => sessionTitle(sessionId()));
  const [branch, setBranch] = useState("");
  const { rows } = useTerminalSize();
  const busy = useStore(turn, isBusy);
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
    <Box flexDirection="column" width="100%" height={space.headerRows}>
      <Box flexDirection="row" paddingLeft={space.headerInset} width="100%" height={1}>
        <Text wrap="truncate-end">
          <Text color={color.directory}>{dir}</Text>
          <Text dimColor>{` ${glyph.crumb} `}</Text>
          <Text>{titleEl}</Text>
          {branch ? <Text color={color.branchDivider}>{` ${glyph.branchDivider} `}</Text> : null}
          {branch ? <Text color={color.branch}>{branch}</Text> : null}
        </Text>
      </Box>
      <Box height={1} />
    </Box>
  );
}
