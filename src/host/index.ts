// `@host` inside the bundle: the host internals the binary exposes. Functions
// are looked up on each call. Components are read once, when the bundle loads,
// because React compares them by identity.
import type { Host } from "./types.ts";

export type { BoxProps, Store, TextProps, TurnState } from "./types.ts";

const H = (globalThis as unknown as { __veneerHost: Host }).__veneerHost;

export const Box: Host["Box"] = H.Box;
export const Text: Host["Text"] = H.Text;
export const useTerminalSize: Host["useTerminalSize"] = () => H.useTerminalSize();
export const sessionId: Host["sessionId"] = () => H.sessionId();
export const sessionTitle: Host["sessionTitle"] = (id) => H.sessionTitle(id);
export const onTitleChange: Host["onTitleChange"] = (listener) => H.onTitleChange(listener);
export const gitBranch: Host["gitBranch"] = () => H.gitBranch();
export const useStore: Host["useStore"] = (store, select) => H.useStore(store, select);
