// The host surface components may use. The binary exposes each name on
// `globalThis.__veneerHost` (src/patch/host/), and `@host` resolves to
// index.ts in the bundle and to testing.tsx under Vitest.
import type { ReactNode } from "react";

export type BoxProps = {
  flexDirection?: "row" | "column";
  flexGrow?: number;
  flexShrink?: number;
  width?: number | string;
  height?: number | string;
  paddingLeft?: number;
  paddingRight?: number;
  children?: ReactNode;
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
};
