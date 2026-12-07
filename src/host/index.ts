// `@host` inside the bundle: the host internals the binary exposes. Functions
// are looked up on each call. Components are read once, when the bundle loads,
// because React compares them by identity.
import { createElement } from "react";
import type { Host } from "./types.ts";

export type { AppState, AttachRequests, BoxProps, ClickEvent, ImageProps, InputKey, LiveSession, PrLinkProps, PrStatus, QueuedCommand, Store, TextProps, TurnState } from "./types.ts";

const H = (globalThis as unknown as { __claudeSkinHost: Host }).__claudeSkinHost;

export const Box: Host["Box"] = H.Box;
export const Text: Host["Text"] = H.Text;
// The PR link's module runs late too, after the bundle registers. Unbound, it
// draws the plain "PR #n" (or "MR !n") text.
const boundPrLink = (): Host["PrLink"] | undefined => {
  try {
    return H.PrLink;
  } catch {
    return undefined;
  }
};
export const PrLink: Host["PrLink"] = (props) => {
  const Real = boundPrLink();
  if (Real) return createElement(Real, props);
  const mr = props.kind === "mr";
  return createElement(H.Text, null, `${props.hidePrefix ? "" : mr ? "MR " : "PR "}${mr ? "!" : "#"}${props.number}`);
};
// The engine's image module runs late, after the bundle registers, so Image is
// a stable component that looks the binding up each time it draws. Unbound, it
// draws the alt text dim, as the engine does where the terminal shows no pixels.
const boundImage = (): Host["Image"] | undefined => {
  try {
    return H.Image;
  } catch {
    return undefined;
  }
};
export const Image: Host["Image"] = (props) => {
  const Real = boundImage();
  return Real ? createElement(Real, props) : createElement(H.Text, { dimColor: true }, props.alt);
};
/** One cell's size in pixels, or undefined before the terminal reports it or when unbound. */
export const cellPixels = (): { width: number; height: number } | undefined => {
  try {
    const px = H.terminalStore()?.cellPixels;
    return px && px.width > 0 && px.height > 0 ? px : undefined;
  } catch {
    return undefined;
  }
};
/**
 * Runs `text` as if the user typed it: a "/" command runs as a slash command,
 * after the current turn. False when the queue is unbound.
 */
export const runCommand = (text: string): boolean => {
  try {
    H.enqueue({ agentId: H.mainAgentId(), mode: "prompt", value: text, priority: "next", origin: { kind: "human" } });
    return true;
  } catch {
    return false;
  }
};
export const useTerminalSize: Host["useTerminalSize"] = () => H.useTerminalSize();
export const sessionId: Host["sessionId"] = () => H.sessionId();
export const sessionTitle: Host["sessionTitle"] = (id) => H.sessionTitle(id);
export const onTitleChange: Host["onTitleChange"] = (listener) => H.onTitleChange(listener);
export const gitBranch: Host["gitBranch"] = () => H.gitBranch();
export const useStore: Host["useStore"] = (store, select) => H.useStore(store, select);
export const useAppState: Host["useAppState"] = (select) => H.useAppState(select);
export const detach: Host["detach"] = (options) => H.detach(options);
export const liveSessions: Host["liveSessions"] = () => H.liveSessions();
export const usePreInput: Host["usePreInput"] = (handler, options) => H.usePreInput(handler, options);
export const useAttachRequests: Host["useAttachRequests"] = () => H.useAttachRequests();
/** Whether the binary exposes every one of `names`. A feature that needs them may still be drawn without them. */
export const hasHost = (...names: (keyof Host)[]): boolean => names.every((n) => typeof H[n] === "function");
