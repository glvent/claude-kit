export type SavedHeading = { id: string; title: string; branch: string };

declare module "claude-code" {
  interface PluginState {
    "tweakcc-skin": { heading: SavedHeading };
  }
}
