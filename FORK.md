# Local tweakcc fork

Use the `glvent` branch for daily work. `upstream` tracks Piebald-AI/tweakcc. `origin` is the GitHub fork. The local branch includes the original skin history, including local commits, and must be reviewed for private material before publishing. Keep personal settings, prompt data, binaries, fonts and installation records outside Git.

## Daily use

| Command | Effect |
| --- | --- |
| `tweakcc` | Open the original tweakcc settings editor. |
| `tweakcc --apply` | Show the plan and apply saved settings and the entire skin together on a native split build. |
| `tweakcc skin up` | Run the same update used by `/reload`. Skip unchanged inputs and rebuild only the bundle for visual edits. |
| `tweakcc skin build` | Rebuild the visual bundle. Restart Claude Code to load it. |
| `tweakcc skin doctor` | Check the installed runtime, bundle and latest report. |
| `tweakcc skin check` | Run a full isolated install and smoke test using the pristine backup. |
| `tweakcc skin check --binary /path/to/stock/claude` | Check a prospective release before switching. Use a trusted, unmodified executable. |
| `tweakcc skin apply --out /path/to/new-file` | Save a patched preview and its JSON report without touching the current install. Use a new filename. The preview loads the normal runtime bundle at launch. |
| `tweakcc --restore` | Restore the matching stock backup. Reload and SessionStart leave it alone until the next apply. |

For a single session with the visual bundle disabled, launch `CLAUDE_SKIN=0 claude`. Native tweakcc patches remain. A filtered `--apply --patches ...` is an upstream diagnostic operation that starts from the stock backup and excludes the skin. Use a full apply to return to the integrated look.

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
```

Review failures before running `tweakcc --apply`. Check `tweakcc skin doctor` and open a fresh fullscreen session. A newer Claude Code release can change native layout or minified identifiers independently of a tweakcc release. A successful check for one version does not cover another.

## Merge boundaries

- The first local commit contains the previously installed 4.5.0 compatibility fixes and auto-close pairs. Retire individual patches when upstream covers them and their tests pass.
- `src/skin.ts` is the bridge to the private skin package. The `skin` command lives alongside upstream subcommands. Keep upstream's native loader, configuration, prompts and backup validation.
- In `src/patches/index.ts`, pass the modified JavaScript map through the skin immediately before computing changed modules. Keep the parse checks and one final repack. The native backup stays pristine while the candidate is validated.
- `skin/src/integrate.ts` owns staging, feature checks, the smoke test and the final swap. A failed strict check prevents installing an incomplete design. The final binary hash and patch fingerprint share `~/.tweakcc/applied.json`. The bundle, tokens, report and runtime log stay in `~/.tweakcc/claude-skin/`.
- The SessionStart hook uses the checkout's compiled CLI. The custom-commands reload shell calls `skin up`, and its stale check imports the same fingerprint functions from this tree. After moving the checkout, update those paths, the CLI links and the compatibility shim.
