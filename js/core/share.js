// @ts-check
/**
 * 짧은 공유 코드 — 처음부터 '학번 이름'. 예) 30215 김하늘
 * 보고서 내용은 서버(수업 코드별) 또는 Claude 공유 저장소에 두고, 코드는 그것을 찾는 이름표 역할만 한다.
 * 한 학생이 보고서를 여러 개 올렸으면 가장 최근 것을 찾는다(반 목록에서 고르면 그 보고서를 정확히).
 * 공유 저장소가 없는 곳(제출용 Demo HTML 등)에서는 예전처럼 긴 코드(SD1.…)를 쓴다.
 * 브라우저와 서버가 함께 쓴다.
 */
import { cleanIdeas, TOOLS } from './ideas.js';
import { okThumb } from './gallery.js';

export const SHARE_KEEP = 6; // 기기마다 남겨 두는 최근 보고서 수

/** '30215 김하늘' → { sid:'30215', name:'김하늘' } */
export function parseStudent(student) {
  const s = String(student || '').trim();
  const sid = (s.match(/\d{1,10}/) || [''])[0];
  const name = (s.replace(/\d+/g, ' ').replace(/[^가-힣A-Za-z\s]/g, ' ').trim().split(/\s+/)[0] || '').slice(0, 10);
  return { sid, name };
}

const pad = (n) => String(n).padStart(2, '0');
const kst = (at) => new Date(+at + 9 * 3600e3);
/** 한국 시간 '월일시분' 8자리 */
export function kstStamp(at) {
  const d = kst(at);
  return pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + pad(d.getUTCHours()) + pad(d.getUTCMinutes());
}
/** '12월 8일 14:32' */
export function stampLabel(at) {
  const d = kst(at);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** '학번 이름' @param {{sid?:string, name?:string}} o */
export function shortCode({ sid = '', name = '' }) {
  return [sid, name].filter(Boolean).join(' ') || '학생';
}

const PERSONA_RE = /([A-Z]{2}-[0-9A-Z]{3,}-[1-8])$/;

/** 입력 정리: 공백·밑줄 → '-' */
export function normCode(input) {
  return String(input || '').trim().replace(/[\s_·/]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toUpperCase();
}

/** 긴 코드(서버 없이 쓰는 코드)인가 */
export const isLongCode = (s) => /^SD1\./.test(String(s).trim());

/**
 * 반에 올라온 보고서 중에서 찾기. 정확한 코드가 먼저, 아니면 학번(또는 이름)으로 가장 최근 것.
 * '30215'만 넣어도, 시각을 빼고 '30215-김하늘'만 넣어도 찾는다.
 * @template {{code:string, sid:string, name:string, at:number}} T
 * @param {T[]} items
 * @param {string} input
 * @returns {T|null}
 */
export function matchShare(items, input) {
  let q = normCode(input);
  if (!q) return null;
  const sorted = [...items].sort((a, b) => b.at - a.at); // 같은 코드면 가장 최근 보고서
  // 반 목록에서 고른 줄('30215 김하늘 LA-K7Q3MZ2-3')은 그 인물의 보고서를 정확히 찾는다
  const pm = q.match(PERSONA_RE);
  if (pm) {
    const hit = sorted.find((it) => /** @type {any} */ (it).pc === pm[1]);
    if (hit) return hit;
    q = q.slice(0, -pm[1].length).replace(/-$/, '');
    if (!q) return null;
  }
  const exact = sorted.find((it) => normCode(it.code) === q);
  if (exact) return exact;
  const digits = q.match(/\d+/g) || [];
  const stamp = digits.find((d) => d.length === 8);
  const sid = digits.find((d) => d.length !== 8);
  const name = q.replace(/[\d-]/g, '');
  let cands;
  if (sid) cands = items.filter((it) => it.sid === sid);
  else if (name) cands = items.filter((it) => normCode(it.name) === name);
  else return null;
  if (stamp) {
    const same = cands.filter((it) => kstStamp(it.at) === stamp);
    if (same.length) cands = same;
  }
  return [...cands].sort((a, b) => b.at - a.at)[0] || null;
}

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/**
 * 보고서 공유 내용 정리(서버에 두기 전, 받은 뒤). 모양은 report.js의 shareObject와 같다.
 * @param {any} o
 */
export function cleanShare(o) {
  if (!o || typeof o !== 'object') return null;
  const c = str(o.c, 24).toUpperCase();
  if (!/^[A-Z]{2}-[0-9A-Z]+-[1-8]$/.test(c)) return null;
  const pk = o.pk && typeof o.pk === 'object' ? { t: str(o.pk.t, 200), v: str(o.pk.v, 8), r: str(o.pk.r, 300), x: str(o.pk.x, 200) } : null;
  const im = o.im && typeof o.im === 'object' ? { j: !!o.im.j, n: int(o.im.n, 0, 8) ?? 0 } : null;
  return {
    v: 1, s: str(o.s, 40), c, n: str(o.n, 40),
    g: Array.isArray(o.g) ? o.g.slice(0, 6).map((x) => int(x, -2, 2)) : [],
    p: int(o.p, 0, 5),
    k: Array.isArray(o.k) ? o.k.filter((x) => typeof x === 'string').slice(0, 12).map((x) => x.slice(0, 40)) : [],
    u: str(o.u, 120), nd: str(o.nd, 200), i: str(o.i, 300),
    tl: typeof o.tl === 'string' && TOOLS[o.tl] ? o.tl : '', id: cleanIdeas(o.id),
    f: int(o.f, 0, 99) ?? 0, t: typeof o.t === 'number' ? o.t : 0, pk, im,
    ...(okThumb(o.sk) ? { sk: o.sk } : {}), // 아이디어 스케치의 작은 그림(모둠 활동에서 모둠원에게 보여 줌). 긴 코드에는 넣지 않는다
  };
}

/** 저장소 문서를 작게: 가장 최근 보고서 몇 개만 작은 그림을 남긴다 */
export function trimShareThumbs(items, keep = 2) {
  return items.map((it, i) => {
    if (i < keep || !it || !it.share || !it.share.sk) return it;
    const { sk, ...share } = it.share;
    return { ...it, share };
  });
}

/** 올린 뒤 고친 내용이 있는지 보려는 짧은 지문(시각 t는 빼고) */
export function shareSig(o) {
  const { t, ...rest } = o || {};
  const s = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
