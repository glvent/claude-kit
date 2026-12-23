// `@host` under Vitest: Box and Text on npm ink, and fakes the tests control.
import { Box as InkBox, Text as InkText } from "ink";
import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type { AppState, AttachRequests, BoxProps, ClickEvent, Host, InputKey, LiveSession, PrStatus, QueuedCommand, Store, TextProps } from "./types.ts";

export type { AppState, AttachRequests, BoxProps, ClickEvent, ImageProps, InputKey, LiveSession, PrLinkProps, PrStatus, QueuedCommand, Store, TextProps, TurnState } from "./types.ts";

export type Recorded = {
  type: "Box" | "Text" | "Image";
  depth: number;
  props: Omit<BoxProps & TextProps, "children">;
  /** Set when the element's only child is a string. */
  text?: string;
};

/** The `onClick` of every Box rendered, in render order. Read it through `click`. */
const clickable: ((event: ClickEvent) => void)[] = [];
/** The `onMouseEnter` and `onMouseLeave` of every Box rendered, in render order. Read them through `hover`. */
const hoverable: { enter?: () => void; leave?: () => void }[] = [];

/** Every Box and Text render, in render order, with its nesting depth. */
export const recorded: Recorded[] = [];

/** The last full pass from the root, for asserting the element tree. */
export const lastTree = (): Recorded[] => {
  let start = 0;
  recorded.forEach((r, i) => {
    if (r.depth === 0) start = i;
  });
  return recorded.slice(start);
};

const Depth = createContext(0);

const record = (type: Recorded["type"], depth: number, { children, ...props }: BoxProps & TextProps) => {
  const text = typeof children === "string" ? children : undefined;
  recorded.push({ type, depth, props, ...(text === undefined ? {} : { text }) });
};

export const Box: Host["Box"] = (props) => {
  const depth = useContext(Depth);
  record("Box", depth, props);
  // ink has no mouse; tests fire clicks with `click` and the pointer with `hover`.
  // Theme keys are not colors ink accepts, so they stay out of ink's props.
  const { onClick, onMouseEnter, onMouseLeave, borderColor: _bc, ...rest } = props;
  if (onClick) clickable.push(onClick);
  if (onMouseEnter || onMouseLeave) hoverable.push({ enter: onMouseEnter, leave: onMouseLeave });
  return (
    <Depth.Provider value={depth + 1}>
      <InkBox {...rest} />
    </Depth.Provider>
  );
};

export const Text: Host["Text"] = (props) => {
  const depth = useContext(Depth);
  record("Text", depth, props);
  // Theme keys are not colors ink accepts, so they stay out of ink's props.
  const { color: _c, backgroundColor: _b, ...rest } = props;
  return (
    <Depth.Provider value={depth + 1}>
      <InkText {...rest} />
    </Depth.Provider>
  );
};

type FakeStore<S> = Store<S> & { state: S; listeners: Set<() => void> };

/** A store whose state tests change with `setState`. */
export const createStore = <S extends object>(state: S) => {
  const store: FakeStore<S> = { state, listeners: new Set() };
  return {
    store: store as Store<S>,
    setState: (patch: Partial<S>) => {
      store.state = { ...store.state, ...patch };
      store.listeners.forEach((l) => l());
    },
  };
};

type Fakes = {
  rows: number;
  columns: number;
  id: string;
  title: string | undefined;
  branch: string | Error;
  listeners: Set<() => void>;
  /** The app store's `prStatus`. Change it with `setPr`. */
  pr: PrStatus | null;
  appListeners: Set<() => void>;
  /** Whether the session bindings exist, as `hasHost` reports them. */
  sessions: boolean;
  live: LiveSession[];
  /** The messages `detach` got, in order. */
  detached: string[];
  preInput: Set<(input: string, key: InputKey) => boolean | void>;
  /** The jobs `requestAttach` got, in order. Null: no gesture, as outside the REPL. */
  attached: string[] | null;
  /** One cell's size in pixels, or undefined before the terminal reports it. */
  cellPixels: { width: number; height: number } | undefined;
  /** The text `runCommand` got, in order. Null: the queue is unbound. */
  commands: string[] | null;
};

const initial = (): Fakes => ({
  rows: 40,
  columns: 100,
  id: "session-1",
  title: undefined,
  branch: "",
  listeners: new Set(),
  pr: null,
  appListeners: new Set(),
  sessions: true,
  live: [],
  detached: [],
  preInput: new Set(),
  attached: [],
  cellPixels: undefined,
  commands: [],
});

/** Set these before rendering, or between steps. */
export const fake: Fakes = initial();

export const resetHost = () => {
  Object.assign(fake, initial());
  recorded.length = 0;
  clickable.length = 0;
  hoverable.length = 0;
};

/** Sends a key through the `usePreInput` handlers. True when one consumed it. */
export const press = (input: string, key: InputKey = {}): boolean =>
  [...fake.preInput].some((h) => h(input, key) === true);

/**
 * Clicks the box at `index` among the clickable boxes of the last render pass.
 * Ink's own Box has no clicks, so the fake keeps the handlers.
 */
export const click = (index: number): void => {
  const last = lastTree().filter((r) => r.type === "Box" && r.props.onClick !== undefined).length;
  const handler = clickable.slice(clickable.length - last)[index];
  if (!handler) throw new Error(`no clickable box ${index}`);
  handler({ endClickChain() {} });
};

/** Moves the pointer into (or out of) the box at `index` among the hoverable boxes of the last render pass. */
export const hover = (index: number, inside = true): void => {
  const last = lastTree().filter((r) => r.type === "Box" && (r.props.onMouseEnter !== undefined || r.props.onMouseLeave !== undefined)).length;
  const handlers = hoverable.slice(hoverable.length - last)[index];
  if (!handlers) throw new Error(`no hoverable box ${index}`);
  (inside ? handlers.enter : handlers.leave)?.();
};

/** The engine's image as its alt text, as in a terminal that draws no pixels. */
export const Image: Host["Image"] = ({ alt, ...props }) => {
  const depth = useContext(Depth);
  recorded.push({ type: "Image", depth, props: props as Recorded["props"], text: alt });
  return <InkText dimColor>{alt}</InkText>;
};

/** Sets the app store's `prStatus` and notifies its readers. */
export const setPr = (pr: PrStatus | null) => {
  fake.pr = pr;
  fake.appListeners.forEach((l) => l());
};

/** Fires the listeners `onTitleChange` collected. */
export const fireTitleChange = () => fake.listeners.forEach((l) => l());

export const useTerminalSize: Host["useTerminalSize"] = () => ({ rows: fake.rows, columns: fake.columns });
export const sessionId: Host["sessionId"] = () => fake.id;
export const cellPixels = () => fake.cellPixels;
export const runCommand = (text: string): boolean => {
  if (!fake.commands) return false;
  fake.commands.push(text);
  return true;
};
export const sessionTitle: Host["sessionTitle"] = () => fake.title;
export const onTitleChange: Host["onTitleChange"] = (listener) => {
  fake.listeners.add(listener);
  return () => fake.listeners.delete(listener);
};
export const gitBranch: Host["gitBranch"] = () =>
  fake.branch instanceof Error ? Promise.reject(fake.branch) : Promise.resolve(fake.branch);
export const useStore: Host["useStore"] = <S, T>(store: Store<S>, select: (state: S) => T): T => {
  const s = store as FakeStore<S>;
  return useSyncExternalStore(
    (cb) => {
      s.listeners.add(cb);
      return () => s.listeners.delete(cb);
    },
    () => select(s.state),
  );
};
export const useAppState: Host["useAppState"] = <T,>(select: (state: AppState) => T): T =>
  useSyncExternalStore(
    (cb) => {
      fake.appListeners.add(cb);
      return () => fake.appListeners.delete(cb);
    },
    () => select({ prStatus: fake.pr }),
  );
/** The host's PR link without the hyperlink and review colors: "PR #123". */
export const PrLink: Host["PrLink"] = ({ number, kind, hidePrefix }) => {
  const mr = kind === "mr";
  return <Text>{`${hidePrefix ? "" : mr ? "MR " : "PR "}${mr ? "!" : "#"}${number}`}</Text>;
};
export const detach: Host["detach"] = ({ message }) => {
  fake.detached.push(message);
};
export const liveSessions: Host["liveSessions"] = () => Promise.resolve(fake.live);
export const usePreInput: Host["usePreInput"] = (handler, options) => {
  const active = options?.isActive ?? true;
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    const h = (input: string, key: InputKey) => ref.current(input, key);
    fake.preInput.add(h);
    return () => void fake.preInput.delete(h);
  }, [active]);
};
export const useAttachRequests: Host["useAttachRequests"] = (): AttachRequests | null => {
  const attached = fake.attached;
  return attached === null
    ? null
    : {
        requestAttach: (job) => {
          attached.push(job);
          return true;
        },
      };
};
export const hasHost = (..._names: (keyof Host)[]): boolean => fake.sessions;
