import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import TopBar from "./components/TopBar.jsx";
import Tracker from "./components/Tracker.jsx";
import FlashCard from "./components/FlashCard.jsx";
import WheelPicker from "./components/WheelPicker.jsx";
import Dock from "./components/Dock.jsx";
import QuizPanel from "./components/QuizPanel.jsx";
import ListPanel from "./components/ListPanel.jsx";
import SearchPanel from "./components/SearchPanel.jsx";
import InstallSheet from "./components/InstallSheet.jsx";
import {
  LANGS, LANG_LABEL, cardMain, deepLinkTarget, loadCardData, shuffle,
  storageGet, storageRemove, storageSet, syncCardUrl, urlLang,
} from "./lib/cards.js";
import { ensureSimilarities } from "./lib/similarity.js";
import { groupOrder, groupShuffleOrder } from "./lib/groupShuffle.js";
import {
  FLIP_SOUND_KEY, FONT_SIZE_KEY, FAV_KEY, KNOWN_KEY, LANG_KEY, SEEN_KEYS,
  SPEED_KEY, THEME_KEY, initialSettings, loadIdSetLegacy, loadPersistedSnapshot,
  loadSeenLegacy, persistSnapshot, persistSnapshotNow,
} from "./lib/storage.js";
import { applySpeed, audioPath, cacheAudio, speakFallback } from "./lib/audio.js";
import { playPageFlip, unlockFlipAudio } from "./lib/flipSound.js";

/* G1 unseen → G2 seen-not-known → G3 알아요 (groupShuffle.js,
   language-independent: a pack is just { code, cards }) */
function priorityOrder(decks, seen, knowns, lang) {
  return groupOrder(
    { code: lang, cards: decks[lang] },
    { seen: seen[lang], known: knowns });
}

/* validate a saved order: drop stale/duplicate indices, slot cards
   added since (daily additions) right after the card left open */
function sanitizeOrder(saved, len, afterCard) {
  const present = new Set();
  const order = [];
  if (Array.isArray(saved)) saved.forEach((i) => {
    if (Number.isInteger(i) && i >= 0 && i < len && !present.has(i)) {
      present.add(i);
      order.push(i);
    }
  });
  const missing = [];
  for (let i = 0; i < len; i++) if (!present.has(i)) missing.push(i);
  if (missing.length && order.length) {
    const at = afterCard != null ? order.indexOf(afterCard) : -1;
    if (at >= 0) order.splice(at + 1, 0, ...missing);
    else return missing.concat(order);
  }
  return order;
}

function restoreDeck(decks, seen, knowns, favs, l, savedDeck, useFavOnly) {
  const len = decks[l].length;
  if (!savedDeck || (!Array.isArray(savedDeck.order) &&
      !Array.isArray(savedDeck.savedOrder))) {
    return { order: priorityOrder(decks, seen, knowns, l), pos: 0, savedOrder: null };
  }
  const card = Number.isInteger(savedDeck.card) &&
    savedDeck.card >= 0 && savedDeck.card < len ? savedDeck.card : null;
  let full = sanitizeOrder(savedDeck.savedOrder || savedDeck.order, len, card);
  if (!full.length) full = priorityOrder(decks, seen, knowns, l);
  const savedPos = Math.min(Math.max(savedDeck.pos | 0, 0), len - 1);
  if (useFavOnly) {
    const filtered = full.filter((i) => favs[decks[l][i].id]);
    if (filtered.length) {
      let p = filtered.indexOf(card);
      if (p < 0) p = Math.min(savedPos, filtered.length - 1);
      return { order: filtered, pos: p, savedOrder: full };
    }
  }
  let pos = full.indexOf(card);
  if (pos < 0) pos = Math.min(savedPos, full.length - 1);
  return { order: full, pos, savedOrder: null };
}

function enterFavOnlyDeck(decks, favs, l, st) {
  const savedOrder = st.savedOrder || st.order.slice();
  const cur = st.order[st.pos];
  const order = savedOrder.filter((i) => favs[decks[l][i].id]);
  return { order, pos: Math.max(0, order.indexOf(cur)), savedOrder };
}

function exitFavOnlyDecks(deckState) {
  const next = { ...deckState };
  LANGS.forEach((l) => {
    const st = next[l];
    if (st.savedOrder) {
      const cur = st.order[st.pos];
      next[l] = {
        order: st.savedOrder, savedOrder: null,
        pos: Math.max(0, st.savedOrder.indexOf(cur)),
      };
    }
  });
  return next;
}

function copyFallback(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.left = "0";
  ta.style.opacity = "0";
  ta.style.fontSize = "16px"; /* keeps iOS from zooming on focus */
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* ignore */ }
  document.body.removeChild(ta);
  return ok;
}

function copyText(text, done) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => done(true),
      () => done(copyFallback(text)));
  } else {
    done(copyFallback(text));
  }
}

export default function App() {
  const [status, setStatus] = useState("loading"); /* loading|ready|error */
  const [decks, setDecks] = useState(null);
  const [cardById, setCardById] = useState({});
  const [lang, setLangState] = useState(() => {
    const q = urlLang();
    if (q) return q;
    const saved = storageGet(LANG_KEY);
    return saved === "ja" || saved === "ch" ? saved : "en";
  });
  const [panel, setPanel] = useState("cards");
  const [deckState, setDeckState] = useState({
    en: { order: [], pos: 0, savedOrder: null },
    ja: { order: [], pos: 0, savedOrder: null },
    ch: { order: [], pos: 0, savedOrder: null },
  });
  const [seen, setSeen] = useState({ en: {}, ja: {}, ch: {} });
  const [knowns, setKnowns] = useState({});
  const [favs, setFavs] = useState({});
  const [favOnly, setFavOnly] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [renderKey, setRenderKey] = useState(0);
  const [settings, setSettings] = useState(initialSettings);
  const [menuOpen, setMenuOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [playingKey, setPlayingKey] = useState(null);
  const [copiedKind, setCopiedKind] = useState(null);
  const [popFav, setPopFav] = useState(false);
  const [popKnown, setPopKnown] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [knownResetArmed, setKnownResetArmed] = useState(false);
  const [quizKey, setQuizKey] = useState(0);

  const audioRef = useRef(null);
  const backRef = useRef(null);
  const exampleRef = useRef(null);
  const playTokenRef = useRef(0);
  const toastTimerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const resetTimerRef = useRef(null);
  const sessionStartedAtRef = useRef(Date.now());
  const snapshotRef = useRef(null);
  const flippedRef = useRef(false);
  const playingKeyRef = useRef(null);
  flippedRef.current = flipped;
  playingKeyRef.current = playingKey;

  const ready = status === "ready";
  const curIdx = ready ? deckState[lang].order[deckState[lang].pos] : null;
  const curCard = ready && curIdx != null ? decks[lang][curIdx] : null;

  const counts = useMemo(() => decks
    ? { en: decks.en.length, ja: decks.ja.length, ch: decks.ch.length }
    : { en: 0, ja: 0, ch: 0 }, [decks]);
  const favCounts = useMemo(() => {
    if (!decks) return { en: 0, ja: 0, ch: 0 };
    const out = {};
    LANGS.forEach((l) => {
      out[l] = decks[l].filter((c) => favs[c.id]).length;
    });
    return out;
  }, [decks, favs]);
  const knownCounts = useMemo(() => {
    if (!decks) return { en: 0, ja: 0, ch: 0 };
    const out = {};
    LANGS.forEach((l) => {
      out[l] = decks[l].filter((c) => knowns[c.id]).length;
    });
    return out;
  }, [decks, knowns]);
  const seenCounts = useMemo(() => ({
    en: Object.keys(seen.en).length,
    ja: Object.keys(seen.ja).length,
    ch: Object.keys(seen.ch).length,
  }), [seen]);

  const isFav = useCallback((l, idx) =>
    !!(decks && decks[l][idx] && favs[decks[l][idx].id]), [decks, favs]);
  const isKnown = useCallback((l, idx) =>
    !!(decks && decks[l][idx] && knowns[decks[l][idx].id]), [decks, knowns]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 2400);
  }, []);

  /* ---------- load data + restore session ---------- */
  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const [{ decks: d, cardById: byId }, snap] = await Promise.all([
        loadCardData(),
        loadPersistedSnapshot(),
      ]);
      ensureSimilarities(d, byId);

      let seenInit, knownInit, favInit, settingsInit = initialSettings();
      if (snap) {
        seenInit = { en: {}, ja: {}, ch: {} };
        LANGS.forEach((l) => {
          const arr = snap.seen && snap.seen[l];
          if (Array.isArray(arr)) arr.forEach((i) => {
            if (Number.isInteger(i) && i >= 0 && i < d[l].length) seenInit[l][i] = true;
          });
        });
        knownInit = {};
        if (Array.isArray(snap.known)) snap.known.forEach((id) => {
          if (typeof id === "string" && /^(en|ja|ch)-\d+$/.test(id)) knownInit[id] = true;
        });
        favInit = {};
        if (Array.isArray(snap.favorites)) snap.favorites.forEach((id) => {
          if (typeof id === "string" && /^(en|ja|ch)-\d+$/.test(id)) favInit[id] = true;
        });
        if (snap.settings) {
          settingsInit = { ...settingsInit, ...snap.settings };
        }
      } else {
        seenInit = {
          en: loadSeenLegacy(d, "en"),
          ja: loadSeenLegacy(d, "ja"),
          ch: loadSeenLegacy(d, "ch"),
        };
        knownInit = loadIdSetLegacy(KNOWN_KEY);
        favInit = loadIdSetLegacy(FAV_KEY);
      }
      /* drop favorites / 알아요 whose card no longer exists */
      Object.keys(favInit).forEach((id) => { if (!byId[id]) delete favInit[id]; });
      Object.keys(knownInit).forEach((id) => { if (!byId[id]) delete knownInit[id]; });

      let favOnlyInit = !!(snap && snap.favOnly);
      let decksStateInit = {
        en: restoreDeck(d, seenInit, knownInit, favInit, "en",
          snap && snap.decks && snap.decks.en, favOnlyInit),
        ja: restoreDeck(d, seenInit, knownInit, favInit, "ja",
          snap && snap.decks && snap.decks.ja, favOnlyInit),
        ch: restoreDeck(d, seenInit, knownInit, favInit, "ch",
          snap && snap.decks && snap.decks.ch, favOnlyInit),
      };
      if (favOnlyInit && !decksStateInit.en.savedOrder &&
          !decksStateInit.ja.savedOrder && !decksStateInit.ch.savedOrder) {
        favOnlyInit = false;
      }

      /* language + card priority: deep link, then ?lang=, then the
         restored session, then the legacy saved language */
      let langInit = lang;
      const target = deepLinkTarget();
      let targetMissed = false;
      if (target && target.num >= 1 && target.num <= d[target.lang].length) {
        langInit = target.lang;
        if (favOnlyInit && !favInit[d[langInit][target.num - 1].id]) {
          decksStateInit = exitFavOnlyDecks(decksStateInit);
          favOnlyInit = false;
        }
        const st = decksStateInit[langInit];
        const targetPos = st.order.indexOf(target.num - 1);
        if (targetPos >= 0) {
          decksStateInit = {
            ...decksStateInit,
            [langInit]: { ...st, pos: targetPos },
          };
        }
      } else {
        if (target) targetMissed = true;
        const q = urlLang();
        if (q) langInit = q;
        else if (snap && LANGS.includes(snap.lang)) langInit = snap.lang;
        if (favOnlyInit && !d[langInit].some((c) => favInit[c.id])) {
          decksStateInit = exitFavOnlyDecks(decksStateInit);
          favOnlyInit = false;
        }
      }

      setDecks(d);
      setCardById(byId);
      setSeen(seenInit);
      setKnowns(knownInit);
      setFavs(favInit);
      setSettings(settingsInit);
      setFavOnly(favOnlyInit);
      setDeckState(decksStateInit);
      setLangState(langInit);
      setStatus("ready");
      setRenderKey((k) => k + 1);
      if (targetMissed) {
        setTimeout(() => showToast("링크의 카드를 찾을 수 없어요."), 50);
      }
    } catch {
      setStatus("error");
    }
    // lang is only the pre-restore fallback
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  /* ---------- body / settings side effects ---------- */
  useEffect(() => {
    document.body.setAttribute("data-lang", lang);
  }, [lang]);
  useEffect(() => {
    document.body.classList.toggle("loading", !ready);
  }, [ready]);
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
    storageSet(THEME_KEY, settings.theme);
  }, [settings.theme]);
  useEffect(() => {
    document.documentElement.setAttribute("data-font-size", settings.fontSize);
    storageSet(FONT_SIZE_KEY, settings.fontSize);
  }, [settings.fontSize]);
  useEffect(() => {
    storageSet(SPEED_KEY, String(settings.speed));
    applySpeed(audioRef.current, settings.speed);
  }, [settings.speed]);
  useEffect(() => {
    storageSet(FLIP_SOUND_KEY, settings.flipSoundOn ? "on" : "off");
  }, [settings.flipSoundOn]);

  /* ---------- persist snapshot (IndexedDB + localStorage mirror) ---------- */
  useEffect(() => {
    if (!ready) return;
    const deckSnap = (l) => {
      const st = deckState[l];
      return {
        order: st.order.slice(),
        pos: st.pos,
        savedOrder: st.savedOrder ? st.savedOrder.slice() : null,
        card: st.order[st.pos] != null ? st.order[st.pos] : null,
      };
    };
    const snap = {
      version: 1,
      savedAt: Date.now(),
      lastVisitAt: sessionStartedAtRef.current,
      lang,
      favOnly,
      decks: { en: deckSnap("en"), ja: deckSnap("ja"), ch: deckSnap("ch") },
      seen: {
        en: Object.keys(seen.en).map(Number),
        ja: Object.keys(seen.ja).map(Number),
        ch: Object.keys(seen.ch).map(Number),
      },
      known: Object.keys(knowns),
      favorites: Object.keys(favs),
      settings: {
        speed: settings.speed,
        theme: settings.theme,
        fontSize: settings.fontSize,
        flipSoundOn: settings.flipSoundOn,
      },
    };
    snapshotRef.current = snap;
    persistSnapshot(snap);
  }, [ready, lang, favOnly, deckState, seen, knowns, favs, settings]);

  useEffect(() => {
    const persistNow = () => {
      if (snapshotRef.current) {
        persistSnapshotNow({
          ...snapshotRef.current, savedAt: Date.now(),
        });
      }
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") persistNow();
    };
    window.addEventListener("pagehide", persistNow);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", persistNow);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  /* ---------- playback ---------- */
  const stopPlayback = useCallback(() => {
    playTokenRef.current++;
    setPlayingKey(null);
    if (audioRef.current) audioRef.current.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const setFlippedWithSound = useCallback((f) => {
    if (f !== flippedRef.current) playPageFlip(f, settings.flipSoundOn);
    setFlipped(f);
  }, [settings.flipSoundOn]);

  /* card shown: mark seen, reset face silently, stop audio,
     preload current/next, sync deep-link URL */
  useEffect(() => {
    if (!ready || curIdx == null) return;
    setFlipped(false);
    setCopiedKind(null);
    stopPlayback();
    if (!seen[lang][curIdx]) {
      setSeen((prev) => ({ ...prev, [lang]: { ...prev[lang], [curIdx]: true } }));
    }
    const order = deckState[lang].order;
    const pos = deckState[lang].pos;
    [pos, (pos + 1) % order.length].forEach((p) => {
      cacheAudio(audioPath(decks, lang, order[p], "main"));
      cacheAudio(audioPath(decks, lang, order[p], "ex"));
    });
    syncCardUrl(lang, curIdx);
    // seen/deckState intentionally read at renderKey time
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderKey, ready]);

  const showCards = useCallback(() => {
    setPanel("cards");
    window.scrollTo(0, 0);
    setRenderKey((k) => k + 1);
  }, []);

  const navigate = useCallback((delta) => {
    setDeckState((prev) => {
      const st = prev[lang];
      const total = st.order.length;
      return {
        ...prev,
        [lang]: { ...st, pos: (st.pos + delta + total) % total },
      };
    });
    setRenderKey((k) => k + 1);
  }, [lang]);

  const jumpToCard = useCallback((l, idx) => {
    /* a non-favorite target leaves 즐겨찾기만 보기 */
    const leaveFavOnly = favOnly && !isFav(l, idx);
    if (leaveFavOnly) setFavOnly(false);
    setDeckState((prev) => {
      const next = leaveFavOnly ? exitFavOnlyDecks(prev) : prev;
      const st = next[l];
      return { ...next, [l]: { ...st, pos: st.order.indexOf(idx) } };
    });
    if (l !== lang) {
      setLangState(l);
      storageSet(LANG_KEY, l);
    }
    showCards();
  }, [favOnly, isFav, lang, showCards]);

  const setLang = useCallback((next) => {
    stopPlayback();
    setLangState(next);
    storageSet(LANG_KEY, next);
    if (favOnly && ready) {
      if (favCounts[next]) {
        setDeckState((prev) => ({
          ...prev,
          [next]: enterFavOnlyDeck(decks, favs, next, prev[next]),
        }));
      } else {
        setDeckState((prev) => exitFavOnlyDecks(prev));
        setFavOnly(false);
        showToast("이 언어에는 즐겨찾기가 없어 전체 카드를 보여줘요.");
      }
    }
    showCards();
  }, [favOnly, ready, favCounts, decks, favs, showCards, showToast, stopPlayback]);

  /* ---------- favorites / known ---------- */
  const toggleFavOnly = useCallback(() => {
    if (favOnly) {
      setDeckState((prev) => exitFavOnlyDecks(prev));
      setFavOnly(false);
      showCards();
      return;
    }
    if (!favCounts[lang]) {
      showToast("아직 즐겨찾기한 카드가 없어요. 카드 오른쪽 아래 하트를 눌러 보세요.");
      return;
    }
    setDeckState((prev) => ({
      ...prev,
      [lang]: enterFavOnlyDeck(decks, favs, lang, prev[lang]),
    }));
    setFavOnly(true);
    showCards();
  }, [favOnly, favCounts, lang, decks, favs, showCards, showToast]);

  const toggleFavorite = useCallback(() => {
    if (!ready || !curCard) return;
    const wasFav = !!favs[curCard.id];
    const nextFavs = { ...favs };
    if (wasFav) delete nextFavs[curCard.id];
    else nextFavs[curCard.id] = true;
    setFavs(nextFavs);
    storageSet(FAV_KEY, JSON.stringify(Object.keys(nextFavs)));
    if (!wasFav) {
      setPopFav(true);
      setTimeout(() => setPopFav(false), 420);
    }
    if (favOnly && wasFav) {
      const st = deckState[lang];
      const remaining = st.order.filter((i) => nextFavs[decks[lang][i].id]);
      if (remaining.length) {
        setDeckState((prev) => ({
          ...prev,
          [lang]: {
            ...prev[lang], order: remaining,
            pos: Math.min(prev[lang].pos, remaining.length - 1),
          },
        }));
        setRenderKey((k) => k + 1);
        showToast("즐겨찾기에서 뺐어요.");
      } else {
        setDeckState((prev) => exitFavOnlyDecks(prev));
        setFavOnly(false);
        setRenderKey((k) => k + 1);
        showToast("즐겨찾기가 비어 전체 카드를 보여줘요.");
      }
    }
  }, [ready, curCard, favs, favOnly, deckState, lang, decks, showToast]);

  const toggleKnown = useCallback(() => {
    if (!ready || !curCard) return;
    const wasKnown = !!knowns[curCard.id];
    const nextKnowns = { ...knowns };
    if (wasKnown) delete nextKnowns[curCard.id];
    else nextKnowns[curCard.id] = true;
    setKnowns(nextKnowns);
    storageSet(KNOWN_KEY, JSON.stringify(Object.keys(nextKnowns)));
    if (!wasKnown) {
      if (!seen[lang][curIdx]) {
        setSeen((prev) => ({ ...prev, [lang]: { ...prev[lang], [curIdx]: true } }));
      }
      setPopKnown(true);
      setTimeout(() => setPopKnown(false), 420);
    }
  }, [ready, curCard, knowns, seen, lang, curIdx]);

  /* ---------- copy ---------- */
  const exampleCopyText = useCallback(() => {
    if (lang === "ja") return curCard.ex.jp;
    if (lang === "ch") return curCard.ex.zh;
    return curCard.x
      .replace(/\s*\([^)]*[가-힣][^)]*\)\s*$/, "")
      .replace(/[“”"]/g, "").trim();
  }, [lang, curCard]);

  const copySentence = useCallback((text, label, kind) => {
    copyText(text, (ok) => {
      if (ok) {
        setCopiedKind(kind);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedKind(null), 1400);
        showToast(label + "을 복사했어요.");
      } else {
        showToast("복사하지 못했어요. 다시 눌러 주세요.");
      }
    });
  }, [showToast]);

  const copyCardLink = useCallback(() => {
    if (!ready || curIdx == null) return;
    /* Full URL, not just the query (2026-12-26 Joshua) */
    const url = new URL(window.location.href);
    url.searchParams.set("lang", lang);
    url.searchParams.set("card", String(curIdx + 1));
    copyText(url.toString(), (ok) => {
      showToast(ok
        ? "카드 링크를 복사했어요."
        : "복사하지 못했어요. 다시 눌러 주세요.");
    });
  }, [ready, curIdx, lang, showToast]);

  /* 공유하기 (2026-12-26 Joshua): native share sheet when available
     (KakaoTalk etc.), otherwise copy the full deep link + toast. */
  const shareApp = useCallback(async () => {
    if (!ready || curIdx == null) return;
    const url = new URL(window.location.href);
    url.searchParams.set("lang", lang);
    url.searchParams.set("card", String(curIdx + 1));
    const shareData = {
      title: "Daily Expressions · 영어 · 日本語 · 中文 학습 카드",
      text: "영어 · 日本語 · 中文 학습 카드, 듣고 따라 말해요",
      url: url.toString(),
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return; /* user cancelled */
        /* fall through to copy fallback */
      }
    }
    copyText(shareData.text + "\n" + shareData.url, (ok) => {
      showToast(ok
        ? "공유 링크를 복사했어요. 붙여넣어 보내 주세요."
        : "복사하지 못했어요. 다시 눌러 주세요.");
    });
  }, [ready, curIdx, lang, showToast]);

  /* ---------- listen ---------- */
  const scrollExampleToTop = useCallback(() => {
    const back = backRef.current;
    const sec = exampleRef.current;
    if (!back || !sec) return;
    const gap = 18;
    let top = 0;
    let el = sec;
    while (el && el !== back) { top += el.offsetTop; el = el.offsetParent; }
    if (el !== back) {
      top = back.scrollTop +
        (sec.getBoundingClientRect().top - back.getBoundingClientRect().top);
    }
    top = Math.max(0, top - gap);
    const maxTop = back.scrollHeight - back.clientHeight;
    if (top > maxTop) {
      let spacer = back.querySelector("#exampleScrollSpacer");
      if (!spacer) {
        spacer = document.createElement("div");
        spacer.id = "exampleScrollSpacer";
        spacer.setAttribute("aria-hidden", "true");
        spacer.style.flex = "0 0 auto";
        back.appendChild(spacer);
      }
      spacer.style.height =
        ((parseFloat(spacer.style.height) || 0) + (top - maxTop) + 24) + "px";
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    back.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
  }, []);

  const playCardAudio = useCallback((kind) => {
    if (!ready || !curCard) return;
    const key = lang + ":" + curIdx + ":" + kind;
    if (playingKeyRef.current === key) { stopPlayback(); return; }
    stopPlayback();
    /* show the text being read: example on the back, main on front */
    const wasFlipped = flippedRef.current;
    setFlippedWithSound(kind === "ex");
    if (kind === "ex") {
      const reduceMotion =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (wasFlipped || reduceMotion) {
        scrollExampleToTop();
      } else {
        setTimeout(() => {
          if (flippedRef.current && playingKeyRef.current === key) {
            scrollExampleToTop();
          }
        }, 260);
      }
    }
    const token = ++playTokenRef.current;
    setPlayingKey(key);

    let fallbackText;
    if (kind === "main") {
      let t = cardMain(lang, curCard);
      if (lang === "en") {
        t = t.replace(/\b86\b/g, "eighty-six").replace(/ \/ /g, ". ");
      } else {
        t = t.replace(/（[^）]*）/g, "");
      }
      fallbackText = t;
    } else if (lang === "ja") fallbackText = curCard.ex.jp;
    else if (lang === "ch") fallbackText = curCard.ex.zh;
    else {
      fallbackText = curCard.x
        .replace(/\s*\([^)]*[가-힣][^)]*\)\s*$/, "").replace(/[“”"]/g, "");
    }
    const speak = () => {
      if (token !== playTokenRef.current) return;
      speakFallback(fallbackText, lang, kind, settings.speed, () => {
        if (token === playTokenRef.current) setPlayingKey(null);
      });
    };

    cacheAudio(audioPath(decks, lang, curIdx, kind)).then((url) => {
      if (token !== playTokenRef.current) return;
      const a = audioRef.current;
      if (!a) { speak(); return; }
      a.onended = () => {
        if (token === playTokenRef.current) setPlayingKey(null);
      };
      a.onerror = () => {
        if (token === playTokenRef.current) speak();
      };
      a.src = url;
      applySpeed(a, settings.speed);
      const pr = a.play();
      if (pr && pr.catch) pr.catch(speak);
    });
  }, [ready, curCard, lang, curIdx, decks, settings.speed,
      stopPlayback, setFlippedWithSound, scrollExampleToTop]);

  /* ---------- menu actions ---------- */
  const disarmReset = useCallback(() => {
    setResetArmed(false);
    setKnownResetArmed(false);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
  }, []);

  const onMenuOpen = useCallback((open) => {
    setMenuOpen(open);
    if (!open) disarmReset();
  }, [disarmReset]);

  const resetSeen = useCallback(() => {
    if (!resetArmed) {
      setResetArmed(true);
      resetTimerRef.current = setTimeout(disarmReset, 4000);
      return;
    }
    const nextSeen = { ...seen, [lang]: {} };
    setSeen(nextSeen);
    storageRemove(SEEN_KEYS[lang]);
    const fullOrder = priorityOrder(decks, nextSeen, knowns, lang);
    setDeckState((prev) => ({
      ...prev,
      [lang]: favOnly
        ? { order: fullOrder.filter((i) => favs[decks[lang][i].id]),
            pos: 0, savedOrder: fullOrder }
        : { order: fullOrder, pos: 0, savedOrder: null },
    }));
    setMenuOpen(false);
    disarmReset();
    showCards();
  }, [resetArmed, seen, lang, decks, knowns, favOnly, favs, disarmReset, showCards]);

  const resetKnown = useCallback(() => {
    if (!knownCounts[lang]) {
      showToast("이 언어에는 알아요 표시가 아직 없어요.");
      return;
    }
    if (!knownResetArmed) {
      setKnownResetArmed(true);
      resetTimerRef.current = setTimeout(disarmReset, 4000);
      return;
    }
    const nextKnowns = { ...knowns };
    decks[lang].forEach((c) => { delete nextKnowns[c.id]; });
    setKnowns(nextKnowns);
    storageSet(KNOWN_KEY, JSON.stringify(Object.keys(nextKnowns)));
    setMenuOpen(false);
    disarmReset();
    showCards();
    showToast("알아요 표시를 초기화했어요.");
  }, [knownCounts, lang, knownResetArmed, knowns, decks, disarmReset, showCards, showToast]);

  const openInstall = useCallback(() => {
    let standalone = false;
    try {
      standalone = window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true;
    } catch { /* ignore */ }
    if (standalone) {
      showToast("이미 홈 화면 앱으로 열려 있어요.");
      return;
    }
    setInstallOpen(true);
  }, [showToast]);

  /* ---------- global listeners: flip-audio unlock, keyboard,
     double-tap zoom guard ---------- */
  useEffect(() => {
    const unlock = () => unlockFlipAudio();
    document.addEventListener("pointerdown", unlock, { passive: true });
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    const onKey = (ev) => {
      if (!ready || panel !== "cards") return;
      if (installOpen) return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (ev.key === "ArrowRight") { ev.preventDefault(); navigate(1); }
      else if (ev.key === "ArrowLeft") { ev.preventDefault(); navigate(-1); }
      else if ((ev.key === " " || ev.key === "Enter") &&
               !/BUTTON|INPUT|TEXTAREA/.test(tag || "")) {
        ev.preventDefault();
        setFlippedWithSound(!flippedRef.current);
      } else if ((ev.key === "f" || ev.key === "F") &&
                 !/INPUT|TEXTAREA/.test(tag || "")) {
        toggleFavorite();
      } else if ((ev.key === "k" || ev.key === "K") &&
                 !/INPUT|TEXTAREA/.test(tag || "")) {
        toggleKnown();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [ready, panel, installOpen, navigate, setFlippedWithSound,
      toggleFavorite, toggleKnown]);

  useEffect(() => {
    /* iOS Safari double-tap zoom fallback: stop the zoom on a fast
       second tap near the first, re-dispatch its click so flips and
       button taps keep working. Swipes/scrolls/pinch/inputs untouched. */
    let lastTap = null;
    let touchStart = null;
    let multiTouch = false;
    const onTouchStart = (ev) => {
      if (ev.touches.length > 1) { multiTouch = true; touchStart = null; return; }
      const t = ev.changedTouches[0];
      touchStart = { t: Date.now(), x: t.clientX, y: t.clientY };
    };
    const onTouchCancel = (ev) => {
      touchStart = null;
      if (ev.touches.length === 0) multiTouch = false;
    };
    const onTouchEnd = (ev) => {
      if (multiTouch) {
        if (ev.touches.length === 0) multiTouch = false;
        lastTap = null; touchStart = null;
        return;
      }
      if (ev.touches.length > 0 || ev.changedTouches.length !== 1) return;
      const touch = ev.changedTouches[0];
      const now = Date.now();
      const start = touchStart;
      touchStart = null;
      const isTap = !start ||
        (now - start.t < 500 &&
         Math.abs(touch.clientX - start.x) < 12 &&
         Math.abs(touch.clientY - start.y) < 12);
      if (!isTap) { lastTap = null; return; }
      const target = touch.target;
      const inField = !!(target && target.closest &&
        target.closest("input,textarea,select,[contenteditable]"));
      const prev = lastTap;
      lastTap = { t: now, x: touch.clientX, y: touch.clientY };
      if (inField || !prev) return;
      if (now - prev.t > 350) return;
      if (Math.abs(touch.clientX - prev.x) > 48 ||
          Math.abs(touch.clientY - prev.y) > 48) return;
      ev.preventDefault();
      if (target && target.dispatchEvent) {
        target.dispatchEvent(new MouseEvent("click", {
          bubbles: true, cancelable: true, view: window,
          clientX: touch.clientX, clientY: touch.clientY,
        }));
      }
    };
    const onDblClick = (ev) => ev.preventDefault();
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchcancel", onTouchCancel, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: false });
    document.addEventListener("dblclick", onDblClick);
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchcancel", onTouchCancel);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("dblclick", onDblClick);
    };
  }, []);

  const menuStats = ready
    ? "English 알아요 " + knownCounts.en + " / " + counts.en +
      " · 본 카드 " + seenCounts.en + "장\n" +
      "日本語 알아요 " + knownCounts.ja + " / " + counts.ja +
      " · 본 카드 " + seenCounts.ja + "장\n" +
      "中文 알아요 " + knownCounts.ch + " / " + counts.ch +
      " · 본 카드 " + seenCounts.ch + "장\n" +
      "즐겨찾기 English " + favCounts.en + "장 · 日本語 " + favCounts.ja +
      "장 · 中文 " + favCounts.ch +
      "장 — 모르는 카드부터, 알아요 카드는 뒤쪽에서 만나요."
    : "";

  const playingKind = playingKey
    ? playingKey.split(":")[2] : null;

  return (
    <>
      <div className="wrap">
        <TopBar
          lang={lang}
          counts={counts}
          onLang={setLang}
          onSearch={() => { stopPlayback(); setPanel("search"); window.scrollTo(0, 0); }}
          menuOpen={menuOpen}
          onMenuOpen={onMenuOpen}
          favOnly={favOnly}
          favCount={favCounts[lang]}
          onToggleFavOnly={toggleFavOnly}
          onQuiz={() => {
            stopPlayback();
            setQuizKey((k) => k + 1);
            setPanel("quiz");
            window.scrollTo(0, 0);
          }}
          onList={() => { stopPlayback(); setPanel("list"); window.scrollTo(0, 0); }}
          onShuffle={() => {
            /* Group shuffle: shuffle inside G1 unseen / G2 seen /
               G3 알아요, then expose G1+G2+G3. Saved to IndexedDB
               with the rest of the deck state, per language. */
            const shuffled = groupShuffleOrder(
              { code: lang, cards: decks[lang] },
              { seen: seen[lang], known: knowns });
            setDeckState((prev) => {
              const st = prev[lang];
              if (st.savedOrder) {
                /* favorites-only view: keep the filtered view in
                   group-shuffle order, full order as savedOrder */
                const order = shuffled.filter((i) => favs[decks[lang][i].id]);
                return { ...prev, [lang]: {
                  order: order.length ? order : shuffled,
                  pos: 0,
                  savedOrder: order.length ? shuffled : null,
                } };
              }
              return { ...prev, [lang]: {
                ...st, order: shuffled, pos: 0, savedOrder: null,
              } };
            });
            showCards();
            showToast("Shuffle 완료 · 카드 순서를 섞었어요");
          }}
          flipSoundOn={settings.flipSoundOn}
          onToggleSound={() => {
            const next = !settings.flipSoundOn;
            setSettings((s) => ({ ...s, flipSoundOn: next }));
            if (next) playPageFlip(true, true);
          }}
          onShare={shareApp}
          onCopyLink={copyCardLink}
          onInstall={openInstall}
          fontSize={settings.fontSize}
          onFontSize={(v) => setSettings((s) => ({ ...s, fontSize: v }))}
          theme={settings.theme}
          onTheme={(v) => setSettings((s) => ({ ...s, theme: v }))}
          resetArmed={resetArmed}
          onResetSeen={resetSeen}
          knownResetArmed={knownResetArmed}
          knownCount={knownCounts[lang]}
          onResetKnown={resetKnown}
          menuStats={menuStats}
        />

        {status !== "ready" && (
          <div className="data-status" role="status">
            <span>
              {status === "error"
                ? "카드 데이터(daily-expressions.json)를 불러오지 못했어요. 연결을 확인해 주세요."
                : "카드 데이터를 불러오는 중…"}
            </span>
            {status === "error" && (
              <button type="button" className="retry" onClick={load}>다시 시도</button>
            )}
          </div>
        )}

        {ready && curCard && (
          <>
            <section id="panelCards" className={"panel" + (panel === "cards" ? " active" : "")}>
              <Tracker seenN={seenCounts[lang]} knownN={knownCounts[lang]}
                total={counts[lang]} />
              <FlashCard
                key={renderKey}
                lang={lang}
                card={curCard}
                idx={curIdx}
                favOnly={favOnly}
                flipped={flipped}
                onFlip={() => setFlippedWithSound(!flippedRef.current)}
                onNavigate={navigate}
                isFav={isFav(lang, curIdx)}
                isKnown={isKnown(lang, curIdx)}
                onToggleFav={toggleFavorite}
                onToggleKnown={toggleKnown}
                popFav={popFav}
                popKnown={popKnown}
                copiedKind={copiedKind}
                onCopyMain={() => copySentence(cardMain(lang, curCard), "표현", "main")}
                onCopyEx={() => copySentence(exampleCopyText(), "예문", "ex")}
                backRef={backRef}
                exampleRef={exampleRef}
              />
              <WheelPicker card={curCard} cardById={cardById} onJump={jumpToCard} />
              <Dock
                playingKind={playingKind}
                speed={settings.speed}
                onPrev={() => navigate(-1)}
                onNext={() => navigate(1)}
                onListen={playCardAudio}
                onSpeed={(s) => setSettings((prev) => ({ ...prev, speed: s }))}
              />
            </section>

            <QuizPanel
              key={quizKey + "-" + lang}
              active={panel === "quiz"}
              lang={lang}
              decks={decks}
              seen={seen}
              isKnown={isKnown}
              onBack={showCards}
              onRestart={() => setQuizKey((k) => k + 1)}
            />
            <ListPanel
              active={panel === "list"}
              lang={lang}
              decks={decks}
              curIdx={curIdx}
              seen={seen}
              isFav={isFav}
              isKnown={isKnown}
              knownCount={knownCounts[lang]}
              seenCount={seenCounts[lang]}
              favCount={favCounts[lang]}
              onBack={showCards}
              onJump={jumpToCard}
            />
            <SearchPanel
              active={panel === "search"}
              decks={decks}
              lang={lang}
              curIdx={curIdx}
              isFav={isFav}
              isKnown={isKnown}
              favCounts={favCounts}
              onBack={showCards}
              onJump={jumpToCard}
            />
          </>
        )}
      </div>

      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
      <div className={"toast" + (toast ? " show" : "")} role="status" aria-live="polite">
        {toast}
      </div>
      <audio ref={audioRef} preload="auto"></audio>
    </>
  );
}
