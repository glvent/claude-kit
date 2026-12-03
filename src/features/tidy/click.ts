// A press a fold takes for itself. The host hands a click to every box from
// the one under the pointer out to the root, so without this the engine's own
// handler around the row (which unfolds a tool run into its full rows) fires
// on the same press.
import type { ClickEvent } from "../../host/types.ts";

/** Wraps a click handler so the click stops at this box. */
export const claim =
  (handler: () => void) =>
  (event?: ClickEvent): void => {
    event?.endClickChain?.();
    event?.stopImmediatePropagation?.();
    handler();
  };
