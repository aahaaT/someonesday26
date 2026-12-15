// @ts-check
/** 앱 상태 + 브라우저 저장(이어하기). 저장이 막힌 환경에서도 앱은 그대로 동작한다. */
import { NS } from './mode.js';
const KEY = `${NS}:v1`; // 체험판은 someones-day:demo:v1
/** 인물 구성(문제별 직업 목록)의 판. 직업이 바뀌면 같은 인물 코드가 다른 사람이 되므로, 판이 다르면 예전 탐험 기록을 정리한다 */
export const CAST_V = 3;

export function newSession() {
  return {
    page: 0,
    guesses: [null, null, null, null, null, null],
    revealed: [false, false, false, false, false, false],
    found: /** @type {Record<string, boolean>} */ ({}),
    problem: /** @type {number|null} */ (null),
    // empathy·hmw·qs는 예전 버전 기록을 위해 남겨 둔 칸(지금 화면에서는 쓰지 않음)
    define: { user: '', need: '', insight: '', hmw: '', empathy: { says: '', thinks: '', does: '', feels: '' }, clues: /** @type {string[]} */ ([]), qs: /** @type {number[]} */ ([]), solWarn: 0,
      tool: '', ideas: /** @type {{t:string, g:string, c:string[]}[]} */ ([]), sketch: false },
    parkReview: { verdict: '', reason: '', revised: '' }, // 보고서에서 처음 떠오른 아이디어 다시 보기
    impNote: '', // 첫인상과 실제가 어떻게 달랐는지
    asks: /** @type {{q:string, a:string, open:boolean, at:number}[]} */ ([]), // 인물에게 직접 묻기(AI)
    startedAt: Date.now(),
  };
}

export function initialState() {
  return {
    v: 1,
    castV: CAST_V,
    view: 'start',
    student: '',
    scenId: /** @type {string|null} */ (null),
    seed: 0,
    spinNo: 0,
    landed: /** @type {number|null} */ (null),
    cur: /** @type {string|null} */ (null),
    sessions: /** @type {Record<string, ReturnType<typeof newSession>>} */ ({}),
    muted: false,
    teamCodes: '',
    nick: '', // 갤러리에 보일 이름
    room: '', // 갤러리 반(선택)
    seen: /** @type {Record<string, string[]>} */ ({}), // 시나리오별로 룰렛에 이미 나온 직업 id
    classCode: '', // 수업 코드(서버 모드에서 반 갤러리·교사 화면·AI·짧은 공유 코드)
    park: /** @type {Record<string, {text:string, none:boolean, at:number}>} */ ({}), // 떠오른 아이디어(문제별, 문제 페이지에서 적음)
    felt: /** @type {Record<string, {at:number, result:any}>} */ ({}), // 몸으로 느끼기 완료(문제별)
    autoPosted: /** @type {Record<string, number>} */ ({}), // 보고서를 만들어 갤러리에 저절로 올린 인물(한 번만)
    teamWork: /** @type {any} */ (null), // 모둠 활동(모둠 POV 합의 → 아이디어 재구성 → 선정·구체화). 모둠 대표 기기에 둔다
    imps: /** @type {Record<string, {job:string, firstName?:string, tries?:number, wrong?:string[], jobOk:boolean, at:number}>} */ ({}), // 실루엣만 보고 직업 맞히기(인물별): 첫 짐작 + 몇 번째에 맞혔는지
    shares: /** @type {Record<string, {code:string, at:number, sig:string}>} */ ({}), // 서버에 올린 보고서의 짧은 공유 코드(인물별)
    teamCache: /** @type {Record<string, any>} */ ({}), // 모둠 분석에서 짧은 코드로 불러온 보고서
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.v !== 1) return null;
    if (s.castV !== CAST_V) return keepAfterCastChange(s);
    // 예전 버전에서 저장한 탐험에도 새 칸(떠오른 아이디어 다시 보기, AI 질문 등)을 채워 넣는다
    const blank = newSession();
    const sessions = Object.fromEntries(Object.entries(s.sessions || {}).map(([k, v]) => [k, { ...blank, ...v, define: { ...blank.define, ...(v && v.define) } }]));
    return { ...initialState(), ...s, sessions };
  } catch {
    return null;
  }
}

/**
 * 인물 구성이 바뀐 뒤 처음 열 때: 이름·수업 코드·떠오른 아이디어·몸으로 느끼기처럼 인물과 상관없는 것만 남긴다.
 * 만난 사람·첫인상·공유 코드·모둠원 목록은 예전 인물 코드에 묶여 있어 지운다.
 */
function keepAfterCastChange(s) {
  const had = Object.keys(s.sessions || {}).length > 0;
  const keep = ['student', 'classCode', 'nick', 'room', 'muted', 'park', 'felt', 'scenId', 'seed'];
  const base = initialState();
  for (const k of keep) if (s[k] !== undefined) base[k] = s[k];
  return { ...base, castReset: had };
}

/**
 * 학번·이름 나누기: "30215 김하늘" → { sid: '30215', name: '김하늘' }
 * @param {string} student
 */
export function whoParts(student) {
  const s = String(student || '').trim();
  const m = s.match(/^(\d*)\s*(.*)$/) || ['', '', ''];
  return { sid: m[1] || '', name: (m[2] || '').replace(/\s+/g, ' ').trim() };
}
/** 학번(숫자 3~10자리)과 이름(2자 이상)을 모두 적었는가 — 적어야 문제를 고를 수 있다 */
export function whoOk(student) {
  const { sid, name } = whoParts(student);
  return /^\d{3,10}$/.test(sid) && name.replace(/\s/g, '').length >= 2;
}

/** 이 문제에서 가장 최근에 만난 사람의 인물 코드(없으면 null) */
export function latestSession(state, scen) {
  if (!scen) return null;
  const mine = Object.entries(state.sessions || {}).filter(([code]) => code.startsWith(`${scen.code}-`));
  mine.sort((a, b) => (b[1].startedAt || 0) - (a[1].startedAt || 0));
  return mine.length ? mine[0][0] : null;
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장 불가 환경 */ }
}

export function clear() {
  try { localStorage.removeItem(KEY); } catch { /* noop */ }
}
