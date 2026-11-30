// `@host` under Vitest: Box and Text on npm ink, and fakes the tests control.
import { Box as InkBox, Text as InkText } from "ink";
import { createContext, useContext, useSyncExternalStore } from "react";
import type { BoxProps, Host, Store, TextProps } from "./types.ts";

export type { BoxProps, Store, TextProps, TurnState } from "./types.ts";

export type Recorded = {
  type: "Box" | "Text";
  depth: number;
  props: Omit<BoxProps & TextProps, "children">;
  /** Set when the element's only child is a string. */
  text?: string;
};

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
  return (
    <Depth.Provider value={depth + 1}>
      <InkBox {...props} />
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
};

const initial = (): Fakes => ({
  rows: 40,
  columns: 100,
  id: "session-1",
  title: undefined,
  branch: "",
  listeners: new Set(),
});

/** Set these before rendering, or between steps. */
export const fake: Fakes = initial();

export const resetHost = () => {
  Object.assign(fake, initial());
  recorded.length = 0;
};

/** Fires the listeners `onTitleChange` collected. */
export const fireTitleChange = () => fake.listeners.forEach((l) => l());

export const useTerminalSize: Host["useTerminalSize"] = () => ({ rows: fake.rows, columns: fake.columns });
export const sessionId: Host["sessionId"] = () => fake.id;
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
