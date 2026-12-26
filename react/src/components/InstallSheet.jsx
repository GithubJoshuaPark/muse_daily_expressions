import { useEffect, useRef, useState } from "react";

/* 홈 화면에 추가하기: short step sheet (iPhone Safari / Android
   Chrome); the manifest + PWA meta in <head> let Chrome offer its
   own install entry where supported. The matching platform's steps
   come first, tagged "이 기기". */
export default function InstallSheet({ open, onClose }) {
  const closeRef = useRef(null);
  const [canInstall, setCanInstall] = useState(
    () => typeof window !== "undefined" && !!window.__deferredInstallPrompt);

  useEffect(() => {
    if (!open) return;
    setCanInstall(!!window.__deferredInstallPrompt);
  }, [open]);

  const installNow = async () => {
    const prompt = window.__deferredInstallPrompt;
    if (!prompt) return;
    prompt.prompt();
    try { await prompt.userChoice; } catch (e) { /* dismissed */ }
    window.__deferredInstallPrompt = null;
    setCanInstall(false);
  };

  useEffect(() => {
    if (open && closeRef.current) closeRef.current.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (ev) => { if (ev.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const ua = navigator.userAgent || "";
  const device = /iPhone|iPad|iPod/.test(ua) ? "ios"
    : /Android/.test(ua) ? "android" : null;

  const iosBlock = (
    <div className="install-block" key="ios">
      <h3>iPhone · Safari{device === "ios" && <span className="this-device">이 기기</span>}</h3>
      <ol className="install-steps">
        <li>Safari에서 이 페이지를 열어요.</li>
        <li>아래쪽 공유 버튼(⬆)을 눌러요.</li>
        <li>“홈 화면에 추가”를 선택해요.</li>
        <li>오른쪽 위 “추가”를 눌러요.</li>
      </ol>
    </div>
  );
  const androidBlock = (
    <div className="install-block" key="android">
      <h3>Android · Chrome{device === "android" && <span className="this-device">이 기기</span>}</h3>
      <ol className="install-steps">
        <li>Chrome에서 이 페이지를 열어요.</li>
        <li>오른쪽 위 ⋮ 메뉴를 눌러요.</li>
        <li>“앱 설치” 또는 “홈 화면에 추가”를 선택해요.</li>
      </ol>
    </div>
  );

  return (
    <div className="sheet-backdrop"
      onClick={(ev) => { if (ev.target === ev.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="installTitle">
        <div className="sheet-grab" aria-hidden="true"></div>
        <div className="sheet-head">
          <h2 id="installTitle">홈 화면에 추가하기</h2>
          <button type="button" className="sheet-close" ref={closeRef}
            aria-label="닫기" onClick={onClose}>✕</button>
        </div>
        <p className="sheet-intro">홈 화면 아이콘으로 열면 앱처럼 바로 카드를 공부할 수 있어요. 한 번 열어 두면 인터넷이 없어도 카드와 들었던 음성을 볼 수 있어요.</p>
        {canInstall && (
          <button type="button" className="install-now" onClick={installNow}>
            앱 설치하기
          </button>
        )}
        <div>
          {device === "android" ? [androidBlock, iosBlock] : [iosBlock, androidBlock]}
        </div>
        <p className="install-note">
          카카오톡 같은 앱 안 브라우저에서는 이 메뉴가 없을 수 있어요.
          그럴 때는 Safari나 Chrome으로 페이지를 열어 주세요.
        </p>
      </div>
    </div>
  );
}
