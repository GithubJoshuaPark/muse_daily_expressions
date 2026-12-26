import { useEffect, useMemo, useRef, useState } from "react";
import { HeartIcon } from "./icons.jsx";
import { HeartMark, KnownMark } from "./ListPanel.jsx";
import { LANG_LABEL, cardMain, cardMeaning, htmlLang } from "../lib/cards.js";
import {
  buildSearchIndex, highlightRanges, queryTokens, scoreEntry, snippetFor,
} from "../lib/search.js";

function Highlighted({ text, qts }) {
  const ranges = highlightRanges(text, qts);
  if (!ranges.length) return <>{text}</>;
  const parts = [];
  let pos = 0;
  ranges.forEach(([start, end], i) => {
    if (start > pos) parts.push(<span key={"t" + i}>{text.slice(pos, start)}</span>);
    parts.push(<mark key={"m" + i}>{text.slice(start, end)}</mark>);
    pos = end;
  });
  if (pos < text.length) parts.push(<span key="tail">{text.slice(pos)}</span>);
  return <>{parts}</>;
}

const SCOPES = [
  ["all", "전체"], ["en", "English"], ["ja", "日本語"], ["ch", "中文"],
];

/* 단어 검색: token search across all languages (or one scope),
   partial tokens match, matched text is highlighted. */
export default function SearchPanel({
  active, decks, lang, curIdx, isFav, isKnown, favCounts, onBack, onJump,
}) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");
  const [favOnly, setFavOnly] = useState(false);
  const inputRef = useRef(null);
  const bodyRef = useRef(null);

  const searchIndex = useMemo(() => buildSearchIndex(decks), [decks]);

  useEffect(() => {
    if (active) {
      const t = setTimeout(() => inputRef.current && inputRef.current.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [active]);

  const qts = queryTokens(query);
  const pool = searchIndex.filter((e) =>
    (scope === "all" || e.lang === scope) &&
    (!favOnly || isFav(e.lang, e.idx)));

  let results;
  let note;
  if (!qts.length) {
    results = pool.map((e) => ({ entry: e, score: 0 }));
    note = favOnly
      ? "즐겨찾기 " + results.length + "장이에요. 단어를 입력하면 즐겨찾기 안에서 찾아요."
      : "단어 일부만 입력해도 찾아요. 아래는 전체 목록 " + results.length + "장이에요.";
  } else {
    results = [];
    pool.forEach((e) => {
      const s = scoreEntry(e, qts);
      if (s !== null) results.push({ entry: e, score: s });
    });
    results.sort((a, b) =>
      b.score - a.score ||
      (a.entry.lang < b.entry.lang ? -1 : a.entry.lang > b.entry.lang ? 1 : 0) ||
      a.entry.idx - b.entry.idx);
    note = "“" + query.trim() + "” 검색 결과 " + results.length +
      "장 · 토큰 " + qts.join(" · ") + (favOnly ? " · 즐겨찾기 안에서" : "");
  }

  const scopeFavCount = scope === "all"
    ? favCounts.en + favCounts.ja + favCounts.ch : favCounts[scope];

  const onKeyDown = (ev) => {
    if (ev.key === "Enter") {
      const first = bodyRef.current &&
        bodyRef.current.querySelector(".search-row");
      if (first && qts.length) first.click();
    } else if (ev.key === "Escape") {
      setQuery("");
    }
  };

  return (
    <section id="panelSearch" className={"panel" + (active ? " active" : "")}>
      <div className="panel-head">
        <h2>단어 검색</h2>
        <button type="button" className="back-btn" onClick={onBack}>카드로 돌아가기</button>
      </div>
      <div className="search-box">
        <input id="searchInput" ref={inputRef} type="text" inputMode="search" autoComplete="off"
          autoCapitalize="none" spellCheck="false" enterKeyHint="search"
          placeholder="영어 · 日本語 · 中文 · 한글 · 병음" aria-label="검색어"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
          onKeyDown={onKeyDown} />
        {!!query && (
          <button type="button" className="search-clear" aria-label="검색어 지우기"
            onClick={() => { setQuery(""); inputRef.current.focus(); }}>×</button>
        )}
      </div>
      <div className="scope-row">
        <div className="speed-toggle scope-toggle" role="group" aria-label="검색 범위">
          {SCOPES.map(([value, label]) => (
            <button key={value} type="button" className="scope-btn"
              lang={value === "ja" ? "ja" : value === "ch" ? "zh-CN" : undefined}
              aria-pressed={scope === value ? "true" : "false"}
              onClick={() => setScope(value)}>{label}</button>
          ))}
        </div>
        <button type="button" className="fav-chip"
          aria-pressed={favOnly ? "true" : "false"}
          onClick={() => setFavOnly(!favOnly)}>
          <HeartIcon /><span>즐겨찾기만 · {scopeFavCount}장</span>
        </button>
      </div>
      <div className="q-progress" role="status">{note}</div>
      <div className="list-body" ref={bodyRef}>
        {!results.length ? (
          <div className="search-empty">
            <div>
              {favOnly && !qts.length
                ? "아직 즐겨찾기한 카드가 없어요. 카드 오른쪽 아래 하트를 눌러 보세요."
                : "찾는 카드가 없어요. 다른 단어나 더 짧은 토큰으로 검색해 보세요."}
            </div>
            <button type="button" className="ghost"
              onClick={() => {
                setQuery("");
                setFavOnly(false);
                inputRef.current.focus();
              }}>
              전체 목록 보기
            </button>
          </div>
        ) : results.map(({ entry: e }) => {
          const c = e.card;
          const snip = snippetFor(e, qts);
          return (
            <button key={c.id} type="button"
              className={"list-row search-row" +
                (e.lang === lang && e.idx === curIdx ? " current" : "")}
              onClick={() => onJump(e.lang, e.idx)}>
              <span className="num">{e.idx + 1}</span>
              <span className="texts">
                <div className="li-main" lang={htmlLang(e.lang)}>
                  <Highlighted text={cardMain(e.lang, c)} qts={qts} />
                </div>
                <div className="li-ko" lang={e.lang === "en" ? "en" : "ko"}>
                  <Highlighted text={cardMeaning(e.lang, c)} qts={qts} />
                </div>
                {e.lang === "en" && (
                  <div className="li-ko">
                    <Highlighted text={c.k} qts={qts} />
                  </div>
                )}
                {snip && (
                  <div className="res-snippet">
                    <span className="field-label">{snip.label}</span>
                    <span lang={e.lang !== "en" && snip.label === "예문"
                      ? htmlLang(e.lang) : undefined}>
                      <Highlighted text={snip.text} qts={qts} />
                    </span>
                  </div>
                )}
              </span>
              {isKnown(e.lang, e.idx) && <KnownMark />}
              <HeartMark on={isFav(e.lang, e.idx)} />
              <span className="res-lang"
                lang={e.lang !== "en" ? htmlLang(e.lang) : undefined}>
                {e.lang === "en" ? "EN" : LANG_LABEL[e.lang]}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
