import { defineConfig } from "vite";

// GitHub Pages serves this app from a sub-path
// (https://githubjoshuapark.github.io/muse_daily_expressions/), so all
// built asset URLs stay relative ("./assets/..."). Card content
// (daily-expressions.json) and MP3s (audio/...) are also referenced
// relatively at runtime, so the daily card job only has to update
// daily-expressions.json + audio/ in the repo root — no rebuild needed
// for content-only additions.
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    assetsDir: "assets",
  },
});
