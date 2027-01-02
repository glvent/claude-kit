# Integrated skin

Restyles the Claude Code terminal UI by patching the installed binary with named slots and loading a separately built bundle of React components.

## Setup

```sh
cd ..
mise run setup
```

## Commands

`mise tasks ls` lists the tasks. `mise run ci` runs what CI runs; run it before finishing.

## Conventions

- Node runs the `.ts` files directly, so imports name the `.ts` file and only erasable syntax is allowed (no enums, no parameter properties).
- `tweakcc skin up` and `tweakcc --apply` rewrite the installed Claude Code binary. Verify with `tweakcc skin check` or `tweakcc skin apply --out <path>` unless asked to patch.
- To read stock Claude Code, run `tweakcc skin find '<text>' 'function <name>(' --in <chunk>`. It prints the whole function around each text in about a second. Pass every text you need in one call, and do not write your own scripts to search or slice the binary.
- Components, features and the plugin use tokens from `src/tokens`, never literal colors or glyphs. A fixed color gets one name in `src/tokens/palette.ts`, and roles in `color.ts` pick from there.
- To change the look, edit a token or a shared part, then run `tweakcc skin screens --sheet <file>.html`. It draws both Claude Code versions, with a before and after for each screen that changed. Review both, then run `tweakcc skin screens --update` and commit the references with the change.
- Text in `src/snap/scenes.ts` is made up, because its captures are committed.

## Agent skills

### Issue tracker

Issues live in GitHub Issues, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.
