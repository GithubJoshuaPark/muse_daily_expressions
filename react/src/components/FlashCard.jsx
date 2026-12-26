import { useRef, useState } from "react";
import { CopyIcon, HeartIcon } from "./icons.jsx";
import { cardMain, cardMeaning, cardSub, htmlLang } from "../lib/cards.js";

function CopyButton({ label, copied, flipped, onCopy }) {
  return (
    <button type="button"
      className={"copy-btn" + (copied ? " copied" : "")}
      tabIndex={flipped ? 0 : -1}
      aria-label={label + " 복사"} title={label + " 복사"}
      onClick={(ev) => { ev.stopPropagation(); onCopy(); }}>
      <CopyIcon />
      <span className="copy-check" aria-hidden="true">✓</span>
      <span className="copy-label">{label} 복사</span>
    </button>
  );
}

/* The flashcard: front (표현, dotted) / back (뜻 · 예문, dotted in a
   warm palette), tap to flip, swipe to move, heart + 알아요 buttons. */
export default function FlashCard({
  lang, card, idx, favOnly, flipped, onFlip, onNavigate,
  isFav, isKnown, onToggleFav, onToggleKnown, popFav, popKnown,
  copiedKind, onCopyMain, onCopyEx, backRef, exampleRef, noAnim,
}) {
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const [dragTransform, setDragTransform] = useState("");

  const main = cardMain(lang, card);
  const sub = cardSub(lang, card);
  const badge = (idx + 1) + "번 카드" + (favOnly ? " · 즐겨찾기만" : "") +
    (lang === "ja" && card.feedback ? " · 피드백" : "");

  const onPointerDown = (ev) => {
    if (ev.target.closest(".copy-btn")) return;
    dragRef.current = { x: ev.clientX, y: ev.clientY, dx: 0, t: Date.now(), active: false };
  };
  const onPointerMove = (ev) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = ev.clientX - drag.x;
    const dy = ev.clientY - drag.y;
    if (!drag.active && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) drag.active = true;
    if (drag.active) {
      drag.dx = dx;
      setDragTransform(
        "translate3d(" + dx * 0.45 + "px,0,0) rotate(" + dx * 0.02 + "deg)");
    }
  };
  const endDrag = (cancelled) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setDragTransform("");
    if (!drag.active) return;
    suppressClickRef.current = true;
    setTimeout(() => { suppressClickRef.current = false; }, 60);
    const velocity = Math.abs(drag.dx) / Math.max(1, Date.now() - drag.t);
    if (!cancelled && (Math.abs(drag.dx) >= 56 ||
        (Math.abs(drag.dx) >= 28 && velocity >= 0.45))) {
      onNavigate(drag.dx < 0 ? 1 : -1);
    }
  };

  return (
    <div className="card-scene">
      <div className="card-drag"
        style={dragTransform ? { transform: dragTransform } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => endDrag(false)}
        onPointerCancel={() => endDrag(true)}>
        <div className={"flashcard" + (flipped ? " flipped" : "") + (noAnim ? " no-anim" : "")}
          role="button" tabIndex="0" aria-label="카드를 눌러 뒤집기"
          onClick={(ev) => {
            if (ev.target.closest(".copy-btn")) return;
            if (suppressClickRef.current) return;
            onFlip();
          }}>
          <div className="face front">
            <span className="badge">{badge}</span>
            <span className="face-label">표현</span>
            <div className={"front-main" + (main.length > 82 ? " xlong" : main.length > 34 ? " long" : "")}
              lang={htmlLang(lang)}>{main}</div>
            {!!sub && (
              <div className={"front-sub" + (sub.length > 80 ? " long" : "")}>{sub}</div>
            )}
            <div className="tap-hint">눌러 뜻 보기 · 밀어 넘기기</div>
          </div>
          <div className="face back" ref={backRef} inert={!flipped ? true : undefined}>
            <span className="badge">{badge}</span>
            <span className="face-label">뜻 · 예문</span>
            <div className="back-main" lang={htmlLang(lang)}>{main}</div>
            {!!sub && <div className="back-sub">{sub}</div>}
            <div className="copy-row copy-row-main">
              <CopyButton label="표현" copied={copiedKind === "main"}
                flipped={flipped} onCopy={onCopyMain} />
            </div>
            <div className="meaning" lang={lang === "en" ? "en" : "ko"}>
              {cardMeaning(lang, card)}
            </div>
            {lang === "en" && !!card.k && <div className="ko">{card.k}</div>}
            <div className="section">
              <h3>{lang === "en" ? "왜 그런 뜻일까요?" : "쉬운 설명"}</h3>
              {lang !== "en"
                ? /* own card data, contains <span class='w'> highlights */
                  <p dangerouslySetInnerHTML={{ __html: card.explain }} />
                : <p>{card.w}</p>}
            </div>
            {!!card.grammar && (
              <div className="section">
                <h3>문법</h3>
                <p>{card.grammar}</p>
              </div>
            )}
            {lang !== "en" && !!card.kanji && (
              <div className="section">
                <h3>한자</h3>
                <p className="kanji-line">{card.kanji}</p>
              </div>
            )}
            <div className="section" ref={exampleRef}>
              <h3>예문</h3>
              <div>
                {lang === "en" ? (
                  <p>{card.x}</p>
                ) : (
                  <>
                    <div className={lang === "ja" ? "ex-jp" : "ex-zh"} lang={htmlLang(lang)}>
                      {lang === "ja" ? card.ex.jp : card.ex.zh}
                    </div>
                    <div className="ex-romaji">
                      {lang === "ja" ? card.ex.romaji : card.ex.pinyin}
                    </div>
                    <div className="ex-ko">{card.ex.ko}</div>
                  </>
                )}
              </div>
              <div className="copy-row">
                <CopyButton label="예문" copied={copiedKind === "ex"}
                  flipped={flipped} onCopy={onCopyEx} />
              </div>
            </div>
            {!!card.source && (
              <div className="back-source"><b>출처</b> · {card.source}</div>
            )}
          </div>
        </div>
      </div>
      <button type="button"
        className={"fav-btn" + (isFav ? " on" : "") + (popFav ? " pop" : "")}
        aria-pressed={isFav ? "true" : "false"}
        aria-label={isFav ? "즐겨찾기 해제" : "즐겨찾기에 추가"}
        onClick={(ev) => { ev.stopPropagation(); onToggleFav(); }}>
        <HeartIcon />
      </button>
      <button type="button"
        className={"known-btn" + (isKnown ? " on" : "") + (popKnown ? " pop" : "")}
        aria-pressed={isKnown ? "true" : "false"}
        aria-label={isKnown ? "알아요 표시 해제" : "알아요로 표시"}
        onClick={(ev) => { ev.stopPropagation(); onToggleKnown(); }}>
        <span className="known-check" aria-hidden="true">✓</span>알아요
      </button>
    </div>
  );
}
