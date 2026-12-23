# Integrated Claude Code skin

This directory contains tweakcc's UI hooks, React components and private build tools. See [the fork guide](../FORK.md) for installation, settings, rollback and upstream merges. Use `tweakcc skin --help` for all commands.

The skin patches the same in-memory native graph as tweakcc. Slots expose places where the startup bundle can replace a component (`fill`), modify props (`props`), change a value (`value`), or control visibility (`gate`). The runtime returns the previous value when a slot has no handler. A feature requires all its slots and host bindings. Headless launches can omit terminal bindings, so use `tweakcc skin doctor` and an interactive session when diagnosing the look.

## Add a visual feature

1. Run `tweakcc skin new slot promptRow --anchor 'case"codespan":{let'` if the necessary slot does not exist. Use a unique anchor from stock Claude Code.
2. Replace changing minified identifiers with `ID` patterns and name each new slot.
3. Use `tweakcc skin new feature promptRow` and, if needed, `tweakcc skin new component PromptRow`. Register the feature in `claude-skin.config.ts`.
4. Use tokens from `src/tokens` and preview with `tweakcc skin preview PromptRow`.
5. Run `mise run ci` here and `tweakcc skin check` before installing changed hooks. Existing-slot edits only need a bundle rebuild.

Native features take precedence over same-named legacy patches. Legacy definitions remain available to the engine as fallbacks. Full installs default to strict verification. The runtime bundle can also be rebuilt independently using `tweakcc skin build`.
