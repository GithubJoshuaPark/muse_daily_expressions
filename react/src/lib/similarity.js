/* Similar expressions: TF-IDF cosine similarity + wheel picker data.
   similar[] (top 5, en+ja+ch together) is baked into
   daily-expressions.json. If any card's similar is missing or stale
   (e.g. a daily card was added before recalculation), the whole set
   is recomputed here by the same method so the wheel picker always
   reflects the current content. */
import { LANGS } from "./cards.js";
import { cardFields, normalizeForSearch, stripTags } from "./search.js";

function tokenizeCounts(text, weight, counter) {
  const norm = normalizeForSearch(stripTags(text));
  let m;
  const wordRe = /[a-z0-9]+(?:'[a-z]+)?|[가-힣]+/g;
  while ((m = wordRe.exec(norm))) {
    counter[m[0]] = (counter[m[0]] || 0) + weight;
    if (m[0].includes("'")) {
      const bare = m[0].replace(/'/g, "");
      counter[bare] = (counter[bare] || 0) + weight * 0.5;
    }
    if (m[0].includes("ou")) {
      const ou = m[0].replace(/ou/g, "o");
      counter[ou] = (counter[ou] || 0) + weight * 0.5;
    }
    if (m[0].includes("oo")) {
      const oo = m[0].replace(/oo/g, "o");
      counter[oo] = (counter[oo] || 0) + weight * 0.5;
    }
  }
  const cjkRe = /[぀-ヿ㐀-鿿々ー]+/g;
  while ((m = cjkRe.exec(norm))) {
    if (m[0].length === 1) counter[m[0]] = (counter[m[0]] || 0) + weight;
    for (let i = 0; i + 1 < m[0].length; i++) {
      const bg = m[0].slice(i, i + 2);
      counter[bg] = (counter[bg] || 0) + weight;
    }
  }
}

export function computeSimilarities(decks) {
  const all = [];
  LANGS.forEach((l) => {
    decks[l].forEach((c, idx) => all.push({ lang: l, idx, card: c }));
  });
  const counters = all.map((e) => {
    const counter = {};
    cardFields(e.lang, e.card).forEach((f) => {
      tokenizeCounts(f.text, f.weight / 2, counter);
    });
    if (e.lang === "ja" || e.lang === "ch") {
      let m;
      const re = /class='w'>([^<]+)</g;
      while ((m = re.exec(e.card.explain))) {
        const term = normalizeForSearch(m[1])
          .replace(/[^a-z0-9가-힣぀-ヿ㐀-鿿々ー']/g, "");
        if (term) counter[term] = (counter[term] || 0) + 2;
      }
    }
    return counter;
  });
  const df = {};
  counters.forEach((counter) => {
    Object.keys(counter).forEach((t) => { df[t] = (df[t] || 0) + 1; });
  });
  const n = all.length;
  const vecs = counters.map((counter) => {
    const v = {};
    Object.keys(counter).forEach((t) => {
      const idf = Math.log((n + 1) / (df[t] + 1)) + 1;
      v[t] = (1 + Math.log(counter[t])) * idf;
    });
    return v;
  });
  const norms = vecs.map((v) => {
    let sum = 0;
    Object.keys(v).forEach((t) => { sum += v[t] * v[t]; });
    return Math.sqrt(sum);
  });
  all.forEach((e, i) => {
    const scored = [];
    all.forEach((o, j) => {
      if (i === j) return;
      let a = vecs[i], b = vecs[j], dot = 0;
      if (Object.keys(a).length > Object.keys(b).length) { a = vecs[j]; b = vecs[i]; }
      Object.keys(a).forEach((t) => { if (b[t]) dot += a[t] * b[t]; });
      const score = norms[i] && norms[j] ? dot / (norms[i] * norms[j]) : 0;
      scored.push({ score, j });
    });
    scored.sort((x, y) => y.score - x.score || x.j - y.j);
    e.card.similar = scored.slice(0, 5).map((x) => {
      const o = all[x.j];
      return {
        id: o.card.id, lang: o.lang, index: o.idx,
        score: Math.round(x.score * 10000) / 10000,
        percent: Math.round(x.score * 100),
      };
    });
  });
}

export function ensureSimilarities(decks, cardById) {
  const total = LANGS.reduce((s, l) => s + decks[l].length, 0);
  const want = Math.min(5, total - 1);
  let ok = true;
  LANGS.forEach((l) => {
    decks[l].forEach((c) => {
      if (!Array.isArray(c.similar) || c.similar.length !== want) { ok = false; return; }
      c.similar.forEach((s) => {
        if (!s || !cardById[s.id] || s.id === c.id ||
            typeof s.score !== "number") ok = false;
      });
    });
  });
  if (!ok) computeSimilarities(decks);
}
