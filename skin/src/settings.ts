import fs from "node:fs";
import type { Paths } from "./paths.ts";

export type SkinSettings = {
  disabledFeatures: string[];
  tabs: boolean;
  images: "chips" | "thumbs" | false;
};

// Only these fields affect the generated bundle. Timestamps and applied
// records in the same JSON file must never cause a rebuild loop.
export function skinSettings(paths: Paths): SkinSettings {
  const raw = fs.existsSync(paths.tweakccConfig) ? JSON.parse(fs.readFileSync(paths.tweakccConfig, "utf8")).skin : undefined;
  const { disabledFeatures = [], tabs = false, images = "chips" } = raw ?? {};
  if (!Array.isArray(disabledFeatures) || !disabledFeatures.every(name => typeof name === "string"))
    throw new Error("skin.disabledFeatures must be an array of feature names");
  if (typeof tabs !== "boolean" || !["chips", "thumbs", false].includes(images))
    throw new Error("Expected boolean skin.tabs and skin.images set to chips, thumbs or false");
  return { disabledFeatures, tabs, images };
}
