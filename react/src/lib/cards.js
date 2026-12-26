/* Card content helpers.
   All card content lives in daily-expressions.json (repo root /
   public/), fetched at runtime. Adding a card = update that JSON
   (+ audio/*.mp3); no rebuild needed for content-only changes.
   See the JSON _meta.updateProcedure for the daily add procedure
   (tokenization preprocessing, cosine-similarity postprocessing,
   voice rule: front main = male, back ex = female). */

export const LANGS = ["en", "ja", "ch"];
export const LANG_LABEL = { en: "English", ja: "日本語", ch: "中文" };

export function htmlLang(l) {
  return l === "ja" ? "ja" : l === "ch" ? "zh-CN" : "en";
}
export function cardMain(l, c) {
  return l === "en" ? c.e : l === "ja" ? c.jp : c.zh;
}
export function cardSub(l, c) {
  return l === "ja" ? c.romaji : l === "ch" ? c.pinyin : "";
}
export function cardMeaning(l, c) {
  return l === "en" ? c.m : c.meaning;
}

export function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function storageGet(k) {
  try { return window.localStorage.getItem(k); } catch { return null; }
}
export function storageSet(k, v) {
  try { window.localStorage.setItem(k, v); } catch { /* ignore */ }
}
export function storageRemove(k) {
  try { window.localStorage.removeItem(k); } catch { /* ignore */ }
}

/* Fetch + validate daily-expressions.json, fill missing ids, and
   return { decks, cardById }. */
export async function loadCardData() {
  let data = null;
  try {
    const res = await fetch("daily-expressions.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("data " + res.status);
    data = await res.json();
    /* keep a last-good copy in IndexedDB for offline reopen */
    import("./storage.js").then((m) => m.cacheCardData(data)).catch(() => {});
  } catch (e) {
    /* offline / SW unavailable: fall back to the IndexedDB copy */
    const m = await import("./storage.js").catch(() => null);
    data = m ? await m.loadCachedCardData() : null;
    if (!data) throw e;
  }
  if (!data || !Array.isArray(data.en) || !Array.isArray(data.ja) ||
      !Array.isArray(data.ch) ||
      !data.en.length || !data.ja.length || !data.ch.length) {
    throw new Error("data shape");
  }
  const decks = { en: data.en, ja: data.ja, ch: data.ch };
  const cardById = {};
  LANGS.forEach((l) => {
    decks[l].forEach((c, idx) => {
      if (!c.id) c.id = l + "-" + String(idx + 1).padStart(2, "0");
      cardById[c.id] = { lang: l, idx, card: c };
    });
  });
  return { decks, cardById };
}

/* ---------- deep link (?lang=ja&card=34) ----------
   card is the 1-based card number shown on the badge (ja-34 / en57
   forms accepted too; an explicit lang wins over the id prefix). */
export function deepLinkTarget() {
  try {
    const p = new URLSearchParams(window.location.search);
    let l = p.get("lang");
    if (l !== "en" && l !== "ja" && l !== "ch") l = null;
    const raw = (p.get("card") || "").trim().toLowerCase();
    let num = null;
    const m = raw.match(/^(en|ja|ch)-?(\d{1,3})$/);
    if (m) { if (!l) l = m[1]; num = parseInt(m[2], 10); }
    else if (/^\d{1,3}$/.test(raw)) num = parseInt(raw, 10);
    if (!l || !num) return null;
    return { lang: l, num };
  } catch { return null; }
}

export function urlLang() {
  try {
    const q = new URLSearchParams(window.location.search).get("lang");
    return q === "en" || q === "ja" || q === "ch" ? q : null;
  } catch { return null; }
}

/* keep the address (?lang=…&card=…) in sync with the shown card */
export function syncCardUrl(lang, idx) {
  try {
    const params = new URLSearchParams(window.location.search);
    params.set("lang", lang);
    params.set("card", String(idx + 1));
    window.history.replaceState(null, "", "?" + params.toString());
  } catch { /* ignore */ }
}
