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

/* ---- PWA update check + "Updating..." toast (2026-12-26 Joshua) ----
   Tapping the home-screen icon must reflect the latest deploy.
   Every build stamps a new version id into sw.js (vite.config.js)
   and into this bundle (__BUILD_VERSION__). On load we:
     1. register the worker with updateViaCache:"none", so the
        update check never reads a stale sw.js from HTTP cache;
     2. ask the controlling worker for its version id and compare
        with this bundle's build version;
     3. run reg.update() (also when the installed app comes back
        to the foreground, e.g. home-screen icon tap resuming it).
   When a newer worker is found, a small "Updating..." toast shows
   in the center of the screen, the new worker is told to take
   over, and the page reloads once so the change is visible.
   First install (no controller yet) never toasts or reloads.
   Daily card content is separate: daily-expressions.json stays
   network-first in sw.js + cache:"no-cache" fetch, so new cards
   appear without any app update. */
function showUpdatingToast() {
  if (document.querySelector(".updating-toast")) return;
  const el = document.createElement("div");
  el.className = "updating-toast";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.innerHTML =
    '<span class="updating-spinner" aria-hidden="true"></span>' +
    "<span>Updating...</span>";
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let updateHandled = false;
  let lastCheck = 0;

  const reloadOnceForUpdate = () => {
    /* At most one auto-reload per build version per tab session,
       so a version mismatch can never loop. */
    try {
      if (sessionStorage.getItem("ej-updating-reload") === __BUILD_VERSION__) return;
      sessionStorage.setItem("ej-updating-reload", __BUILD_VERSION__);
    } catch (e) { /* private mode: still reload once via updateHandled */ }
    window.location.reload();
  };

  const applyUpdate = (worker) => {
    if (updateHandled || !hadController) return;
    updateHandled = true;
    showUpdatingToast();
    if (worker) worker.postMessage("SKIP_WAITING");
    /* controllerchange normally triggers the reload; this is the
       fallback if activation already happened. The toast stays
       visible briefly so the user sees why the screen refreshes. */
    setTimeout(reloadOnceForUpdate, 1600);
  };

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) return;
    if (!updateHandled) {
      updateHandled = true;
      showUpdatingToast();
    }
    setTimeout(reloadOnceForUpdate, 700);
  });

  const askControllerVersion = () => new Promise((resolve) => {
    const controller = navigator.serviceWorker.controller;
    if (!controller || typeof MessageChannel === "undefined") return resolve(null);
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 800);
    channel.port1.onmessage = (ev) => {
      clearTimeout(timer);
      resolve(ev.data && ev.data.version ? ev.data.version : null);
    };
    try {
      controller.postMessage("GET_VERSION", [channel.port2]);
    } catch (e) {
      clearTimeout(timer);
      resolve(null);
    }
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("sw.js", { updateViaCache: "none" })
      .then(async (reg) => {
        const checkForUpdate = () => {
          const now = Date.now();
          if (now - lastCheck < 30000) return;
          lastCheck = now;
          reg.update().catch(() => {});
        };

        if (reg.waiting && hadController) applyUpdate(reg.waiting);

        reg.addEventListener("updatefound", () => {
          const sw = reg.installing;
          if (!sw) return;
          sw.addEventListener("statechange", () => {
            if (sw.state === "installed" && hadController) applyUpdate(sw);
          });
        });

        /* Version-id check on load: page bundle vs controlling
           worker. A mismatch means a newer deploy exists even if
           the update event has not fired yet. */
        if (hadController) {
          const swVersion = await askControllerVersion();
          if (swVersion && swVersion !== __BUILD_VERSION__) {
            checkForUpdate();
            /* If no new worker shows up shortly (partial deploy),
               still refresh once behind the toast. */
            setTimeout(() => {
              if (!updateHandled && !reg.installing && !reg.waiting) applyUpdate(null);
            }, 2500);
          }
        }

        checkForUpdate();

        /* Home-screen icon tap often resumes the installed app
           instead of reloading it; re-check when it returns to
           the foreground so changes still land. */
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") checkForUpdate();
        });
        window.addEventListener("pageshow", checkForUpdate);
      })
      .catch(() => { /* offline support is progressive enhancement */ });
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
