// The bundle entry: esbuild builds this into the one file the runtime loads.
import config from "../claude-skin.config.ts";
import { registerFeatures } from "./features/register.ts";
import { ABI } from "./runtime/abi.ts";
import type { RuntimeApi } from "./runtime/api.ts";

export const abi = ABI;
export const register = (api: RuntimeApi): void => registerFeatures(api, config.features);
