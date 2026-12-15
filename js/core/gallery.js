// @ts-check
/**
 * 문제 정의 갤러리 — 순수 로직(저장소와 화면에 의존하지 않음, 테스트 대상)
 *
 * 저장 구조(공유 저장소 기준)
 *   gallery/<내 id>   { v, nick, room, entries: { <문제 코드>: Entry } }   ← 나만 씀(서버 규칙)
 *   reactions/<내 id> { v, r: { "<글쓴이 id>|<문제 코드>": [반응 id…] },
 *                         f: { "<글쓴이 id>|<문제 코드>": { g, w, m, at } } }   ← 나만 씀(서버 규칙)
 * 반응 수와 친구 피드백은 모든 사람의 reactions 문서를 모아 만든다. 그래서 서로 덮어쓰는 일이 없다.
 * 피드백(f)은 '좋은 점 / 바라는 점 / 만약에…' 세 칸 틀로 짧게 남긴다(한 사람이 한 문장에 하나, 고칠 수 있음).
 */
import { povSentence } from './define.js';

export const REACTIONS = [
  { id: 'feel', emoji: '🥺', label: '마음이 쓰여요' },
  { id: 'same', emoji: '🤝', label: '나도 같은 생각' },
  { id: 'idea', emoji: '💡', label: '해결 아이디어가 떠올라요' },
  { id: 'new', emoji: '👀', label: '새로 알게 됐어요' },
  { id: 'fire', emoji: '🔥', label: '꼭 해결하고 싶어요' },
  { id: 'ask', emoji: '❓', label: '더 궁금해요' },
];
const RIDS = REACTIONS.map((r) => r.id);
export const LIMITS = { nick: 12, room: 8, field: 90, pov: 320, fb: 60, fbCount: 40, sk: 14000, skn: 80 };

/** 갤러리에 작게 붙이는 아이디어 스케치: 작은 JPEG 데이터 주소만(다른 형식·큰 그림은 버림) */
export const okThumb = (s) => typeof s === 'string' && s.length <= LIMITS.sk && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);

/** 친구 피드백 틀: 좋은 점 / 바라는 점 / 만약에… */
export const FEEDBACK = [
  { id: 'g', label: '좋은 점', ph: '예: 장면에서 찾은 이유라서 설득력이 있어요' },
  { id: 'w', label: '바라는 점', ph: '예: 누가 겪는 문제인지 조금 더 자세히 쓰면 좋겠어요' },
  { id: 'm', label: '만약에…', ph: '예: 만약 밤에 비가 온다면 어떨까요?' },
];
const FIDS = FEEDBACK.map((x) => x.id);

// 친구를 깎아내리는 말은 받지 않는다(띄어쓰기·기호를 빼고 찾는다). 수업 글에 흔한 말(불이 꺼져요, 식물이 죽어요 등)은 넣지 않았다.
const RUDE = ['시발', '씨발', 'ㅅㅂ', 'ㅆㅂ', '병신', 'ㅂㅅ', '새끼', 'ㅅㄲ', '존나', 'ㅈㄴ', '좆', '지랄', 'ㅈㄹ', '닥쳐', '멍청', '바보', '찐따', '느금'];
const NOT_RUDE = ['시발점', '시발역'];
/** 고운 말이 아니면 true */
export function rudeText(t) {
  let s = String(t || '').toLowerCase().replace(/[\s.,!?~^*_\-·'"()[\]{}]/g, '');
  for (const ok of NOT_RUDE) s = s.split(ok).join('');
  return RUDE.some((w) => s.includes(w));
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** 내 세션(보고서)에서 갤러리에 올릴 항목을 만든다 */
/**
 * @param {{sk?:string, skn?:string}|null} [sketch] 갤러리에 함께 보일 작은 스케치와 그림 설명
 */
export function entryFromSession(scen, persona, define, now = Date.now(), sketch = null) {
  const u = str(define.user, LIMITS.field), nd = str(define.need, LIMITS.field), i = str(define.insight, LIMITS.field);
  return {
    scen: scen.code, u, nd, i,
    pov: povSentence({ user: u, need: nd, insight: i }),
    who: `${persona.age}살 ${persona.jobName}`.slice(0, 40),
    pc: persona.code, at: now, up: now,
    ...skPart(sketch),
  };
}

/** 스케치 칸: 올바른 작은 그림이 있을 때만 { sk, skn } */
function skPart(o) {
  if (!o || !okThumb(o.sk)) return {};
  const skn = str(o.skn, LIMITS.skn);
  return skn ? { sk: o.sk, skn } : { sk: o.sk };
}

/** 글쓰기 전에 확인: 빈칸 없이 세 칸을 채웠는가 */
export function entryProblems(e) {
  const out = [];
  if (!e.u) out.push('누구의 문제인지(사용자)를 적어 주세요.');
  if (!e.nd) out.push('그 사람에게 필요한 것을 적어 주세요.');
  if (!e.i) out.push('왜 그런 필요가 생겼는지 이유를 적어 주세요.');
  return out;
}

/** 저장소에서 읽은 갤러리 문서를 믿지 않고 정리한다(다른 사람이 쓴 데이터) */
export function cleanGalleryDoc(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const entries = {};
  const src = d.entries && typeof d.entries === 'object' ? d.entries : {};
  for (const [code, e] of Object.entries(src)) {
    if (!/^[A-Z]{2}$/.test(code) || !e || typeof e !== 'object') continue;
    const u = str(e.u, LIMITS.field), nd = str(e.nd, LIMITS.field), i = str(e.i, LIMITS.field);
    const pov = povSentence({ user: u, need: nd, insight: i }) || str(e.pov, LIMITS.pov);
    if (!pov) continue;
    entries[code] = { scen: code, u, nd, i, pov, who: str(e.who, 40), pc: str(e.pc, 24), at: num(e.at), up: num(e.up) || num(e.at), ...skPart(e) };
  }
  return { v: 1, nick: str(d.nick, LIMITS.nick), room: str(d.room, LIMITS.room), entries };
}

/** @returns {Record<string, string[]>} */
export function cleanReactionDoc(raw) {
  const r = raw && typeof raw === 'object' && raw.r && typeof raw.r === 'object' ? raw.r : {};
  /** @type {Record<string, string[]>} */
  const out = {};
  for (const [k, v] of Object.entries(r)) {
    if (typeof k !== 'string' || k.length > 300 || !k.includes('|') || !Array.isArray(v)) continue;
    const ids = [...new Set(v.filter((x) => RIDS.includes(x)))];
    if (ids.length) out[k] = ids;
  }
  return out;
}

export const cardKey = (uid, code) => `${uid}|${code}`;

/**
 * 피드백 하나 정리: 칸마다 LIMITS.fb자, 한 칸 이상, 고운 말만. 아니면 null
 * @returns {{g:string, w:string, m:string, at:number}|null}
 */
export function cleanFeedback(o) {
  if (!o || typeof o !== 'object') return null;
  const f = { g: str(o.g, LIMITS.fb), w: str(o.w, LIMITS.fb), m: str(o.m, LIMITS.fb), at: num(o.at) };
  if (!FIDS.some((k) => f[k])) return null;
  if (FIDS.some((k) => rudeText(f[k]))) return null;
  return f;
}

/** 쓰기 전에 확인: 문제가 있으면 안내 문장, 없으면 '' */
export function feedbackProblem(o) {
  const f = { g: str(o?.g, LIMITS.fb), w: str(o?.w, LIMITS.fb), m: str(o?.m, LIMITS.fb) };
  if (!FIDS.some((k) => f[k])) return '세 칸 가운데 한 칸 이상 적어 주세요.';
  if (FIDS.some((k) => rudeText(f[k]))) return '친구가 기분 상하지 않게 고운 말로 다시 써 주세요.';
  return '';
}

/** reactions 문서의 피드백 묶음 정리(최근 것부터 LIMITS.fbCount개) */
export function cleanFeedbackDoc(raw) {
  const src = raw && typeof raw === 'object' && raw.f && typeof raw.f === 'object' ? raw.f : {};
  /** @type {[string, {g:string, w:string, m:string, at:number}][]} */
  const rows = [];
  for (const [k, v] of Object.entries(src)) {
    if (typeof k !== 'string' || k.length > 300 || !k.includes('|')) continue;
    const f = cleanFeedback(v);
    if (f) rows.push([k, f]);
  }
  rows.sort((a, b) => b[1].at - a[1].at);
  /** @type {Record<string, {g:string, w:string, m:string, at:number}>} */
  const out = {};
  for (const [k, f] of rows.slice(0, LIMITS.fbCount)) out[k] = f;
  return out;
}

/** 내 피드백 남기기/고치기(fb가 null이면 지우기) — 내 글에는 남길 수 없다 */
export function setFeedback(map, key, fb, myUid, now = Date.now()) {
  if (key.startsWith(`${myUid}|`)) return map;
  const out = { ...map };
  const f = fb && cleanFeedback({ ...fb, at: now });
  if (f) out[key] = f; else delete out[key];
  return out;
}

/** 반응 켜기/끄기 — 내 글에는 달 수 없다 */
export function toggleReaction(map, key, rid, myUid) {
  if (!RIDS.includes(rid) || key.startsWith(`${myUid}|`)) return map;
  const cur = map[key] || [];
  const next = cur.includes(rid) ? cur.filter((x) => x !== rid) : [...cur, rid];
  const out = { ...map };
  if (next.length) out[key] = next; else delete out[key];
  return out;
}

/**
 * 지워진 글에 남은 내 반응·피드백을 정리(문서가 끝없이 커지지 않게)
 * @template T
 * @param {Record<string, T>} map
 * @param {Set<string>} liveKeys
 */
export function pruneReactions(map, liveKeys) {
  /** @type {Record<string, T>} */
  const out = {};
  for (const [k, v] of Object.entries(map)) if (liveKeys.has(k)) out[k] = v;
  return out;
}

/**
 * 문서들 → 화면에 보일 카드 목록
 * @param {{id:string, data:any}[]} gdocs
 * @param {{id:string, data:any}[]} rdocs
 * @param {string|null} myUid
 * @param {Record<string,string[]>} myReact 내 반응(아직 저장 중이어도 화면에는 바로 반영)
 * @param {Record<string,{g:string,w:string,m:string,at:number}>} [myFb] 내 피드백(마찬가지)
 */
export function buildCards(gdocs, rdocs, myUid, myReact, myFb = {}) {
  const counts = new Map();
  /** @type {Map<string, {from:string, g:string, w:string, m:string, at:number, mine:boolean}[]>} */
  const fbs = new Map();
  const add = (k, ids) => { const c = counts.get(k) || {}; for (const id of ids) c[id] = (c[id] || 0) + 1; counts.set(k, c); };
  const addFb = (k, from, f, mine) => { const l = fbs.get(k) || []; l.push({ from, ...f, mine }); fbs.set(k, l); };
  for (const { id, data } of rdocs) {
    if (id === myUid) continue;
    for (const [k, ids] of Object.entries(cleanReactionDoc(data))) if (!k.startsWith(`${id}|`)) add(k, ids);
    for (const [k, f] of Object.entries(cleanFeedbackDoc(data))) if (!k.startsWith(`${id}|`)) addFb(k, id, f, false);
  }
  for (const [k, ids] of Object.entries(myReact || {})) if (!k.startsWith(`${myUid}|`)) add(k, ids);
  for (const [k, f] of Object.entries(myFb || {})) if (!k.startsWith(`${myUid}|`)) addFb(k, myUid || 'me', f, true);
  const cards = [];
  for (const { id, data } of gdocs) {
    const doc = cleanGalleryDoc(data);
    for (const e of Object.values(doc.entries)) {
      const key = cardKey(id, e.scen);
      const c = counts.get(key) || {};
      const fb = (fbs.get(key) || []).sort((a, b) => a.at - b.at);
      cards.push({ ...e, key, uid: id, nick: doc.nick, room: doc.room, mine: id === myUid, counts: c, total: Object.values(c).reduce((a, b) => a + b, 0), my: (myReact || {})[key] || [], fb, myFb: (myFb || {})[key] || null });
    }
  }
  return cards;
}

/** 거르기·줄 세우기 */
export function viewCards(cards, { scen = 'all', room = 'all', sort = 'new' } = {}) {
  const list = cards.filter((c) => (scen === 'all' || c.scen === scen) && (room === 'all' || c.room === room));
  return list.sort(sort === 'react' ? (a, b) => b.total - a.total || b.at - a.at : (a, b) => b.at - a.at || a.key.localeCompare(b.key));
}

/** 내 문서에 항목 넣기/고치기(처음 올린 시각은 지킨다) */
export function upsertEntry(doc, entry, { nick, room }, now = Date.now()) {
  const base = cleanGalleryDoc(doc);
  const prev = base.entries[entry.scen];
  return {
    v: 1, nick: str(nick, LIMITS.nick), room: str(room, LIMITS.room),
    entries: { ...base.entries, [entry.scen]: { ...entry, pov: povSentence({ user: entry.u, need: entry.nd, insight: entry.i }), at: prev ? prev.at : entry.at || now, up: now } },
  };
}

export function removeEntry(doc, code) {
  const base = cleanGalleryDoc(doc);
  const entries = { ...base.entries };
  delete entries[code];
  return { ...base, entries };
}

/** 공유 코드(모둠 분석) → 이 기기 갤러리용 읽기 전용 문서 */
export function docFromShare(o, scen, persona) {
  if (!o || !scen || !persona) return null;
  const e = entryFromSession(scen, persona, { user: o.u || '', need: o.nd || '', insight: o.i || '' }, num(o.t));
  if (entryProblems(e).length) return null;
  return { v: 1, nick: str(o.n, LIMITS.nick) || '모둠원', room: '', entries: { [scen.code]: e } };
}
