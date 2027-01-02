// Session tabs: a row of the daemon's background sessions above the header.
// Clicking a tab, or Option+1 to Option+9, opens that session here:
// - In a background session, this session detaches with a message. The agents
//   view that attached it reads the message (the `tabs.target` slot) and
//   attaches the tab's session instead.
// - In a plain session, this session moves to the background, as the left
//   arrow does, and the agents view opens the tab's session.
import { useEffect, useState } from "react";
import { Box, Text, detach, hasHost, liveSessions, sessionId, sessionTitle, useAttachRequests, usePreInput, useTerminalSize } from "@host";
import type { InputKey, LiveSession } from "@host";
import { color } from "../../tokens/color.ts";
import { glyph } from "../../tokens/glyph.ts";
import { keys } from "../../tokens/keys.ts";
import { motion } from "../../tokens/motion.ts";
import { space } from "../../tokens/space.ts";

const trailingSlash = /[\\/]+$/;

/** This process's job id when the daemon runs it as a background session, else undefined. */
export const ownJob = (): string | undefined => {
  const env = process.env;
  if (env.CLAUDE_CODE_SESSION_KIND !== "bg" || env.CLAUDE_BG_BACKEND !== "daemon" || !env.CLAUDE_JOB_DIR) return undefined;
  return env.CLAUDE_JOB_DIR.replace(trailingSlash, "").split(/[\\/]/).pop() || undefined;
};

const isBackground = (): boolean => process.env.CLAUDE_CODE_SESSION_KIND === "bg";

/**
 * Whether the header draws the tabs, on a binary with the bindings a switch
 * needs: a daemon background session detaches, a plain one moves to the background.
 */
export const tabsShown = (): boolean =>
  hasHost("liveSessions", "usePreInput") &&
  (isBackground() ? ownJob() !== undefined && hasHost("detach") : hasHost("useAttachRequests"));

// The agents view passes a detach message on only after this code, which it strips.
// `claude attach` prints the rest, so it reads as a sentence.
const SWITCH_CODE = "EKICKED: ";
const SWITCH_TEXT = "Switch to session ";
const switchPattern = /^Switch to session ([\w-]+)$/;

/** The detach message that asks the agents view to open `job`. */
export const switchMessage = (job: string): string => `${SWITCH_CODE}${SWITCH_TEXT}${job}`;

/** The job a detach message asks for, as the agents view gets it with the code stripped. */
export const switchTarget = (msg: unknown): string | undefined =>
  typeof msg === "string" ? switchPattern.exec(msg)?.[1] : undefined;

/** The daemon's background sessions, not its spare workers, and this one (`pid`), oldest first, as many as get a key. */
export const sessionTabs = (all: LiveSession[], pid: number): LiveSession[] =>
  all
    .filter((s) => (s.kind === "bg" && s.jobId && !s.spare) || s.pid === pid)
    .sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0))
    .slice(0, space.tabsMax);

/** The tab a key picks, from 0: Meta+1 to Meta+9, or the characters Option+1 to Option+9 type on a Mac. */
export const tabKey = (input: string, key: InputKey): number | undefined => {
  if (key.meta && /^[1-9]$/.test(input)) return Number(input) - 1;
  const i = keys.optionDigits.indexOf(input);
  return i < 0 ? undefined : i;
};

const cut = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + glyph.ellipsis : s);
// " 1 " and a status dot before the title and " " after it, plus the gap to the next tab.
const TAB_CHROME = 7;
const MIN_TITLE = 4;

const FALLBACK_TITLE = "New chat";

/** `job`: this session's job when the daemon runs it, else undefined for a plain session. */
export function Tabs({ job }: { job?: string | undefined }) {
  const [tabs, setTabs] = useState<LiveSession[]>([]);
  const { columns } = useTerminalSize();
  const attach = job === undefined ? useAttachRequests() : null;
  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      liveSessions()
        .then((all) => mounted && setTabs(sessionTabs(all, process.pid)))
        .catch(() => {});
    };
    const timer = setInterval(refresh, motion.tabsRefreshMs);
    refresh();
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  const isActive = (tab: LiveSession) => tab.pid === process.pid || (job !== undefined && tab.jobId === job);
  const open = (tab: LiveSession) => {
    if (isActive(tab) || tab.jobId === undefined) return;
    if (job !== undefined) detach({ message: switchMessage(tab.jobId) });
    else attach?.requestAttach(tab.jobId);
  };
  usePreInput((input, key) => {
    const n = tabKey(input, key);
    const tab = n === undefined ? undefined : tabs[n];
    if (tab === undefined) return false;
    open(tab);
    return true;
  });

  const room = Math.max(
    MIN_TITLE,
    Math.min(space.tabTitleMax, Math.floor((columns - space.headerInset) / Math.max(tabs.length, 1)) - TAB_CHROME),
  );
  return (
    <Box flexDirection="row" paddingLeft={space.headerInset} width="100%" height={space.tabsRows}>
      {tabs.map((tab, i) => {
        const active = isActive(tab);
        // This session's record has the terminal's name; the header's title is the one to match.
        const name = tab.pid === process.pid ? sessionTitle(sessionId()) : tab.name;
        const fallback = tab.pid === process.pid ? FALLBACK_TITLE : (tab.jobId ?? FALLBACK_TITLE);
        const title = cut(String(name || fallback).replace(/\s+/g, " ").trim() || fallback, room);
        const dot =
          tab.status === "busy" ? { glyph: glyph.tabBusy, color: color.tabBusy } : tab.status === "waiting" ? { glyph: glyph.tabWaiting, color: color.tabWaiting } : null;
        return (
          <Box key={tab.jobId ?? tab.sessionId} flexShrink={0} paddingRight={1} onClick={() => open(tab)}>
            <Text
              wrap="truncate-end"
              bold={active}
              color={active ? color.tabActive : color.tabInactive}
              {...(active ? { backgroundColor: color.tabActiveBackground } : {})}
            >
              {/* The number a little dimmer than the title, in the tab's own color. */}
              <Text dimColor>{` ${i + 1} `}</Text>
              {dot ? <Text color={dot.color}>{`${dot.glyph} `}</Text> : null}
              {`${title} `}
            </Text>
          </Box>
        );
      })}
    </Box>
  );
}
