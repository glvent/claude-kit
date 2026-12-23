// A feature is one piece of the look: what fills each slot it uses. It is
// registered as a whole or not at all, so a look is never half-applied.
import type { ReactNode } from "react";

/** What a `fill` component gets on top of the slot's own props. */
export type FillProps = { stock: () => ReactNode };

/** The engine's render input for one hookable component, as `useRenderInput` builds it. */
export type RenderInput<P = any> = {
  surface: string;
  component: string;
  viewport?: { columns: number; rows: number; isFullscreen: boolean };
  requestId: string;
  props: P;
};

/**
 * What a `render.<Component>` fill gets: the render input, its props, and
 * `stock(next?)`, which draws the engine's own row from `next`, or from the
 * input as is.
 */
export type RenderProps<P = any> = { input: RenderInput<P>; props: P; stock: (next?: RenderInput<P>) => ReactNode };

/** `props`, `value` and `gate` callbacks are pure: no hooks, no state. */
export type Callback<T = unknown, C = unknown> = (stock: T, ctx: C) => T;

export type BundleFeature = {
  name: string;
  /** Host bindings its components use, by `__claudeSkinHost` name. */
  host: string[];
  // A slot decides its component's props.
  fill?: Record<string, (props: any) => ReactNode>;
  props?: Record<string, Callback>;
  value?: Record<string, Callback>;
  gate?: Record<string, Callback<boolean>>;
};

export const SLOT_KINDS = ["fill", "props", "value", "gate"] as const;
