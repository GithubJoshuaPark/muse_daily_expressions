import { useState } from "react";
import { HeartIcon } from "./icons.jsx";
import { LANG_LABEL, cardMain, htmlLang } from "../lib/cards.js";

export function HeartMark({ on }) {
  return (
    <span className={"li-fav" + (on ? " on" : "")}
      aria-label={on ? "즐겨찾기한 카드" : "즐겨찾기 안 한 카드"}>
      <HeartIcon />
    </span>
  );
}

export function KnownMark() {
  return (
    <span className="li-known" aria-label="알아요로 표시한 카드">✓ 알아요</span>
  );
}

/* 전체 목록 for the current language */
export default function ListPanel({
  active, lang, decks, curIdx, seen, isFav, isKnown,
  knownCount, seenCount, favCount, onBack, onJump,
}) {
  const [favOnly, setFavOnly] = useState(false);
  const cards = decks[lang];
  const indices = cards.map((_, i) => i)
    .filter((i) => !favOnly || isFav(lang, i));

  return (
    <section id="panelList" className={"panel" + (active ? " active" : "")}>
      <div className="panel-head">
        <h2>{LANG_LABEL[lang]} 전체 목록</h2>
        <button type="button" className="back-btn" onClick={onBack}>카드로 돌아가기</button>
      </div>
      <div className="list-tools">
        <div className="q-progress">
          {favOnly
            ? "즐겨찾기 " + indices.length + "장 · 알아요 " + knownCount +
              "장 · 본 카드 " + seenCount + "장 — 누르면 그 카드로 이동해요."
            : "총 " + cards.length + "장 · 알아요 " + knownCount +
              "장 · 본 카드 " + seenCount + "장 — 누르면 그 카드로 이동해요."}
        </div>
        <button type="button" className="fav-chip"
          aria-pressed={favOnly ? "true" : "false"}
          onClick={() => setFavOnly(!favOnly)}>
          <HeartIcon /><span>즐겨찾기만 · {favCount}장</span>
        </button>
      </div>
      <div className="list-body">
        {!indices.length ? (
          <div className="search-empty">
            <div>아직 즐겨찾기한 카드가 없어요. 카드 오른쪽 아래 하트를 눌러 보세요.</div>
            <button type="button" className="ghost" onClick={() => setFavOnly(false)}>
              전체 목록 보기
            </button>
          </div>
        ) : indices.map((i) => {
          const c = cards[i];
          return (
            <button key={c.id} type="button"
              className={"list-row" + (i === curIdx ? " current" : "")}
              onClick={() => onJump(lang, i)}>
              <span className="num">{i + 1}</span>
              <span className="texts">
                <div className="li-main" lang={htmlLang(lang)}>
                  {cardMain(lang, c) + (lang === "ja" && c.feedback ? "  · 피드백" : "")}
                </div>
                <div className="li-ko">{lang === "en" ? c.k : c.meaning}</div>
              </span>
              {isKnown(lang, i) ? <KnownMark /> : (
                <span className="li-seen" aria-label={seen[lang][i] ? "본 카드" : undefined}>
                  {seen[lang][i] ? "✓" : ""}
                </span>
              )}
              <HeartMark on={isFav(lang, i)} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
