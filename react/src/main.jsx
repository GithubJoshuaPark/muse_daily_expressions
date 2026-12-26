import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./style.css";
import { requestPersistentStorage } from "./lib/storage.js";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);

/* PWA: register the service worker (offline app shell + card data).
   Production only, so `vite dev` never serves stale modules.
   A waiting worker is told to take over immediately; the worker
   itself cleans old ej-shell / ej-runtime caches on activate,
   so users are never stuck on an old version. The audio cache
   (ej-cards-audio-v2) is managed by src/lib/audio.js separately. */
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").then((reg) => {
      if (reg.waiting) reg.waiting.postMessage("SKIP_WAITING");
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller) {
            sw.postMessage("SKIP_WAITING");
          }
        });
      });
    }).catch(() => { /* offline support is progressive enhancement */ });
  });
}

requestPersistentStorage();

/* Capture Chrome's install prompt so the 홈 화면에 추가 sheet can
   offer a one-tap "앱 설치하기" button where supported. */
window.addEventListener("beforeinstallprompt", (ev) => {
  ev.preventDefault();
  window.__deferredInstallPrompt = ev;
});
window.addEventListener("appinstalled", () => {
  window.__deferredInstallPrompt = null;
});
