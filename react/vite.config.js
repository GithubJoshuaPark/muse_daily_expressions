import { defineConfig } from "vite";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/* Build version id, stamped into dist/sw.js on every build
   (2026-12-26 Joshua: PWA home-screen icon must pick up changes).
   Because the version string inside sw.js changes each build, the
   browser's service-worker update check always finds a new worker
   after a deploy; cache names carry the version too, and the old
   ej-shell / ej-runtime caches are deleted on activation.
   Format: build time in KST, e.g. 20261226-171205. */
function buildVersionId() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  }).formatToParts(new Date()).reduce((acc, p) => (acc[p.type] = p.value, acc), {});
  return `${parts.year}${parts.month}${parts.day}-${parts.hour}${parts.minute}${parts.second}`;
}

const SW_VERSION = buildVersionId();

function stampServiceWorkerVersion() {
  return {
    name: "stamp-sw-version",
    apply: "build",
    closeBundle() {
      const swPath = join(process.cwd(), "dist", "sw.js");
      if (!existsSync(swPath)) return;
      const src = readFileSync(swPath, "utf8");
      writeFileSync(swPath, src.replaceAll("__SW_VERSION__", SW_VERSION));
      console.log(`sw.js version id: ${SW_VERSION}`);
    },
  };
}

// GitHub Pages serves this app from a sub-path
// (https://githubjoshuapark.github.io/muse_daily_expressions/), so all
// built asset URLs stay relative ("./assets/..."). Card content
// (daily-expressions.json) and MP3s (audio/...) are also referenced
// relatively at runtime, so the daily card job only has to update
// daily-expressions.json + audio/ in the repo root — no rebuild needed
// for content-only additions.
export default defineConfig({
  base: "./",
  define: {
    __BUILD_VERSION__: JSON.stringify(SW_VERSION),
  },
  plugins: [stampServiceWorkerVersion()],
  build: {
    outDir: "dist",
    assetsDir: "assets",
  },
});
