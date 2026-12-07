// The host surface components may use. The binary exposes each name on
// `globalThis.__claudeSkinHost` (src/patch/host/), and `@host` resolves to
// index.ts in the bundle and to testing.tsx under Vitest.
import type { ReactNode } from "react";

/** A click inside a box, as the host's mouse tracking reports it. */
export type ClickEvent = {
  /** Keeps the click from reaching the boxes around this one. */
  endClickChain?(): void;
  /** Stops the click here, so the boxes around this one do not get it. */
  stopImmediatePropagation?(): void;
};

export type BoxProps = {
  flexDirection?: "row" | "column";
  flexGrow?: number;
  flexShrink?: number;
  flexWrap?: "wrap" | "nowrap";
  width?: number | string;
  height?: number | string;
  minWidth?: number;
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  paddingX?: number;
  paddingY?: number;
  marginTop?: number;
  marginBottom?: number;
  marginLeft?: number;
  marginRight?: number;
  columnGap?: number;
  gap?: number;
  alignSelf?: "auto" | "flex-start" | "center" | "flex-end";
  alignItems?: "flex-start" | "center" | "flex-end" | "stretch";
  justifyContent?: "flex-start" | "center" | "flex-end" | "space-between";
  position?: "relative" | "absolute";
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  display?: "flex" | "none";
  overflow?: "visible" | "hidden";
  borderStyle?: "single" | "round" | "bold" | "double";
  /** Which sides the border draws; each defaults to true. */
  borderTop?: boolean;
  borderBottom?: boolean;
  borderLeft?: boolean;
  borderRight?: boolean;
  /** A theme key. */
  borderColor?: string;
  borderDimColor?: boolean;
  /** A theme key, or a literal color when the token is a flagged exception. */
  backgroundColor?: string;
  /** Keeps the engine's floating layers, such as images, from drawing over the box. */
  opaque?: boolean;
  /** Keeps the box's cells out of a text selection. "from-left-edge" also covers the cells to its left. */
  noSelect?: boolean | "from-left-edge";
  /** Gets the box's engine node on mount and null on unmount. Keep one callback across renders. */
  ref?: (node: unknown) => void;
  /** Fires on a left click inside the box, when the host tracks the mouse. */
  onClick?: (event: ClickEvent) => void;
  /** Fire as the pointer enters and leaves the box, when the host tracks the mouse. */
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  children?: ReactNode;
};

/** The engine's terminal image. Where the terminal draws no pixels, it shows `alt` dim. */
export type ImageProps = {
  /** Scopes the image's terminal id. */
  plugin: string;
  elementKey?: string;
  /** A file, or RGBA pixels in base64: width times height times 4 bytes, at most 2 MiB and 2048 a side. */
  source: { file: string; format: "png" | "jpeg" | "gif" | "webp" } | { rgba: string; width: number; height: number };
  columns: number;
  rows: number;
  alt: string;
};

export type TextProps = {
  /** A theme key, or a literal color when the token is a flagged exception. */
  color?: string;
  backgroundColor?: string;
  bold?: boolean;
  dimColor?: boolean;
  italic?: boolean;
  wrap?: "wrap" | "truncate-end" | "truncate-middle" | "truncate-start";
  children?: ReactNode;
};

/** An app store, as a slot hands it over. Read it with `useStore`. */
export type Store<S> = { readonly __state?: S };

/** The turn store's state, as far as components read it. */
export type TurnState = { isLoading: boolean };

/** The open PR for the current branch, as the footer's poller found it. */
export type PrStatus = {
  number: number;
  url: string;
  reviewState?: "approved" | "changes_requested" | "pending" | "draft" | "merged";
  /** "mr" for a GitLab merge request. */
  kind?: string;
};

/** The app store's state, as far as components read it. */
export type AppState = { prStatus: PrStatus | null };

export type PrLinkProps = {
  number: number;
  url: string;
  reviewState?: PrStatus["reviewState"];
  kind?: string;
  bold?: boolean;
  dimColor?: boolean;
  underline?: boolean;
  /** Leaves out the dim "PR " before the number. */
  hidePrefix?: boolean;
};

/** A live session record from ~/.claude/sessions, as far as components read it. */
export type LiveSession = {
  pid: number;
  sessionId: string;
  cwd?: string;
  /** "bg" for a session the daemon runs. */
  kind: string;
  /** A background session's job: the short id `claude attach` takes. */
  jobId?: string;
  name?: string;
  status?: "idle" | "busy" | "waiting";
  startedAt?: number;
  /** A worker the daemon keeps warm for the next new session. Nobody has opened it. */
  spare?: boolean;
};

/** A plain session's background gesture. */
export type AttachRequests = {
  /** Moves this session to the background and opens `job` in the agents view. False when it can't. */
  requestAttach(job: string): boolean;
};

/** The modifiers of a key, as the host's input parser reports them. */
export type InputKey = { meta?: boolean; ctrl?: boolean; shift?: boolean; escape?: boolean };

export type Host = {
  Box(props: BoxProps): ReactNode;
  Text(props: TextProps): ReactNode;
  useTerminalSize(): { rows: number; columns: number };
  sessionId(): string;
  /** The custom title, else the generated one. */
  sessionTitle(id: string): string | undefined;
  /** Returns the unsubscribe function. */
  onTitleChange(listener: () => void): unknown;
  /** The branch of the working directory, or `HEAD`. */
  gitBranch(): Promise<string>;
  useStore<S, T>(store: Store<S>, select: (state: S) => T): T;
  /** Reads the app store. Only inside the app, which the header is. */
  useAppState<T>(select: (state: AppState) => T): T;
  /** "PR #123", colored by review state, linked to the PR. */
  PrLink(props: PrLinkProps): ReactNode;
  /** Detaches a background session's terminal and hands `message` to the client that attached it. */
  detach(options: { message: string }): void;
  /** The live session records whose process is still running. */
  liveSessions(): Promise<LiveSession[]>;
  /** Sees each key before the keybindings do. Returning `true` consumes it. */
  usePreInput(handler: (input: string, key: InputKey) => boolean | void, options?: { isActive?: boolean }): void;
  /** A plain session's background gesture, or null outside the REPL. */
  useAttachRequests(): AttachRequests | null;
  Image(props: ImageProps): ReactNode;
  /** The terminal's store. `cellPixels` is set once the terminal reports its cell size. */
  terminalStore(): { cellPixels?: { width: number; height: number } } | undefined;
  /** Adds a command to the input queue, as typing it does. */
  enqueue(command: QueuedCommand): unknown;
  /** The id of this session's main agent, which owns typed prompts. */
  mainAgentId(): string;
};

/** A command in the input queue. `value` is the text as typed: one that starts with "/" runs as a slash command. */
export type QueuedCommand = {
  agentId: string;
  mode: "prompt";
  value: string;
  priority: "now" | "next" | "later";
  origin: { kind: "human" };
};
