/* 진도 tracker: 본 카드 / 알아요, same format on both rows:
   라벨 N / 전체 [진행바] P% */
function TrackerRow({ label, n, total, barClass, pctClass }) {
  const pct = total ? Math.round((n / total) * 100) : 0;
  return (
    <div className={"tracker-row " + barClass}>
      <span className="tracker-label">{label} <b>{n}</b> / {total}</span>
      <div className="tracker-bar" role="progressbar" aria-label={label + " 진도"}
        aria-valuemin="0" aria-valuemax={total} aria-valuenow={n}
        aria-valuetext={label + " " + n + "장 / 전체 " + total + "장"}>
        <div style={{ width: (total ? (n / total) * 100 : 0) + "%" }}></div>
      </div>
      <span className={"tracker-pct " + pctClass}>{pct}%</span>
    </div>
  );
}

export default function Tracker({ seenN, knownN, total }) {
  return (
    <>
      <TrackerRow label="본 카드" n={seenN} total={total} barClass="seen-row" pctClass="seen-pct" />
      <TrackerRow label="알아요" n={knownN} total={total} barClass="known-row" pctClass="known-pct" />
    </>
  );
}
