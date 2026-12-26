import { useEffect, useMemo, useState } from "react";
import { LANG_LABEL, cardMain, cardMeaning, htmlLang, shuffle } from "../lib/cards.js";

/* Quiz: 10 questions, 4 choices, current language.
   Pool prefers unseen, then seen, then 알아요 cards.
   Direction alternates: expression→meaning, meaning→expression.
   Remount (key change in App) starts a fresh quiz. */
export default function QuizPanel({ active, lang, decks, seen, isKnown, onBack, onRestart }) {
  const cards = decks[lang];

  const pool = useMemo(() => {
    const unseen = [], seenList = [], knownList = [];
    cards.forEach((_, i) => {
      if (isKnown(lang, i)) knownList.push(i);
      else if (seen[lang][i]) seenList.push(i);
      else unseen.push(i);
    });
    return shuffle(
      shuffle(unseen).concat(shuffle(seenList), shuffle(knownList)).slice(0, 10));
    /* pool is fixed for this quiz run (remount to restart), but MUST
       be recomputed when the language changes: indices from a larger
       deck (EN 109) are out of range for JP/CH and crashed the whole
       app on language switch (2026-12-26 bug). App also remounts
       this panel per language via key. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const [q, setQ] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState(null);

  useEffect(() => { setQ(0); setScore(0); setPicked(null); }, [lang]);

  const options = useMemo(() => {
    if (q >= pool.length) return [];
    const idx = pool[q];
    if (idx == null || !cards[idx]) return [];
    const others = shuffle(cards.map((_, i) => i).filter((i) => i !== idx)).slice(0, 3);
    return shuffle([idx, ...others]).filter((i) => cards[i]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, lang, pool]);

  let body;
  if (q >= pool.length || !cards[pool[q]]) {
    const msg = score === 10 ? "완벽해요! 10문제 전부 맞혔어요."
      : score >= 8 ? "아주 잘했어요. 틀린 카드만 한 번 더 보면 돼요."
      : score >= 5 ? "좋아요. 카드를 한 바퀴 더 보고 다시 도전해 보세요."
      : "괜찮아요. 카드부터 천천히 다시 봐요.";
    body = (
      <div className="score-wrap">
        <div className="score-big">{score}<span> / {pool.length}</span></div>
        <p className="score-msg">{msg}</p>
        <button type="button" className="primary" onClick={onRestart}>퀴즈 다시 풀기</button>
        <button type="button" className="ghost" onClick={onBack}>카드로 돌아가기</button>
      </div>
    );
  } else {
    const idx = pool[q];
    const c = cards[idx];
    const mainToMeaning = q % 2 === 0;
    const detail = lang === "en"
      ? c.e + " — " + c.m + " (" + c.k + ")"
      : lang === "ja"
        ? c.jp + " (" + c.romaji + ") — " + c.meaning
        : c.zh + " (" + c.pinyin + ") — " + c.meaning;
    body = (
      <>
        <div className="q-progress">
          문제 {q + 1} / {pool.length} · 맞힌 문제 {score}
        </div>
        <div className={"q-text" + (lang !== "en" && mainToMeaning ? " jp-font" : "")}
          lang={mainToMeaning ? htmlLang(lang) : "ko"}>
          {mainToMeaning ? cardMain(lang, c) : cardMeaning(lang, c)}
        </div>
        <p className="q-sub">
          {mainToMeaning
            ? (lang === "en" ? "이 표현의 쉬운 뜻을 고르세요" : "뜻을 고르세요")
            : (lang === "en" ? "이 뜻에 맞는 표현을 고르세요"
               : lang === "ja" ? "이 뜻에 맞는 일본어 문장을 고르세요"
               : "이 뜻에 맞는 중국어 문장을 고르세요")}
        </p>
        <div className="q-options">
          {options.map((oi) => (
            <button key={oi} type="button"
              className={"opt" + (lang !== "en" && !mainToMeaning ? " jp-font" : "") +
                (picked !== null && oi === idx ? " correct" : "") +
                (picked !== null && oi === picked && oi !== idx ? " wrong" : "")}
              lang={mainToMeaning ? (lang === "en" ? "en" : "ko") : htmlLang(lang)}
              disabled={picked !== null}
              onClick={() => {
                setPicked(oi);
                if (oi === idx) setScore(score + 1);
              }}>
              {mainToMeaning ? cardMeaning(lang, cards[oi]) : cardMain(lang, cards[oi])}
            </button>
          ))}
        </div>
        <div className={"q-feedback" + (picked !== null
          ? " show " + (picked === idx ? "good" : "bad") : "")} role="status">
          {picked !== null &&
            (picked === idx ? "맞았어요! 잘했어요. " : "아쉬워요. 정답은 이거예요. ") + detail}
        </div>
        {picked !== null && (
          <button type="button" className="primary q-next"
            onClick={() => { setPicked(null); setQ(q + 1); }}>
            {q === pool.length - 1 ? "결과 보기 →" : "다음 문제 →"}
          </button>
        )}
      </>
    );
  }

  return (
    <section id="panelQuiz" className={"panel" + (active ? " active" : "")}>
      <div className="panel-head">
        <h2>{LANG_LABEL[lang]} 퀴즈</h2>
        <button type="button" className="back-btn" onClick={onBack}>카드로 돌아가기</button>
      </div>
      <div>{body}</div>
    </section>
  );
}
