/* Page-turn sound on flip (Web Audio, synthesized paper).
   Filtered noise swishes, no audio file. The AudioContext is
   created/resumed inside the first user gesture so iOS Safari
   unlocks it. Kept even under prefers-reduced-motion (it is the
   core flip feedback); the 더보기 toggle turns it off. */

let flipCtx = null;
let flipNoiseBuf = null;

export function unlockFlipAudio() {
  try {
    if (!flipCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      flipCtx = new AC();
    }
    if (flipCtx.state === "suspended") flipCtx.resume();
    return flipCtx;
  } catch { return null; }
}

export function playPageFlip(toBack, enabled) {
  if (!enabled) return;
  const ctx = unlockFlipAudio();
  if (!ctx) return;
  try {
    if (!flipNoiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.5);
      flipNoiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = flipNoiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = last * 0.55 + white * 0.45; /* soften: paper, not hiss */
        data[i] = last * 1.6;
      }
    }
    const t0 = ctx.currentTime + 0.01;
    const swish = (offset, dur, f1, f2, f3, peak) => {
      const src = ctx.createBufferSource();
      src.buffer = flipNoiseBuf;
      src.playbackRate.value = 0.92 + Math.random() * 0.16;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.Q.value = 1.05;
      bp.frequency.setValueAtTime(f1, t0 + offset);
      bp.frequency.exponentialRampToValueAtTime(f2, t0 + offset + dur * 0.45);
      bp.frequency.exponentialRampToValueAtTime(f3, t0 + offset + dur);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass"; hp.frequency.value = 320;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + offset);
      g.gain.exponentialRampToValueAtTime(peak, t0 + offset + 0.055);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + dur);
      src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(ctx.destination);
      src.start(t0 + offset, Math.random() * 0.08);
      src.stop(t0 + offset + dur + 0.05);
    };
    if (toBack) { /* turning forward: sweep up, then settle */
      swish(0, 0.38, 480, 2100, 650, 0.34);
      swish(0.07, 0.30, 850, 3200, 900, 0.17);
    } else { /* turning back: a touch lower and shorter */
      swish(0, 0.32, 750, 1700, 460, 0.30);
      swish(0.06, 0.25, 1100, 2600, 700, 0.14);
    }
  } catch { /* ignore */ }
}
