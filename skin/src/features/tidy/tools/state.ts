// Fold state for the tool rows, by request id (a call's id for rows and bodies).
import { family } from "../state.ts";

/** Whether the run with this request id is open. */
export const isOpen = family(false);
/** Whether the call's row is open. */
export const isRowOpen = family(false);
/** Whether an open row's long body is unfolded in full. */
export const isBodyOpen = family(false);
/** The first row an open run's window shows, or -1 while it follows the run's latest rows. */
export const runStart = family(-1);
