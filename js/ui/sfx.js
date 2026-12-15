// @ts-check
/** Web Audio API로 만든 효과음(파일 없음) + Web Speech API 읽어 주기 */
let ctx = null;
let muted = false;

export function setMuted(m) { muted = !!m; if (m) stopSpeak(); }

function ac() {
  if (muted) return null;
  try {
    ctx = ctx || new (window.AudioContext || /** @type {any} */ (window).webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

function beep(freq, dur, type = 'sine', vol = 0.08, when = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator(), g = a.createGain();
  o.type = /** @type {OscillatorType} */ (type);
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  tick: () => beep(1400, 0.03, 'square', 0.035),
  land: () => { beep(660, 0.12, 'triangle', 0.09); beep(990, 0.22, 'triangle', 0.08, 0.1); },
  clue: () => { beep(880, 0.1, 'sine', 0.08); beep(1320, 0.18, 'sine', 0.07, 0.08); },
  flip: () => {
    const a = ac();
    if (!a) return;
    const len = Math.floor(a.sampleRate * 0.12);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    f.type = 'bandpass'; f.frequency.value = 1800; g.gain.value = 0.25;
    src.buffer = buf;
    src.connect(f).connect(g).connect(a.destination);
    src.start();
  },
  pick: () => beep(520, 0.08, 'sine', 0.06),
};

// ── 읽어 주기(한국어 음성이 있으면 사용)
export const canSpeak = () => 'speechSynthesis' in window;
export function speak(text, onend) {
  if (!canSpeak() || muted) return false;
  stopSpeak();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  u.rate = 0.95;
  const ko = speechSynthesis.getVoices().find((v) => v.lang?.startsWith('ko'));
  if (ko) u.voice = ko;
  u.onend = () => onend?.();
  u.onerror = () => onend?.();
  speechSynthesis.speak(u);
  return true;
}
export function stopSpeak() { if (canSpeak()) speechSynthesis.cancel(); }
export const speaking = () => canSpeak() && speechSynthesis.speaking;
