// @ts-check
/**
 * 시드 기반 의사난수 생성기(PRNG).
 * 같은 '탐험 코드'를 넣으면 언제나 같은 인물·같은 룰렛 결과가 나온다.
 * → 교사가 학생 결과를 그대로 재현해 채점·피드백할 수 있다.
 */

/** mulberry32: 32비트 시드 → [0,1) 실수를 내는 빠른 PRNG */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 문자열 → 32비트 해시(FNV-1a). 시드 파생에 사용 */
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * @template T
 * @param {() => number} rnd
 * @param {T[]} arr
 * @returns {T}
 */
export function pick(rnd, arr) {
  return arr[Math.floor(rnd() * arr.length)];
}

/** @param {() => number} rnd @param {number} min @param {number} max 정수 [min,max] */
export function intIn(rnd, min, max) {
  return min + Math.floor(rnd() * (max - min + 1));
}

/**
 * Fisher–Yates 셔플(원본 보존)
 * @template T
 * @param {() => number} rnd
 * @param {T[]} arr
 * @returns {T[]}
 */
export function shuffle(rnd, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 헷갈리는 글자(0/O, 1/I/L)를 뺀 32진 알파벳 — 학생이 손으로 옮겨 적어도 안전
const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 32비트 정수 → 짧은 코드(예: 'K7Q3MZ') */
export function encodeSeed(n) {
  let x = n >>> 0;
  let s = '';
  do {
    s = ALPHA[x % ALPHA.length] + s;
    x = Math.floor(x / ALPHA.length);
  } while (x > 0);
  return s.padStart(7, ALPHA[0]);
}

/** 코드 → 32비트 정수. 잘못된 글자가 있으면 null */
export function decodeSeed(code) {
  const s = String(code).trim().toUpperCase();
  if (!s) return null;
  let x = 0;
  for (const ch of s) {
    const v = ALPHA.indexOf(ch);
    if (v < 0) return null;
    x = x * ALPHA.length + v;
  }
  return x >>> 0;
}

/** 브라우저 암호학적 난수로 새 시드 만들기(없으면 Math.random) */
export function freshSeed() {
  try {
    const u = new Uint32Array(1);
    globalThis.crypto.getRandomValues(u);
    return u[0];
  } catch {
    return Math.floor(Math.random() * 2 ** 32) >>> 0;
  }
}
