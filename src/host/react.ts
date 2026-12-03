// `react` inside the bundle: the host's own React, so no second copy is
// bundled. Add a name here together with its binding in src/patch/host/.
import type * as React from "react";

const H = (globalThis as unknown as { __claudeSkinHost: typeof React }).__claudeSkinHost;

export const use = ((...a: Parameters<typeof React.use>) => H.use(...a)) as typeof React.use;
export const useCallback = ((...a: Parameters<typeof React.useCallback>) => H.useCallback(...a)) as typeof React.useCallback;
export const useContext = ((...a: Parameters<typeof React.useContext>) => H.useContext(...a)) as typeof React.useContext;
export const useEffect: typeof React.useEffect = (...a) => H.useEffect(...a);
export const useId: typeof React.useId = () => H.useId();
export const useLayoutEffect: typeof React.useLayoutEffect = (...a) => H.useLayoutEffect(...a);
export const useMemo = ((...a: Parameters<typeof React.useMemo>) => H.useMemo(...a)) as typeof React.useMemo;
export const useReducer = ((...a: [never, never]) => (H.useReducer as (...a: unknown[]) => unknown)(...a)) as typeof React.useReducer;
export const useRef = ((...a: [unknown]) => (H.useRef as (...a: unknown[]) => unknown)(...a)) as typeof React.useRef;
export const useState = ((...a: [unknown]) => (H.useState as (...a: unknown[]) => unknown)(...a)) as typeof React.useState;
export const useSyncExternalStore: typeof React.useSyncExternalStore = (...a) => H.useSyncExternalStore(...a);
export const createContext = ((...a: [unknown]) => H.createContext(...a)) as typeof React.createContext;
export const createElement = ((...a: unknown[]) => (H.createElement as (...a: unknown[]) => unknown)(...a)) as typeof React.createElement;
export const memo = ((...a: unknown[]) => (H.memo as (...a: unknown[]) => unknown)(...a)) as typeof React.memo;
export const Component: typeof React.Component = H.Component;
