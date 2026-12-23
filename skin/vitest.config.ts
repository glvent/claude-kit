import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Components reach the host through `@host`. Tests give them npm ink instead.
    alias: { "@host": fileURLToPath(new URL("./src/host/testing.tsx", import.meta.url)) },
  },
  test: {
    dir: "src",
  },
});
