# Claude Code skin

The look of Claude Code: UI hooks, React components and the tools to build and check them. See [the fork guide](../FORK.md) for installing, settings and upstream merges.

On 2.1.337 the skin patches the binary with slots. A slot is a place where the bundle can replace a component (`fill`), modify props (`props`), change a value (`value`) or control visibility (`gate`). Without a handler, a slot draws stock. On 2.1.357 [a plugin](docs/plugin.md) draws the same features.

| Folder | Contents |
| --- | --- |
| `claude-skin.config.ts` | The features that are on, in order |
| `src/tokens` | Colors and glyphs |
| `src/components`, `src/features` | What the skin draws, and where |
| `src/patch` | Changes to the binary: `slots`, `host` bindings, and `rewrites` that need no slot |
| `src/runtime`, `src/host` | What the patched binary loads, and its React |
| `src/install`, `src/integrate.ts` | Staging, checks and the swap |
| `plugin`, `src/plugin` | The 2.1.357 plugin, and its build and launcher |
| `src/commands`, `src/cli.ts` | The `tweakcc skin` commands |
| `src/snap` | Screen captures and their references |
| `src/sync` | Token export to tweakcc and the status line |

Components, features, slots and the plugin are grouped by the part of the screen they change:

- `reply`: Claude's text, code, links and colors
- `prompt`: the input box, sent prompts, suggestions and the hints around them
- `session`: the header, tabs, resume, reload and the agents view
- `activity`: tool calls, commands, tasks and plans

`slots/shared` holds the slots that belong to no single area, and `features/tidy` the folding and images.

## Add a visual feature

1. If no slot fits, run `tweakcc skin new slot prompt/promptRow --anchor 'case"codespan":{let'` with a unique piece of stock code. Replace minified names with `ID` patterns and name each slot.
2. Run `tweakcc skin new feature prompt/promptRow` and, if needed, `tweakcc skin new component prompt/PromptRow`. Add the feature to `claude-skin.config.ts`.
3. Use tokens from `src/tokens`, and look at the result with `tweakcc skin preview PromptRow`.
4. Run `mise run ci`, and `tweakcc skin check` if a slot changed. Otherwise a bundle rebuild is enough.
