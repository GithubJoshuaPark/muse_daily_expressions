/* IndexedDB user state: resume where you left off.
   One snapshot object holds everything needed to reopen exactly as
   the service was left: last language, per-language card order +
   position + card, 즐겨찾기만 보기, seen / 알아요 / 즐겨찾기,
   playback speed, font size, theme, page sound, last visit time.
   IndexedDB is the source of truth; a synchronous localStorage
   mirror is kept as fallback (IndexedDB unavailable/blocked, or the
   app closed before the async write landed — newer savedAt wins)
   and so theme/font size can apply before first paint. Legacy
   localStorage values migrate into the snapshot on first run.
   Keys are unchanged from the Vanilla JS version, so existing
   users keep their state across the React migration. */
import { LANGS, storageGet, storageSet } from "./cards.js";

export const LANG_KEY = "english-japanese-cards:lang";
export const SEEN_KEYS = {
  en: "english-japanese-cards:seen:en",
  ja: "english-japanese-cards:seen:ja",
  ch: "english-japanese-cards:seen:ch",
};
export const KNOWN_KEY = "english-japanese-cards:known";
export const FAV_KEY = "english-japanese-cards:favorites";
export const SPEED_KEY = "english-japanese-cards:speed";
export const THEME_KEY = "english-japanese-cards:theme";
export const FONT_SIZE_KEY = "english-japanese-cards:font-size";
export const FLIP_SOUND_KEY = "english-japanese-cards:flip-sound";
export const SPEEDS = [0.7, 1, 1.2];
export const THEMES = ["system", "light", "dark"];
export const FONT_SIZES = ["small", "normal", "large", "xlarge"];

const STATE_LS_KEY = "english-japanese-cards:state:v1";
const IDB_NAME = "english-japanese-cards";
const IDB_STORE = "state";
const IDB_KEY = "userState:v1";

let idbDbPromise = null;
export let idbUsable = false;

function idbOpen() {
  if (idbDbPromise) return idbDbPromise;
  idbDbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error("no indexedDB")); return; }
    let req;
    try { req = window.indexedDB.open(IDB_NAME, 1); }
    catch (e) { reject(e); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); idbDbPromise = null; };
      resolve(db);
    };
    req.onerror = () => reject(req.error || new Error("indexedDB open"));
    req.onblocked = () => reject(new Error("indexedDB blocked"));
  });
  /* a failed open may succeed on a later visit; don't cache rejection */
  idbDbPromise.catch(() => { idbDbPromise = null; });
  return idbDbPromise;
}

/* resolves { ok, snap }: ok=false means IndexedDB could not be read */
function idbReadSnapshot() {
  const read = idbOpen().then((db) => new Promise((resolve, reject) => {
    let req;
    try {
      req = db.transaction(IDB_STORE, "readonly").objectStore(IDB_STORE).get(IDB_KEY);
    } catch (e) { reject(e); return; }
    req.onsuccess = () => {
      const v = req.result;
      resolve({ ok: true, snap: v && typeof v === "object" ? v : null });
    };
    req.onerror = () => reject(req.error || new Error("indexedDB get"));
  })).catch(() => ({ ok: false, snap: null }));
  /* never let a hung IndexedDB stall opening */
  const timeout = new Promise((resolve) => {
    setTimeout(() => resolve({ ok: false, snap: null, timedOut: true }), 1500);
  });
  return Promise.race([read, timeout]);
}

function idbWriteSnapshot(snap) {
  return idbOpen().then((db) => new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(snap, IDB_KEY);
    } catch (e) { reject(e); return; }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("indexedDB put"));
    tx.onabort = () => reject(tx.error || new Error("indexedDB abort"));
  }));
}

function readLsSnapshot() {
  try {
    const v = JSON.parse(storageGet(STATE_LS_KEY) || "null");
    return v && typeof v === "object" ? v : null;
  } catch { return null; }
}

/* IndexedDB first; the localStorage mirror only wins when newer. */
export async function loadPersistedSnapshot() {
  const lsSnap = readLsSnapshot();
  const res = await idbReadSnapshot();
  idbUsable = !!res.ok;
  if (res.snap && (!lsSnap || (res.snap.savedAt || 0) >= (lsSnap.savedAt || 0))) {
    return res.snap;
  }
  return lsSnap;
}

let persistTimer = null;
let pendingSnap = null;

function writeSnapshotMirrors(snap) {
  storageSet(STATE_LS_KEY, JSON.stringify(snap));
  storageSet(LANG_KEY, snap.lang);
  LANGS.forEach((l) => storageSet(SEEN_KEYS[l], JSON.stringify(snap.seen[l] || [])));
  storageSet(KNOWN_KEY, JSON.stringify(snap.known));
  storageSet(FAV_KEY, JSON.stringify(snap.favorites));
  storageSet(SPEED_KEY, String(snap.settings.speed));
  storageSet(THEME_KEY, snap.settings.theme);
  storageSet(FONT_SIZE_KEY, snap.settings.fontSize);
  storageSet(FLIP_SOUND_KEY, snap.settings.flipSoundOn ? "on" : "off");
}

function flushIdbPersist() {
  persistTimer = null;
  const snap = pendingSnap;
  pendingSnap = null;
  if (snap && idbUsable) {
    idbWriteSnapshot(snap).catch(() => { idbUsable = false; });
  }
}

/* localStorage mirror lands immediately, IndexedDB write debounced */
export function persistSnapshot(snap) {
  writeSnapshotMirrors(snap);
  pendingSnap = snap;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(flushIdbPersist, 200);
}

export function persistSnapshotNow(snap) {
  if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
  writeSnapshotMirrors(snap);
  pendingSnap = snap;
  flushIdbPersist();
}

/* ---------- legacy localStorage reads (first-run migration) ---------- */

export function loadSeenLegacy(decks, lang) {
  const seen = {};
  try {
    const saved = JSON.parse(storageGet(SEEN_KEYS[lang]) || "[]");
    if (Array.isArray(saved)) saved.forEach((i) => {
      if (Number.isInteger(i) && i >= 0 && i < decks[lang].length) seen[i] = true;
    });
  } catch { /* ignore */ }
  return seen;
}

export function loadIdSetLegacy(key) {
  const set = {};
  try {
    const saved = JSON.parse(storageGet(key) || "[]");
    if (Array.isArray(saved)) saved.forEach((id) => {
      if (typeof id === "string" && /^(en|ja|ch)-\d+$/.test(id)) set[id] = true;
    });
  } catch { /* ignore */ }
  return set;
}

export function initialSettings() {
  const speed = parseFloat(storageGet(SPEED_KEY));
  const theme = document.documentElement.getAttribute("data-theme");
  const fontSize = document.documentElement.getAttribute("data-font-size");
  return {
    speed: SPEEDS.includes(speed) ? speed : 1,
    theme: THEMES.includes(theme) ? theme : "system",
    fontSize: FONT_SIZES.includes(fontSize) ? fontSize : "normal",
    flipSoundOn: storageGet(FLIP_SOUND_KEY) !== "off",
  };
}

/* ---------- card-data backup in IndexedDB ----------
   Role split (2026-12-26): service worker caches the app shell and
   daily-expressions.json over HTTP; Cache Storage holds MP3s;
   IndexedDB holds the user-state snapshot above plus this last-good
   copy of the card data, so cards still open offline even where
   the service worker is unavailable. Network data always wins. */
const IDB_DATA_KEY = "cardData:v1";

export function cacheCardData(data) {
  if (!idbUsable) return;
  idbOpen().then((db) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(
      { savedAt: Date.now(), data }, IDB_DATA_KEY);
  }).catch(() => {});
}

export async function loadCachedCardData() {
  try {
    const db = await idbOpen();
    const v = await new Promise((resolve, reject) => {
      const req = db.transaction(IDB_STORE, "readonly")
        .objectStore(IDB_STORE).get(IDB_DATA_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return v && v.data ? v.data : null;
  } catch { return null; }
}

/* Ask the browser to keep this origin's IndexedDB + caches instead
   of evicting them under storage pressure (granted silently for
   installed / frequently used PWAs; harmless where unsupported). */
export function requestPersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persisted()
        .then((already) => { if (!already) return navigator.storage.persist(); })
        .catch(() => {});
    }
  } catch { /* ignore */ }
}
