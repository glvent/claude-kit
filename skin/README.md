# claude-skin

Restyles the Claude Code terminal UI. Claude-skin patches the installed binary once with small named hooks, called slots. The look lives in a separate bundle of React components and pure callbacks that you can rebuild without repatching.

## Quickstart

Node 22.18 or later runs the TypeScript directly, so there is no build step for the CLI itself.

1. Install dependencies:

   ```sh
   pnpm install
   ```

2. Build the bundle and patch the installed binary:

   ```sh
   node bin/claude-skin up
   ```

3. Restart Claude Code. The `reload` mod's `claude-reload.sh` runs `claude-skin up` before each relaunch.

4. Confirm it took:

   ```sh
   node bin/claude-skin doctor
   ```

## How it works

```mermaid
flowchart LR
  binary["Claude Code binary"] --> engine["patch engine"]
  slots["src/patch/slots"] --> engine
  legacy["tweakcc custom patches"] --> engine
  engine --> patched["patched binary + runtime"]
  config["claude-skin.config.ts"] --> build["claude-skin build"]
  features["src/features + src/components"] --> build
  build --> bundle["bundle.cjs"]
  bundle -->|"loaded at startup"| patched
```

- **Slots** expose one thing each and make no look decisions. There are four kinds:
  - `fill` replaces an element.
  - `props` merges props.
  - `value` swaps a value.
  - `gate` shows or hides an element.
- With no bundle, every slot returns the stock value.
- **Bundle features** hold the look. Each one names the slots and host bindings it needs. The runtime leaves out any feature whose slots the binary lacks and logs it, rather than crashing.
- A native feature that shares a name with a legacy tweakcc patch supersedes that patch. The legacy `.mjs` stays as the fallback.

## Commands

| Command | What it does |
|---|---|
| `up` | Builds and applies only what is stale. `/reload` runs it. |
| `apply [--strict] [--out <path>]` | Patches the installed binary, or writes a patched copy to `<path>`. |
| `build` | Bundles the features into `bundle.cjs`. |
| `check [--binary <path>]` | Dry-runs every anchor and the bundle's fit, and writes nothing. Point `--binary` at a new Claude Code before you update. |
| `doctor` | Reports the runtime ABI, the bundle, the last apply's skipped features, literal colors and the runtime log. Exits `1` on a failure. |
| `restore` | Reinstalls the unpatched base and holds it there. |
| `sync [--dry-run]` | Writes the tokens to tweakcc's `config.json` and `tokens.sh`. |
| `snap [flags]` | Captures a frame of the Claude Code screen. Run `node bin/claude-skin --help` for the flags. |
| `new <feature\|component\|slot> <name>` | Scaffolds the files and their tests, then prints where to register them. A slot also needs `--anchor <text>`: stock text to cut its fixture around. |
| `preview <Component> [--props <json>] [--cols <n>] [--rows <n>]` | Draws one component in this terminal in the active theme's colors. `<Name>.preview.tsx` sets its props when it exists. |

## Adding a look change

1. Find stock text near the element you want to change, then scaffold a slot group around it:

   ```sh
   node bin/claude-skin new slot promptRow --anchor 'case"codespan":{let'
   ```

2. Rewrite the anchor to name minified identifiers as `ID`, and give the slot a real name in place of `promptRow.todo`.
3. Scaffold the feature that fills the slot, and a component if it draws anything:

   ```sh
   node bin/claude-skin new feature promptRow
   node bin/claude-skin new component PromptRow
   ```

4. Register the new files where `new` tells you to, then iterate with `preview`. Finish with `check`, `up` and `doctor`.

Components and features use tokens from `src/tokens`, never literal colors or glyphs. A test enforces this, and `doctor` reports any violations.

## Files

Outputs go in `~/.tweakcc/claude-skin/`:

| File | Holds |
|---|---|
| `base.bin` | The unpatched binary that every apply starts from |
| `bundle.cjs` | The built look |
| `state.json` | The install stamp, patch fingerprint and held flag |
| `report.json` | The last apply or check, feature by feature |
| `runtime.log` | Slot errors and left-out features, written from inside Claude Code |

<details><summary>Environment overrides</summary>

| Variable | Default |
|---|---|
| `CLAUDE_SKIN_HOME` | `~/.tweakcc/claude-skin` |
| `CLAUDE_SKIN_BINARY` | `~/.local/bin/claude` |
| `CLAUDE_SKIN_TWEAKCC_DIR` | `~/.tweakcc` |
| `CLAUDE_SKIN_CLAUDE_DIR` | `$CLAUDE_CONFIG_DIR`, else `~/.claude` |
| `CLAUDE_SKIN_TWEAKCC_DIST` | `/opt/homebrew/lib/node_modules/tweakcc/dist` |
| `CLAUDE_SKIN_PATCH_ERROR` | `~/.claude/state/reload/patch-error` |

</details>

## Layout

```text
src/
  commands/    one file per CLI command
  patch/       engine, slots/ (binary rewrites), legacy/ (tweakcc fallbacks)
  runtime/     the slot runtime embedded in the binary
  features/    bundle features: callbacks per slot
  components/  React components the features draw
  tokens/      colors, glyphs, spacing, motion
  host/        @host: the binary's Box/Text in the bundle, fakes in tests
  sync/        token export to tweakcc and the shell
claude-skin.config.ts  which features are on, in order
```

## Development

| Task | Command |
|---|---|
| Type-check and test | `mise run ci` |
| Tests only | `mise run test` |
| One file | `pnpm exec vitest run src/commands/doctor.test.ts` |
