# claude-kit

A fork of [tweakcc](https://github.com/Piebald-AI/tweakcc) with a built-in skin for Claude Code. Work on the `glvent` branch. `origin` is the public GitHub fork and `upstream` is tweakcc.

It supports two Claude Code versions side by side:

- **2.1.337** is plain `claude`. tweakcc patches the binary, so it has the full look.
- **2.1.357** starts with `tweakcc skin run`. Its binary cannot be patched, so a plugin draws the skin.

## Daily use

| Command               | Effect                                                                |
| --------------------- | --------------------------------------------------------------------- |
| `tweakcc`             | Open the settings editor.                                             |
| `tweakcc --apply`     | Patch the installed Claude Code with the saved settings and the skin. |
| `tweakcc --restore`   | Put stock Claude Code back until the next apply.                      |
| `tweakcc skin run`    | Start the newest installed Claude Code with the plugin.               |
| `tweakcc skin up`     | Rebuild and apply only what changed. `/reload` runs this.             |
| `tweakcc skin doctor` | Report what is installed and what went wrong.                         |

`tweakcc skin --help` lists the commands for changing and checking the look.

Start one session without the skin with `CLAUDE_SKIN=0 claude`. tweakcc's own patches stay. `tweakcc --apply --patches ...` starts from stock and leaves the skin out, so run a full apply afterwards.

`tweakcc skin run` picks the highest version in `~/.local/share/claude/versions/`. Claude's own arguments go after `--`, and `--binary` picks a version:

```sh
tweakcc skin run -- --resume
tweakcc skin run --binary ~/.local/share/claude/versions/2.1.357
```

[The plugin reference](skin/docs/plugin.md) covers its session picker, suggestions, optional filter and what each feature can draw.

## Settings

tweakcc's settings are in `settings` in `~/.tweakcc/config.json`. The skin's are next to it, with these defaults:

```json
{
  "skin": {
    "disabledFeatures": [],
    "tabs": false,
    "images": "chips"
  }
}
```

- `disabledFeatures` takes names from `skin/claude-skin.config.ts`, such as `["tidySpinner", "tidyDuration"]`, and brings back the stock look for each.
- `images` is `"chips"`, `"thumbs"` or `false`, for image paths in replies.

Run `/reload` or `tweakcc skin up` after a change. Settings that change native code need `tweakcc --apply`.

## Setup

```sh
cd ~/Code/claude-kit
mise install
mise run setup
mise run ci
```

mise pins Node 24.22.3 and Bun 1.3.14, because the native test fixture fails with Bun 1.4.0. The root and `skin/` install their own dependencies, since the settings editor and the component previews need different Ink and React versions. The CLI loads the skin from this checkout, so the npm tarball alone does not work.

If you move the checkout, update the `tweakcc` link in `~/.local/bin`, the SessionStart hook in `~/.claude/settings.json`, and the paths in `~/.claude/mods/custom-commands/shell/`.

## Merge upstream

Start with a clean working tree.

```sh
git switch glvent
git fetch upstream --tags
git log --oneline HEAD..upstream/main
git merge --no-ff upstream/main
mise run setup
mise run ci
tweakcc skin check
tweakcc skin check --binary ~/.local/share/claude/versions/2.1.357
```

Fix failures before running `tweakcc --apply`, then run `tweakcc skin doctor` and open a new fullscreen session. Each check covers one Claude Code version only.

To keep merges easy:

- Put new code in `skin/`. `src/skin.ts` is the only bridge to it.
- Keep upstream's native loader, configuration, prompts and backup checks.
- In `src/patches/index.ts`, the skin gets the modified JavaScript just before the changed modules are computed. Keep the parse checks and the single repack.
- `skin/src/integrate.ts` stages the install, runs the smoke test and swaps the binary in. A failed check installs nothing.
- Drop a local patch once upstream covers it and its tests pass.

The repository is public. Keep personal settings, prompt data, binaries, fonts and installation records out of Git.
