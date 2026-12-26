import { SpeakerIcon } from "./icons.jsx";
import { SPEEDS } from "../lib/storage.js";

/* Below-wheel dock, one small soft row:
   ← · 🔊문장 · 🔊예문 · ×0.7/×1/×1.2 · → */
export default function Dock({ playingKind, speed, onPrev, onNext, onListen, onSpeed }) {
  return (
    <div className="controls">
      <div className="dock">
        <button type="button" className="arrow" aria-label="이전 카드" onClick={onPrev}>←</button>
        <button type="button"
          className={"listen-pill" + (playingKind === "main" ? " playing" : "")}
          aria-label="문장 듣기" onClick={() => onListen("main")}>
          <SpeakerIcon />문장
        </button>
        <button type="button"
          className={"ex-listen" + (playingKind === "ex" ? " playing" : "")}
          aria-label="예문 듣기" onClick={() => onListen("ex")}>
          <SpeakerIcon />예문
        </button>
        <span className="dock-sep" aria-hidden="true"></span>
        <div className="speed-toggle" role="group" aria-label="재생 속도">
          {SPEEDS.map((s) => (
            <button key={s} type="button" className="speed-btn"
              aria-pressed={speed === s ? "true" : "false"}
              aria-label={"재생 속도 " + s + "배"}
              onClick={() => onSpeed(s)}>×{s}</button>
          ))}
        </div>
        <button type="button" className="arrow next" aria-label="다음 카드" onClick={onNext}>→</button>
      </div>
    </div>
  );
}
