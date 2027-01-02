# The plugin on Claude Code 2.1.357

Reference for `tweakcc skin run`. For everyday commands, see [FORK.md](../../FORK.md).

## How it starts

The launcher selects the highest executable version under `~/.local/share/claude/versions/`. It does not download an update or change the default symlink. To choose a specific release, pass `--binary` before the Claude arguments. Only use trusted executables. Check each new release before using it.

The 2.1.357 Apple Silicon build contains seven empty JavaScript records. Its UI is compiled ahead of time. For recognized builds of this kind, the check validates a disposable plugin, verifies its drawing and automatic pairs in a fullscreen session, and checks the TypeScript source against the declarations the release generates. Plugin directory publishing checks can warn about metadata for this private local plugin. The normal release validator determines success. On source-bearing builds the original full patch check still runs.

The launcher builds a local plugin in `~/.tweakcc/claude-skin/plugin/` and supplies it through `--plugin-dir` for that process. It uses the existing Claude settings, theme, status line and enabled plugins. Changes to tweakcc's input highlighters, `misc.autoClosePairs`, banner preferences and `skin.disabledFeatures` take effect on the next launch or plugin reload. Use `CLAUDE_SKIN=0 tweakcc skin run` to launch without the plugin.

The plugin has no binary slots and cannot apply native behavior or system prompt rewrites. Native `--apply` rejects these source-free builds before touching the backup. `skin doctor` describes the 2.1.337 installation. Keep it and the matching backup in place for full fidelity.

## Sessions and reload

- In a fullscreen session, type `/resume` to search recent sessions in this project. Search by title, branch, tag, agent or session ID. Press Enter for the first match, use Up and Down to select a row, click a title, or press Escape to cancel. **All sessions** opens Claude's picker for previews, renaming, other projects and older history. Targeted `/resume <id>`, startup `--resume`, narrow terminals and unavailable listings use Claude's own picker or command.
- Type `/reload` to rebuild the local skin and reload plugins without ending the session. Claude may echo `/reload-plugins`. The version stays the same. Relaunch for a new executable or settings that Claude reads only on startup. The launcher removes inherited native handoff tokens. The shell's restart flow remains specific to plain `claude`.
- The local `custom-commands` watcher at `~/.claude/mods/custom-commands/shell/stale.mjs` uses `pluginChanged(resolvePaths())` in plugin sessions. Comparing against the pinned executable would report a version change on every launch. When the status script signals a pending change, click **Reload skin** above the prompt. Only the exact OSC 8 target `claude-skin://command/reload` in the unmanaged status line activates this control. Conversation text never triggers it.

The generated plugin uses a fixed Node executable and the checkout's `skin/src/plugin/bridge.ts` for two operations. Rebuilding writes only local plugin files and clears a matching skin change notice for this session. Listing reads the first and last 16 KiB of up to 200 recent sibling transcript files, excluding the current session, symlinks and subdirectories. It returns local display metadata using a saved title or a prompt excerpt. The picker keeps no index. Selecting a row passes its ID to Claude's native resume command.

## Expanded suggestions

Type `//` for commands or `@@` for files. Keep typing to filter the list. For example, `//res` finds `/resume`, and `Read @@src/ma` finds files in `src/` while keeping the rest of the draft. The plugin shows up to eight single-line results above the prompt, using fewer rows when Claude gives the panel less space. The picker works with or without `--filter`.

Use Up and Down to move, then Tab, Enter or a click to fill the draft. Selection never runs a command or sends a message. Escape closes the list and keeps what you typed. Selecting a directory hands its path to Claude's native completion. To turn off the picker, add `suggestions` to `skin.disabledFeatures`.

Ordinary `/` and `@` still open Claude's menu. Press Ctrl+X then S to switch to the expanded picker for the current token. Editing a single-prefix token returns to the native menu. Claude gives plugins no control over the five-row cap, wrapping or native result order. The picker uses `$.command.list()` for names and descriptions and `$.fs.list()` for one directory at a time. It skips hidden entries unless the query starts with a dot. For recursive search, agents and other native sources, use the regular `@` menu.

## Optional filter

Use the following command to keep the experiment on this release even after installing a newer binary.

```sh
tweakcc skin run --binary ~/.local/share/claude/versions/2.1.357 --filter
```

The plugin has no render hooks for the native effort hint, context countdown, title inside the prompt rule, login reminder or pinned prompt. With `--filter`, the launcher starts Claude in a local pseudoterminal and mirrors the visible screen in memory with scrollback disabled. It passes keyboard and mouse input through and changes the display only. It writes no session recording. Omit `--filter` to return to direct terminal handling. Plain `claude` remains on 2.1.337.

The filter is experimental. It recognizes the English fullscreen layout on 2.1.357 and may miss a redraw or introduce input latency. Other layouts, terminals without RGB styling and very small windows can keep the native details. Each filter reads `skin.disabledFeatures` when the launcher starts. Restart the filtered session after changing those settings. Print mode, pipes, help and version checks bypass filtering.

## What each feature does

The plugin has a full or partial implementation for 42 of the 47 enabled entries in `skin/claude-skin.config.ts`. Adding `--filter` brings coverage to 47 of 47. The count includes alternate controls, visual approximations and simulated tests of artifact and update labels. On 2.1.337, `skin doctor` reports 45 registered names because `colorSwatch` and `codeKinds` chain onto the same Markdown slots as `flow`. Tabs are disabled in this configuration.

| Area | Feature names | Behavior in the plugin |
| --- | --- | --- |
| Session | `header` | Directory, session title or agent, and branch. Reads title updates at startup and prompt submission and follows explicit `/rename`. Refreshes the Git branch after turns. When the first prompt scrolls away, the title moves to the empty right footer in fullscreen at 60 columns and 15 rows or more. Claude's own mode labels take priority. No permanent top row, pull request badge or shimmer. |
| Input | `promptBar`, `modeIcon`, `placeholder`, `flowMentions` | Hides the example, tints typed characters and file mentions, and uses virtual text for the current permission icon in a nonempty draft. A mode change refreshes that icon without editing the draft. Claude draws the empty space, cursor, pointer and rules. Pair insertion, paired deletion and closer skipping are separate tweakcc settings. |
| Hints | `agentsHint`, `interruptHint`, `shellHint`, `pasteHint`, `pastingHint`, `modeLabel`, `footerRow` | Filters matching English hints and uses the configured separator within the hint row. The separate mode pill, status line, paste notices outside the hint row and footer layout remain native. |
| Commands | `slashName`, `commandGold`, `commandOutput`, `tidyCommands` | Colors command labels and leading commands in ordinary sent prompts. Claude marks customized menu labels with a plugin indicator. Hides successful output according to the feature switches. Error rows and built-in command echoes remain available to Claude. |
| Agents | `agentIcons`, `agentSummary`, `agentRowHover`, `taskNotice` | Adds a completion glyph to finished agent labels, strips formatting marks, styles hover and draws completed task summaries as tool rows. Native bullets, unread state and failed tasks remain with the host. |
| Messages | `insetMessages`, `replyBullet`, `listMarker`, `textTiers`, `hangingIndent` | Insets replies, tools and durations. Restores the first-line dot, dim list markers, bright headings and bold text, subdued italics, quotes and asides. Rich paragraphs wrap with a two-column hanging indent. Nested lists, tasks, quotes, HTTP(S) links and tables that fit the terminal retain inline formatting. Claude draws unsupported blocks and wide tables. |
| Inline content | `flow`, `colorSwatch`, `codeKinds` | Tints recognized file paths and draws their Flow glyphs. File existence checks and file links are omitted. Supports hex and RGB swatches, percentages, commands, flags, calls, types and constants. Plain three- and four-digit issue numbers keep their text color. |
| Code | `codePanel`, `codeTheme` | Standalone inline code and fences use the configured panel background. Fences show language and line numbers when they fit. Blocks fold after five screen lines. Hover over highlighted code for the count and click anywhere on the code to toggle it. Native code uses a separate fold control. The plugin bundles 194 highlight.js grammars and maps Luau to Lua. Open fences, unknown languages, explicit light themes and blocks beyond the hook budget use Claude's syntax colors. |
| Folding | `tidyTools`, `tidyPrompts` | Click successful calls and groups for details, paging or folding. Errors, interruptions, mixed groups and expanded tool transcripts stay native. Long sent prompts have fold controls. `/fold-prompts all` and `/fold-prompts none` reset individual choices. The plugin starts from the native store's default and saves later choices separately. |
| Images | `tidyImages` and the image option of `codePanel` | Click PNG chips in replies to open a full preview pane. Escape closes it. The plugin checks a referenced file only after the click. Both enabled image styles use chips in replies. Saved numbered PNG attachments can supply sent thumbnails. Draft previews, other formats and the custom dimmed backdrop remain unavailable. A terminal without graphics support shows alternate text. |
| Turn feedback | `tidySpinner`, `tidyDuration` | Hides the spinner and shows the short elapsed time. Waiting and expanded rows stay native. |
| Panel | `panelMarker` | At the prompt, press Ctrl+X then G to hide or restore the plugin rows without leaving a marker. The native Ctrl+X Ctrl+A and click controls keep their marker. Removing it after native collapse also disables the native reopen shortcut. Surveys stay visible. |
| Sent images | `imageRow` | Claude owns the attachment row. For new pastes the plugin removes duplicate labels at the edges of the displayed prompt, keeping Claude's row. It matches stored image counts by message ID and leaves the model input, saved transcript, expanded view, ambiguous references and resumed history alone. |
| Artifact footer | `artifactsPill` | Filters icon, title and count segments exposed through `PromptHint`. The hook replaces the entire hint with text when it changes, so remaining pills on that line can lose click handling. Separate native controls are outside its reach. |
| Filtered effort hint | `effortHint` | Hides the effort level and `/effort` reminder immediately above the prompt. Command output and errors remain available. |
| Filtered countdown | `compactNotice` | Hides the percentage until auto-compact and “auto-compact next”. The low-context warning when auto-compaction is off stays visible. |
| Filtered session title | `sessionBanner` | Continues the prompt rule across a duplicate title when the header or footer already names the session. Keeps a lone title and distinct agent labels. Disabled for `--agent`. |
| Filtered notifications | `promptOverlay` | Hides the standalone “Not logged in · run /login” reminder and recognized update progress and success messages immediately above the prompt. Explicit authentication, API key and update failures remain visible. |
| Filtered pinned prompt | `stickyPrompt` | Uses the sent prompt's dim glyph on the native dark or light band while “Jump to bottom” is visible. Keeps the one-row height, native truncation and click-to-scroll. Adding the original two padding rows would cover transcript text. |
| Expanded suggestions | `suggestions` | The plugin picker displays up to eight one-line commands or files. Use `//`, `@@` or Ctrl+X then S. Native autocomplete stays at five rows. |
| Session picker | `resume` | Search field, compact striped rows and right-aligned metadata in a fullscreen pane. Model picker striping and Claude's advanced session tools stay native. |
| Reload | `quietReload`, `commandLinks` | In-place skin and plugin reload avoids the exit hint. The status link moves to a button because the terminal status row cannot host buttons. Normal exits and binary restarts keep their own messages. |

In the 2.1.357 fullscreen tests, `BesidePrompt` reported 40 floating columns and eight rows above the prompt in both 96- and 154-column terminals. A full-width test was clipped at the same boundary. The plugin avoids painting over a fragment of the rules or covering transcript text.

## Not verified

- Pill formatting for live artifacts, since the test session was signed out.
- Real update labels, which were simulated.
- Image pixels and pasted thumbnails. The test terminal showed only dimensions and alternate text.
- Responses from a live account.

## Editing the plugin

The entry is `skin/plugin/register.ts`. Each area's hooks are in its own folder beside it, and `shared.ts` holds the state that several areas read. The build, launcher, prompt edits and validation are in `skin/src/plugin/`. Reuse shared tokens and pure helpers. Claude statically checks its hook declarations, so keep the top-level `register` function and literal event names intact. Never commit the generated hook bundle, local configuration or Claude's generated declarations.
