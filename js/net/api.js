// @ts-check
/**
 * 서버(Firebase Cloud Functions /api/*)와 이야기하는 곳
 *  - 서버가 없으면(파일로 열기, 미리보기 등) health()가 null → 앱은 이 기기 모드로 동작
 *  - 기기 열쇠: 이 기기에서 처음 만든 무작위 id + 비밀 열쇠. 서버는 열쇠의 해시만 보관해서
 *    다른 기기가 내 갤러리 문장·반응·진행 기록을 바꿀 수 없다.
 */
const DEV_KEY = 'someones-day:device';
const TEACHER_KEY = 'someones-day:teacher';

function rand(n, abc) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => abc[x % abc.length]).join('');
}

/** @returns {{dev:string, token:string}} */
export function device() {
  try {
    const o = JSON.parse(localStorage.getItem(DEV_KEY) || 'null');
    if (o && /^[a-z0-9]{12,32}$/.test(o.dev) && /^[A-Za-z0-9_-]{24,64}$/.test(o.token)) return o;
  } catch { /* 새로 만든다 */ }
  const o = { dev: rand(16, 'abcdefghijklmnopqrstuvwxyz0123456789'), token: rand(40, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-') };
  try { localStorage.setItem(DEV_KEY, JSON.stringify(o)); } catch { /* 저장 불가: 이번 방문 동안만 */ }
  return o;
}

export { normClass } from '../core/progress.js';
import { DEMO } from '../core/mode.js';

/** @type {Promise<null|{ok:boolean, ai:boolean, provider:string, classList:boolean, teacher:boolean}>|null} */
let healthP = null;
/** 서버가 있는지 한 번만 확인(3초 안에 답이 없으면 없는 것으로) */
export function health() {
  if (healthP) return healthP;
  // 서버가 있을 수 있는 곳에서만 묻는다: 배포용 빌드가 넣은 표시(meta sd-api) 또는 내 컴퓨터 개발 서버.
  // (Claude 미리보기·GitHub Pages·파일로 열기에서는 묻지 않아 404 오류가 생기지 않는다)
  // 체험판은 서버를 쓰지 않는다(예시 데이터만, 이 기기에 저장)
  const marked = !!document.querySelector('meta[name="sd-api"]');
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (DEMO || location.protocol === 'file:' || (!marked && !local)) return (healthP = Promise.resolve(null));
  healthP = fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(3000) })
    .then((r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? r.json() : null))
    .then((j) => (j && j.ok ? j : null))
    .catch(() => null);
  return healthP;
}

/** 오류는 { error, message } 모양으로 돌려준다 */
async function call(method, path, body, headers = {}) {
  try {
    const r = await fetch(path, {
      method, cache: 'no-store',
      headers: body ? { 'content-type': 'application/json', ...headers } : headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { error: j.error || 'http', message: j.message || '서버와 연결하지 못했어요.' };
  } catch {
    return { error: 'network', message: '인터넷 연결을 확인하고 다시 해 보세요.' };
  }
}

const withDev = (cls, extra) => ({ class: cls, ...device(), ...extra });

export const api = {
  gallery: (cls) => call('GET', `/api/gallery?class=${encodeURIComponent(cls)}`),
  saveGallery: (cls, doc) => call('POST', '/api/gallery', withDev(cls, { doc })),
  react: (cls, r, f = {}) => call('POST', '/api/react', withDev(cls, { r, f })),
  progress: (cls, snap) => call('POST', '/api/progress', withDev(cls, { snap })),
  ask: (cls, code, question) => call('POST', '/api/ask', withDev(cls, { code, question })),
  /** 보고서를 올리고 짧은 공유 코드를 받는다 → { code, at } */
  shareUpload: (cls, share, who) => call('POST', '/api/share', withDev(cls, { share, sid: who.sid, name: who.name })),
  /** 우리 반에 올라온 보고서 목록(요약) → { items:[{code,sid,name,at,s,pc}] } */
  shares: (cls) => call('GET', `/api/shares?class=${encodeURIComponent(cls)}`),
  /** 공유 코드(또는 학번)로 보고서 하나 → { item:{code,sid,name,at,share} } */
  share: (cls, code) => call('GET', `/api/share?class=${encodeURIComponent(cls)}&code=${encodeURIComponent(code)}`),
  teacher: (cls, key, action, extra = {}) => call('POST', '/api/teacher', { class: cls, action, ...extra }, { 'x-teacher-key': key }),
};

/** 교사 비밀번호는 이 탭이 열려 있는 동안만 기억(sessionStorage) */
export const teacherKey = {
  get: () => { try { return sessionStorage.getItem(TEACHER_KEY) || ''; } catch { return ''; } },
  set: (v) => { try { v ? sessionStorage.setItem(TEACHER_KEY, v) : sessionStorage.removeItem(TEACHER_KEY); } catch { /* noop */ } },
};
