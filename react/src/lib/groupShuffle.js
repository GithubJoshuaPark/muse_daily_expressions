/* Group shuffle (2026-12-26 Joshua): language-independent module.
   A language pack is just { code, cards }; pass any pack plus its
   seen/known state and this works unchanged when a new language
   is added — no per-language code here.

   Step 01 — classify into three groups and shuffle each group:
     G1 unseen            (not seen yet)
     G2 seen, not known   (seen but not 암송/알아요)
     G3 known             (알아요)
   Step 02 — concatenate G1 + G2 + G3 as the exposure order.
   Within a group: Fisher-Yates. Group order always G1→G2→G3. */

export function fisherYates(list, rng = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* pack: { code, cards } — cards need only an `id`.
   state: { seen: {index: true} | Set, known: {id: true} | Set } */
export function classifyGroups(pack, state) {
  const seen = state.seen || {};
  const known = state.known || {};
  const isSeen = seen instanceof Set
    ? (i) => seen.has(i) : (i) => !!seen[i];
  const isKnown = known instanceof Set
    ? (id) => known.has(id) : (id) => !!known[id];
  const g1 = [], g2 = [], g3 = [];
  pack.cards.forEach((card, i) => {
    if (isKnown(card.id)) g3.push(i);
    else if (isSeen(i)) g2.push(i);
    else g1.push(i);
  });
  return { g1, g2, g3 };
}

/* Deterministic group order without shuffling (seen-priority). */
export function groupOrder(pack, state) {
  const { g1, g2, g3 } = classifyGroups(pack, state);
  return g1.concat(g2, g3);
}

/* Step 01 + Step 02: shuffle inside each group, then G1+G2+G3. */
export function groupShuffleOrder(pack, state, rng = Math.random) {
  const { g1, g2, g3 } = classifyGroups(pack, state);
  return fisherYates(g1, rng)
    .concat(fisherYates(g2, rng), fisherYates(g3, rng));
}
