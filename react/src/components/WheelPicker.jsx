import { useEffect, useRef, useState } from "react";
import { cardMain, htmlLang } from "../lib/cards.js";

/* Wheel picker: spin with the thumb, the centred row is the
   selection; tapping a row jumps to that card (switching language
   if needed). Rows show "표현 (유사도%)", highest first, max 5. */
export default function WheelPicker({ card, cardById, onJump }) {
  const scrollRef = useRef(null);
  const rafRef = useRef(0);
  const suppressClickRef = useRef(false);
  const startYRef = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);

  const sims = (card.similar || []).slice(0, 5)
    .map((s) => ({ s, target: cardById[s.id] }))
    .filter((x) => x.target);

  /* new card: wheel back to the top row */
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [card.id]);

  if (!sims.length) return null;

  const pos = scrollTop / 28; /* row height */
  const center = Math.max(0, Math.min(sims.length - 1, Math.round(pos)));

  const onScroll = () => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      if (scrollRef.current) setScrollTop(scrollRef.current.scrollTop);
    });
  };

  /* a thumb drag that spins the wheel must not also tap a row */
  const endPointer = () => {
    startYRef.current = null;
    if (suppressClickRef.current) {
      setTimeout(() => { suppressClickRef.current = false; }, 90);
    }
  };

  const onKeyDown = (ev) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const next = Math.max(0, Math.min(sims.length - 1,
        center + (ev.key === "ArrowDown" ? 1 : -1)));
      scrollRef.current.scrollTo({
        top: next * 28, behavior: reduce ? "auto" : "smooth",
      });
    } else if (ev.key === "Enter" && sims[center]) {
      ev.preventDefault();
      onJump(sims[center].target.lang, sims[center].target.idx);
    }
  };

  return (
    <div className="wheel">
      <div className="wheel-head">
        <span className="wheel-title">비슷한 표현</span>
        <span className="wheel-hint">위아래로 돌려 가운데에 맞추고 눌러 이동</span>
      </div>
      <div className="wheel-box">
        <div className="wheel-band" aria-hidden="true"></div>
        <div className="wheel-scroll" ref={scrollRef} tabIndex="0" role="listbox"
          aria-label="비슷한 표현 선택"
          onScroll={onScroll}
          onKeyDown={onKeyDown}
          onPointerDown={(ev) => { startYRef.current = ev.clientY; }}
          onPointerMove={(ev) => {
            if (startYRef.current !== null &&
                Math.abs(ev.clientY - startYRef.current) > 8) {
              suppressClickRef.current = true;
            }
          }}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}>
          {sims.map(({ s, target }, i) => {
            const d = i - pos;
            const ad = Math.abs(d);
            return (
              <button key={s.id} type="button"
                className={"wheel-item" + (i === center ? " center" : "")}
                role="option" aria-selected={i === center ? "true" : "false"}
                style={{
                  opacity: Math.max(0.28, 1 - ad * 0.34),
                  transform: "rotateX(" + (-d * 24) + "deg) scale(" +
                    (1 - Math.min(ad, 2) * 0.07) + ")",
                }}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  onJump(target.lang, target.idx);
                }}>
                <span className="wheel-expr" lang={htmlLang(target.lang)}>
                  {cardMain(target.lang, target.card)}
                </span>
                <span className="wheel-pct">
                  ({typeof s.percent === "number" ? s.percent
                    : Math.round((s.score || 0) * 100)}%)
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
