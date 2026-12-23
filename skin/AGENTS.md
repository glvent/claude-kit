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
- Components and features use tokens from `src/tokens`, never literal colors or glyphs.

## Agent skills

### Issue tracker

Issues live in GitHub Issues, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.
