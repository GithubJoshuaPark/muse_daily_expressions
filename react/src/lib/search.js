/* Search (조회): tokenized index over every card.
   Preprocessing: each card's tokens field in daily-expressions.json
   holds its baked tokens; this module unions them with tokens
   generated here by the same rules, so a newly added daily card is
   searchable even before its tokens are baked. Fields indexed:
   expression/sentence, example, explanation, Korean meaning and
   romaji/pinyin, all languages. Results are scored (exact token >
   prefix > substring, weighted by field). */
import { LANGS } from "./cards.js";

export function stripTags(s) {
  return String(s || "").replace(/<[^>]*>/g, " ");
}

export function normalizeForSearch(s) {
  /* lowercase + strip Latin diacritics (ō→o); NFC recomposes Hangul/kana */
  return String(s || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").normalize("NFC");
}

export function tokenizeText(text) {
  const norm = normalizeForSearch(stripTags(text));
  const set = new Set();
  const add = (t) => { if (t) set.add(t); };
  let m;
  const wordRe = /[a-z0-9]+(?:'[a-z]+)?|[가-힣]+/g;
  while ((m = wordRe.exec(norm))) {
    add(m[0]);
    if (m[0].includes("'")) add(m[0].replace(/'/g, ""));
    if (m[0].includes("ou")) add(m[0].replace(/ou/g, "o"));
    if (m[0].includes("oo")) add(m[0].replace(/oo/g, "o"));
  }
  const cjkRe = /[぀-ヿ㐀-鿿々ー]+/g;
  while ((m = cjkRe.exec(norm))) {
    if (m[0].length === 1) add(m[0]);
    for (let i = 0; i + 1 < m[0].length; i++) add(m[0].slice(i, i + 2));
  }
  return [...set];
}

export function cardFields(l, c) {
  if (l === "en") return [
    { label: "표현", text: c.e, weight: 6 },
    { label: "뜻", text: c.m, weight: 4 },
    { label: "한글 뜻", text: c.k, weight: 4 },
    { label: "예문", text: c.x, weight: 3 },
    { label: "설명", text: c.w, weight: 2 },
    { label: "문법", text: c.grammar || "", weight: 2 },
  ];
  if (l === "ja") return [
    { label: "문장", text: c.jp, weight: 6 },
    { label: "뜻", text: c.meaning, weight: 4 },
    { label: "로마자", text: c.romaji, weight: 3 },
    { label: "예문", text: c.ex.jp, weight: 3 },
    { label: "설명", text: stripTags(c.explain), weight: 2 },
    { label: "예문 로마자", text: c.ex.romaji, weight: 2 },
    { label: "예문 뜻", text: c.ex.ko, weight: 2 },
    { label: "문법", text: c.grammar || "", weight: 2 },
    { label: "한자", text: c.kanji || "", weight: 2 },
  ];
  return [
    { label: "문장", text: c.zh, weight: 6 },
    { label: "뜻", text: c.meaning, weight: 4 },
    { label: "병음", text: c.pinyin, weight: 3 },
    { label: "예문", text: c.ex.zh, weight: 3 },
    { label: "설명", text: stripTags(c.explain), weight: 2 },
    { label: "예문 병음", text: c.ex.pinyin, weight: 2 },
    { label: "예문 뜻", text: c.ex.ko, weight: 2 },
    { label: "문법", text: c.grammar || "", weight: 2 },
    { label: "한자", text: c.kanji || "", weight: 2 },
  ];
}

export function buildSearchIndex(decks) {
  const index = [];
  LANGS.forEach((l) => {
    decks[l].forEach((c, idx) => {
      const tokenSet = new Set();
      const fields = cardFields(l, c).map((f) => {
        const tokens = tokenizeText(f.text);
        tokens.forEach((t) => tokenSet.add(t));
        return { ...f, norm: normalizeForSearch(f.text), tokens };
      });
      /* baked preprocessing result (card.tokens in the JSON file) */
      const baked = typeof c.tokens === "string" ? c.tokens
        : Array.isArray(c.tokens) ? c.tokens.join(" ") : "";
      baked.split(/\s+/).forEach((t) => { if (t) tokenSet.add(t); });
      /* key vocabulary highlighted in Japanese/Chinese explanations */
      if (l === "ja" || l === "ch") {
        let m;
        const re = /class='w'>([^<]+)</g;
        while ((m = re.exec(c.explain))) {
          const term = normalizeForSearch(m[1])
            .replace(/[^a-z0-9가-힣぀-ヿ㐀-鿿々ー']/g, "");
          if (term) tokenSet.add(term);
        }
      }
      index.push({ lang: l, idx, card: c, fields, tokenSet });
    });
  });
  return index;
}

export function queryTokens(q) {
  const norm = normalizeForSearch(q).trim();
  if (!norm) return [];
  const out = [];
  const seenTok = new Set();
  norm.split(/\s+/).forEach((part) => {
    const seqs = part.match(/[a-z0-9]+(?:'[a-z]+)?|[가-힣]+|[぀-ヿ㐀-鿿々ー]+/g) || [];
    seqs.forEach((s) => {
      if (!seenTok.has(s)) { seenTok.add(s); out.push(s); }
    });
  });
  return out;
}

export function qtVariants(qt) {
  const v = [qt];
  if (qt.includes("ou")) v.push(qt.replace(/ou/g, "o"));
  if (qt.includes("oo")) v.push(qt.replace(/oo/g, "o"));
  return v;
}

export function scoreEntry(entry, qts) {
  let total = 0;
  for (const qt of qts) {
    const variants = qtVariants(qt);
    let best = 0;
    entry.fields.forEach((f) => {
      let s = 0;
      variants.forEach((v) => {
        let vs = 0;
        if (f.tokens.includes(v)) vs = 3;
        else if (f.tokens.some((t) => t.startsWith(v))) vs = 2.2;
        else if (f.tokens.some((t) => t.includes(v))) vs = 1.6;
        else if (f.norm.includes(v)) vs = 1.2;
        if (vs > s) s = vs;
      });
      s *= f.weight;
      if (s > best) best = s;
    });
    if (!best && variants.some((v) => entry.tokenSet.has(v))) best = 2;
    if (!best) return null; /* every query token must match */
    total += best;
  }
  if (qts.length > 1) {
    const phrase = qts.join(" ");
    entry.fields.forEach((f) => {
      if (f.norm.includes(phrase)) total += f.weight * 2;
    });
  }
  return total;
}

/* matched ranges in the original text (diacritic-aware), for <mark> */
export function highlightRanges(text, qts) {
  if (!qts.length) return [];
  let norm = "";
  const map = [];
  for (let i = 0; i < text.length; i++) {
    const n = normalizeForSearch(text[i]);
    for (let j = 0; j < n.length; j++) { norm += n[j]; map.push(i); }
  }
  const ranges = [];
  qts.forEach((qt) => {
    qtVariants(qt).forEach((v) => {
      let from = 0;
      let at;
      while ((at = norm.indexOf(v, from)) >= 0) {
        ranges.push([map[at], map[at + v.length - 1] + 1]);
        from = at + Math.max(1, v.length);
      }
    });
  });
  if (!ranges.length) return [];
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const last = merged[merged.length - 1];
    if (ranges[i][0] <= last[1]) last[1] = Math.max(last[1], ranges[i][1]);
    else merged.push(ranges[i]);
  }
  return merged;
}

export function snippetFor(entry, qts) {
  if (!qts.length) return null;
  const shown = { "표현": 1, "문장": 1, "뜻": 1, "한글 뜻": 1 };
  let best = null;
  entry.fields.forEach((f) => {
    if (shown[f.label]) return;
    const hit = qts.some((qt) =>
      qtVariants(qt).some((v) => f.norm.includes(v)));
    if (hit && (!best || f.weight > best.weight)) best = f;
  });
  if (!best) return null;
  let at = -1, len = 0;
  qts.forEach((qt) => {
    qtVariants(qt).forEach((v) => {
      const i = best.norm.indexOf(v);
      if (i >= 0 && (at < 0 || i < at)) { at = i; len = v.length; }
    });
  });
  const start = Math.max(0, at - 24);
  const end = Math.min(best.text.length, at + len + 36);
  const text = (start > 0 ? "…" : "") + best.text.slice(start, end) +
    (end < best.text.length ? "…" : "");
  return { label: best.label, text };
}
