# Local tweakcc fork

Use the `glvent` branch for daily work. `upstream` tracks Piebald-AI/tweakcc. `origin` is the GitHub fork. The local branch includes the original skin history, including local commits, and must be reviewed for private material before publishing. Keep personal settings, prompt data, binaries, fonts and installation records outside Git.

## Daily use

| Command | Effect |
| --- | --- |
| `tweakcc` | Open the original tweakcc settings editor. |
| `tweakcc --apply` | Show the plan and apply saved settings and the entire skin together on a native split build. |
| `tweakcc skin run` | Start the newest installed Claude Code with plugin styling on supported ahead-of-time builds. |
| `tweakcc skin up` | Run the same update used by `/reload`. Skip unchanged inputs and rebuild only the bundle for visual edits. |
| `tweakcc skin build` | Rebuild the visual bundle. Restart Claude Code to load it. |
| `tweakcc skin doctor` | Check the installed runtime, bundle and latest report. |
| `tweakcc skin check` | Run a full isolated install and smoke test using the pristine backup. |
| `tweakcc skin check --binary /path/to/stock/claude` | Check native patching or plugin compatibility for a trusted release. |
| `tweakcc skin apply --out /path/to/new-file` | Save a patched preview and its JSON report without touching the current install. Use a new filename. The preview loads the normal runtime bundle at launch. |
| `tweakcc --restore` | Restore the matching stock backup. Reload and SessionStart leave it alone until the next apply. |

For a single session with the visual bundle disabled, launch `CLAUDE_SKIN=0 claude`. Native tweakcc patches remain. A filtered `--apply --patches ...` is an upstream diagnostic operation that starts from the stock backup and excludes the skin. Use a full apply to return to the integrated look.

## Claude Code 2.1.357 and later native builds

This Mac keeps plain `claude` on the fully patched 2.1.337 installation. Run the newest locally installed release with the fork's plugin as follows.

```sh
tweakcc skin run
tweakcc skin run --version
tweakcc skin run -- --resume
```

The launcher selects the highest executable version under `~/.local/share/claude/versions/`. It does not download an update or change the default symlink. To choose a specific release, pass `--binary` before the Claude arguments. Only use trusted executables. Check each new release before using it.

```sh
tweakcc skin check --binary ~/.local/share/claude/versions/2.1.357
tweakcc skin run --binary ~/.local/share/claude/versions/2.1.357
```

The 2.1.357 Apple Silicon build contains seven empty JavaScript records. Its UI is compiled ahead of time. For recognized builds of this kind, the check validates a disposable plugin, verifies its drawing and automatic pairs in a fullscreen session, and checks the TypeScript source against the declarations the release generates. Plugin directory publishing checks can warn about metadata for this private local plugin. The normal release validator determines success. On source-bearing builds the original full patch check still runs.

The launcher builds a local plugin in `~/.tweakcc/claude-skin/plugin/` and supplies it through `--plugin-dir` for that process. It uses the existing Claude settings, theme, status line and enabled plugins. Changes to tweakcc's input highlighters, `misc.autoClosePairs`, banner preferences and `skin.disabledFeatures` take effect on the next launch. Use `CLAUDE_SKIN=0 tweakcc skin run` to launch without the plugin. Restart this launcher manually to pick up changes. The shell's native `/reload` handoff remains specific to plain `claude`.

| Area | Plugin behavior |
| --- | --- |
| Header | Compact welcome row with the folder, agent or model, and launch-time Git branch. The row scrolls with the conversation. |
| Input | Pair insertion, closer skipping and paired backspace in the main prompt, prompt highlights, file mention colors and hidden placeholder. Claude draws the input border, mode indicator, cursor and effort hint. |
| Conversation | Sent prompt boxes and folding, compact tool calls and groups, shortened turn durations, quiet spinner and successful command output, and selected footer hints. Expanded views, errors and permission dialogs stay with Claude. |
| Replies | Inset rows, bullets, simple prose tiers, list markers, hex swatches, Flow icons for recognized paths and code panels. Rich Markdown uses Claude's renderer. |
| Other views | Command colors and agent summary cleanup. Claude still owns picker layouts, the resume screen, image viewing and sticky UI. |

The plugin has no binary slots and cannot apply native behavior or system prompt rewrites. Native `--apply` rejects these source-free builds before touching the backup. The 76 patch groups and 45 registered features in `skin doctor` refer to the 2.1.337 installation. Keep it and the matching backup in place for full fidelity.

Plugin entry points live in `skin/plugin/`, with build, launcher, prompt edits and validation in `skin/src/plugin/`. Reuse shared tokens and pure helpers. Claude statically checks its hook declarations, so keep the top-level `register` function and literal event names intact. Never commit the generated hook bundle, local configuration or Claude's generated declarations.

## Configuration

Keep the existing `settings` object in `~/.tweakcc/config.json`. The top-level `skin` object controls the bundle. These defaults preserve the imported design.

```json
{
  "skin": {
    "disabledFeatures": [],
    "tabs": false,
    "images": "chips"
  }
}
```

Set `disabledFeatures` to names such as `["tidySpinner", "tidyDuration"]` to restore specific stock renderers. `images` accepts `"chips"`, `"thumbs"` or `false` for image paths in replies. Run `tweakcc skin up` after saving, or use `/reload`. Other settings that modify native code require a full apply. Use `tweakcc skin sync --dry-run` before exporting shared design tokens to tweakcc settings and the status line.

The settings editor manages upstream settings. Add or edit components in `skin/src/components/`, behavior in `skin/src/features/`, tokens in `skin/src/tokens/` and the ordered registry in `skin/claude-skin.config.ts`. The local Flow icon font and map stay installed. The legacy patch modules needed by the registry live under `skin/legacy/`. There is no external skin checkout dependency.

## Build and update

Use Node 24.22.3 and pnpm. The two dependency trees are intentionally isolated because the upstream settings editor and the component previews use different Ink and React versions. The checkout runs directly from its built CLI and the sibling skin sources. Do not distribute just the upstream npm tarball. The native test fixture uses Bun 1.3.14 on macOS arm64. With Bun 1.4.0 even the unpatched test fixture can fail.

```sh
cd ~/Code/tweakcc
mise install
mise run setup
mise run ci
node dist/index.mjs skin check
node dist/index.mjs skin check --binary ~/.local/share/claude/versions/2.1.357
```

To merge updates, start with a clean working tree. Keep upstream's history intact.

```sh
git switch glvent
git fetch upstream --tags
git log --oneline HEAD..upstream/main
git merge --no-ff upstream/main
mise run setup
mise run ci
node dist/index.mjs skin check
node dist/index.mjs skin check --binary ~/.local/share/claude/versions/2.1.357
```

Review failures before running `tweakcc --apply`. Check `tweakcc skin doctor` and open a fresh fullscreen session. A newer Claude Code release can change native layout or minified identifiers independently of a tweakcc release. A successful check for one version does not cover another.

## Merge boundaries

- The first local commit contains the previously installed 4.5.0 compatibility fixes and auto-close pairs. Retire individual patches when upstream covers them and their tests pass.
- `src/skin.ts` is the bridge to the private skin package. The `skin` command lives alongside upstream subcommands. Keep upstream's native loader, configuration, prompts and backup validation.
- In `src/patches/index.ts`, pass the modified JavaScript map through the skin immediately before computing changed modules. Keep the parse checks and one final repack. The native backup stays pristine while the candidate is validated.
- `skin/src/integrate.ts` owns staging, feature checks, the smoke test and the final swap. A failed strict check prevents installing an incomplete design. The final binary hash and patch fingerprint share `~/.tweakcc/applied.json`. The bundle, tokens, report and runtime log stay in `~/.tweakcc/claude-skin/`.
- The SessionStart hook uses the checkout's compiled CLI. The custom-commands reload shell calls `skin up`, and its stale check imports the same fingerprint functions from this tree. After moving the checkout, update those paths, the CLI links and the compatibility shim.
