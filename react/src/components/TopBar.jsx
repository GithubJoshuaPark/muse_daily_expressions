import { useEffect, useRef } from "react";
import { SearchIcon } from "./icons.jsx";
import { LANG_LABEL } from "../lib/cards.js";

const FONT_OPTIONS = [
  ["small", "작게"], ["normal", "보통"], ["large", "크게"], ["xlarge", "아주 크게"],
];
const THEME_OPTIONS = [
  ["system", "시스템"], ["light", "라이트"], ["dark", "다크"],
];

/* EN/JP/CH toggle + search + ⋯ 더보기 menu */
export default function TopBar({
  lang, counts, onLang, onSearch, menuOpen, onMenuOpen,
  favOnly, favCount, onToggleFavOnly, onQuiz, onList, onShuffle,
  flipSoundOn, onToggleSound, onShare, onCopyLink, onInstall,
  fontSize, onFontSize, theme, onTheme,
  resetArmed, onResetSeen, knownResetArmed, knownCount, onResetKnown,
  menuStats,
}) {
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (ev) => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target)) onMenuOpen(false);
    };
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [menuOpen, onMenuOpen]);

  const close = (fn) => () => { onMenuOpen(false); fn(); };

  return (
    <div className="topbar">
      <div className="toggle" role="group" aria-label="언어 선택">
        <button type="button" aria-pressed={lang === "en" ? "true" : "false"}
          onClick={() => lang !== "en" && onLang("en")}>
          EN<span className="n">{counts.en}</span>
        </button>
        <button type="button" aria-pressed={lang === "ja" ? "true" : "false"}
          onClick={() => lang !== "ja" && onLang("ja")}>
          JP<span className="n">{counts.ja}</span>
        </button>
        <button type="button" aria-pressed={lang === "ch" ? "true" : "false"}
          onClick={() => lang !== "ch" && onLang("ch")}>
          CH<span className="n">{counts.ch}</span>
        </button>
      </div>
      <button type="button" className="search-btn" aria-label="단어 검색" onClick={onSearch}>
        <SearchIcon />
      </button>
      <div className="more-wrap" ref={wrapRef}>
        <button type="button" className="more-btn" aria-haspopup="true"
          aria-expanded={menuOpen ? "true" : "false"}
          onClick={(ev) => { ev.stopPropagation(); onMenuOpen(!menuOpen); }}>
          ⋯ 더보기
        </button>
        <div className={"more-menu" + (menuOpen ? " open" : "")} role="menu">
          <button type="button" className="menu-item" onClick={close(onSearch)}>단어 검색 · 조회</button>
          <button type="button" className="menu-item" onClick={close(onQuiz)}>퀴즈 풀기 · 10문항</button>
          <button type="button" className="menu-item" onClick={close(onList)}>전체 목록</button>
          <button type="button" className="menu-item"
            aria-pressed={favOnly ? "true" : "false"} onClick={close(onToggleFavOnly)}>
            {(favOnly ? "✓ " : "") + "즐겨찾기만 보기 · " + favCount + "장" + (favOnly ? " 켜짐" : "")}
          </button>
          <button type="button" className="menu-item" onClick={close(onShuffle)}>Shuffle · 카드 섞기</button>
          <button type="button" className="menu-item" onClick={onToggleSound}>
            {flipSoundOn ? "페이지 소리 켜짐" : "페이지 소리 꺼짐"}
          </button>
          <div className="menu-sep"></div>
          <button type="button" className="menu-item" onClick={close(onShare)}>공유하기</button>
          <button type="button" className="menu-item" onClick={close(onCopyLink)}>이 카드 링크 복사</button>
          <button type="button" className="menu-item" onClick={close(onInstall)}>홈 화면에 추가하기</button>
          <div className="menu-sep"></div>
          <div className="menu-setting">
            <div className="menu-setting-label" id="fontSizeLabel">글자 크기</div>
            <div className="menu-seg" role="group" aria-labelledby="fontSizeLabel">
              {FONT_OPTIONS.map(([value, label]) => (
                <button key={value} type="button"
                  aria-pressed={fontSize === value ? "true" : "false"}
                  onClick={() => onFontSize(value)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="menu-setting">
            <div className="menu-setting-label" id="themeLabel">테마</div>
            <div className="menu-seg" role="group" aria-labelledby="themeLabel">
              {THEME_OPTIONS.map(([value, label]) => (
                <button key={value} type="button"
                  aria-pressed={theme === value ? "true" : "false"}
                  onClick={() => onTheme(value)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="menu-sep"></div>
          <button type="button" className="menu-item danger" onClick={onResetSeen}>
            {resetArmed ? LANG_LABEL[lang] + " 본 카드, 정말 초기화할까요?" : "본 카드 초기화"}
          </button>
          <button type="button" className="menu-item danger" onClick={onResetKnown}>
            {knownResetArmed
              ? LANG_LABEL[lang] + " 알아요 " + knownCount + "장, 정말 초기화할까요?"
              : "알아요 초기화 · " + LANG_LABEL[lang] + " " + knownCount + "장"}
          </button>
          <div className="menu-stats">{menuStats}</div>
        </div>
      </div>
    </div>
  );
}
