import type { BundleFeature } from "./features/feature.ts";

export type Config = {
  /** The enabled features. One that needs a slot or host binding the binary lacks is left out at load. */
  features: BundleFeature[];
};

export const defineConfig = (config: Config): Config => config;
