// The props the engine's render hook gives the components tidy draws. Only the
// fields tidy reads; the engine passes more.

/** Where a sent message came from. `composer` and `bridge` are the user's own prompts. */
export type PromptOrigin = { kind: string; name?: string };

/** The background task a notification row reports on. */
export type UserMessageTask = { id?: string; status?: string; durationMs?: number };

export type UserMessageProps = {
  /** The prompt as typed, or a notification's summary. */
  text: string;
  origin: PromptOrigin;
  /** Whether the view draws the row in full: ctrl+o, `--verbose`, an export. */
  isExpanded: boolean;
  /** On a notification row (`origin.kind` `task-notification`) only. */
  task?: UserMessageTask;
};
