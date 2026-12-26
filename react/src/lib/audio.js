/* Listening: pre-generated neural TTS MP3s, cached.
   Files: each card's audio{main,ex} paths in daily-expressions.json
   (audio/{en|ja|ch}-{번호}-{main|ex}.mp3, relative path).
   Voice rule (2026-12-26 Joshua): front-face main = male voice,
   back-face ex = female voice (baked into the MP3s themselves).
   Each MP3 is stored in Cache Storage on first fetch and replayed
   from there (blob URL). Current/next cards are preloaded.
   SpeechSynthesis is only a fallback when an MP3 cannot load.
   Bump AUDIO_CACHE if a card's audio is replaced under the same
   file name (v2: 2026-12-26, front main re-voiced male); appending
   new file names needs no bump. */

export const AUDIO_CACHE = "ej-cards-audio-v2";

if (typeof window !== "undefined" && window.caches && caches.keys) {
  caches.keys().then((names) => {
    names.forEach((name) => {
      if (name.startsWith("ej-cards-audio-") && name !== AUDIO_CACHE) {
        caches.delete(name).catch(() => {});
      }
    });
  }).catch(() => {});
}

const blobUrls = {};
const audioInflight = {};

export function audioPath(decks, l, idx, kind) {
  const c = decks[l] && decks[l][idx];
  if (c && c.audio && c.audio[kind]) return c.audio[kind];
  return "audio/" + l + "-" + String(idx + 1).padStart(2, "0") + "-" + kind + ".mp3";
}

/* cache:"reload" bypasses the HTTP cache on first fetch, so a
   same-name MP3 replacement is never served stale from HTTP cache;
   repeat plays come from Cache Storage and never reach here. */
function fetchAudioFile(path) {
  return fetch(path, { cache: "reload" }).then((res) => {
    if (!res.ok) throw new Error("audio " + res.status);
    return res;
  });
}

export function cacheAudio(path) {
  if (blobUrls[path]) return Promise.resolve(blobUrls[path]);
  if (audioInflight[path]) return audioInflight[path];
  let p;
  if (window.caches && window.fetch) {
    p = caches.open(AUDIO_CACHE).then((cache) =>
      cache.match(path).then((hit) => {
        if (hit) return hit.blob();
        return fetchAudioFile(path).then((res) => {
          cache.put(path, res.clone()).catch(() => {});
          return res.blob();
        });
      })
    ).then((blob) => {
      const url = URL.createObjectURL(blob);
      blobUrls[path] = url;
      return url;
    }).catch(() => path); /* direct path: error surfaces on play */
  } else if (window.fetch) {
    p = fetchAudioFile(path).then((res) => res.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        blobUrls[path] = url;
        return url;
      }).catch(() => path);
  } else {
    p = Promise.resolve(path);
  }
  audioInflight[path] = p;
  p.then(() => { delete audioInflight[path]; },
         () => { delete audioInflight[path]; });
  return p;
}

export function applySpeed(a, speed) {
  if (!a) return;
  a.defaultPlaybackRate = speed;
  a.playbackRate = speed;
  try {
    a.preservesPitch = true;
    a.webkitPreservesPitch = true;
    a.mozPreservesPitch = true;
  } catch { /* ignore */ }
}

/* ---------- speech synthesis fallback (MP3 load failure only) ----------
   Same voice rule as the MP3s: main male, ex female. Device voices
   carry no gender field, so match explicit Male/Female in the name
   first, then well-known voice names, then any voice. */
let voiceCache = {};
const MALE_VOICE_NAMES = ["alex", "daniel", "fred", "aaron", "arthur", "george",
  "david", "christopher", "eric", "guy", "otoya", "hattori", "ichiro",
  "daichi", "keita", "nanami-male", "yunyang", "kangkang", "yunjian"];
const FEMALE_VOICE_NAMES = ["samantha", "karen", "moira", "tessa", "fiona",
  "victoria", "allison", "ava", "susan", "zira", "aria", "jenny", "kyoko",
  "o-ren", "haruka", "ayumi", "nanami", "tingting", "ting-ting", "xiaoxiao",
  "yaoyao", "huihui", "xiaoyi"];

function voiceGender(name) {
  const n = (name || "").toLowerCase();
  if (n.includes("female")) return "female";
  if (n.includes("male")) return "male";
  if (FEMALE_VOICE_NAMES.some((v) => n.includes(v))) return "female";
  if (MALE_VOICE_NAMES.some((v) => n.includes(v))) return "male";
  return "";
}

function pickVoice(prefix, kind) {
  if (!("speechSynthesis" in window)) return null;
  const want = kind === "ex" ? "female" : "male";
  const key = prefix + ":" + want;
  if (voiceCache[key]) return voiceCache[key];
  const voices = window.speechSynthesis.getVoices();
  let first = null;
  for (const v of voices) {
    if (v.lang && v.lang.toLowerCase().startsWith(prefix)) {
      if (!first) first = v;
      if (voiceGender(v.name) === want) {
        voiceCache[key] = v;
        return v;
      }
    }
  }
  if (first) voiceCache[key] = first;
  return first;
}

if (typeof window !== "undefined" && "speechSynthesis" in window &&
    window.speechSynthesis.onvoiceschanged !== undefined) {
  window.speechSynthesis.onvoiceschanged = () => { voiceCache = {}; };
}

export function speakFallback(text, lang, kind, speed, onDone) {
  if (!("speechSynthesis" in window) || !text) { if (onDone) onDone(); return; }
  const synth = window.speechSynthesis;
  synth.cancel();
  if (synth.paused) synth.resume(); /* iOS Safari can leave it paused */
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === "ja" ? "ja-JP" : lang === "ch" ? "zh-CN" : "en-US";
  u.rate = (lang === "en" ? 0.85 : 0.78) * speed;
  const v = pickVoice(lang === "ja" ? "ja" : lang === "ch" ? "zh" : "en", kind);
  if (v) u.voice = v;
  u.onend = u.onerror = () => { if (onDone) onDone(); };
  synth.speak(u);
}
