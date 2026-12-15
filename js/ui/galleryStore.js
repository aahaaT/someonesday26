// @ts-check
/**
 * 갤러리 저장소 연결
 *  - server  : Firebase에 배포한 주소. /api/gallery 를 10초마다 다시 읽는다(수업 코드별로 반이 나뉨).
 *              기기 열쇠로 내 문서만 쓸 수 있고, 교사 비밀번호로 들어온 교사는 문장을 내릴 수 있다.
 *  - shared  : Claude 아티팩트의 공유 저장소(db). 반 친구들이 같은 갤러리를 본다.
 *              서버 규칙으로 gallery/<id>, reactions/<id>는 본인만 쓸 수 있다(선생님=소유자는 지우기 가능).
 *  - readonly: 공유 갤러리를 볼 수는 있지만 쓸 권한이 없다(보기 전용 공유, 로그인 안 함 등).
 *  - local   : 서버도 Claude 공유 저장소도 없는 곳(제출용 Demo HTML, 파일로 열기), 또는 수업 코드를 아직 넣지 않았을 때.
 *              이 기기에만 저장하고 모둠 공유 코드로 친구 문장을 불러온다.
 */
import { cleanGalleryDoc, cleanReactionDoc, cleanFeedbackDoc, pruneReactions, cardKey } from '../core/gallery.js';
import { health, api, device, normClass, teacherKey } from '../net/api.js';
import { NS, DEMO } from '../core/mode.js';
import { demoReactionDocs } from '../core/demo.js';

const LOCAL_KEY = `${NS}:gallery:v1`;
const T = { connect: 10000, load: 10000, reactDebounce: 600, poll: 10000 };

/** @typedef {{id:string, data:any}} Doc */
const st = {
  mode: /** @type {'connecting'|'server'|'shared'|'readonly'|'local'} */ ('connecting'),
  cls: '', // server 모드의 수업 코드
  needClass: false, // 서버는 있지만 수업 코드를 아직 넣지 않음
  note: '',
  uid: /** @type {string|null} */ (null),
  owner: false,
  loaded: false,
  slow: false,
  gdocs: /** @type {Doc[]} */ ([]),
  rdocs: /** @type {Doc[]} */ ([]),
  myReact: /** @type {Record<string,string[]>} */ ({}),
  myFb: /** @type {Record<string,{g:string,w:string,m:string,at:number}>} */ ({}),
  reactDirty: false, // 내 반응·피드백을 아직 저장하는 중(그동안은 저장소에서 읽은 값으로 덮지 않는다)
};
const listeners = new Set();
let started = false;
let db = null;
let reactTimer = 0;
const chains = new Map(); // 문서마다 쓰기는 한 번에 하나씩

export const state = () => st;
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } } }

// ── 이 기기 저장(local 모드)
function readLocal() {
  try { const o = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
function writeLocal(patch) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify({ ...readLocal(), ...patch })); } catch { /* 저장 불가 */ }
}
function startLocal(note) {
  const o = readLocal();
  st.mode = 'local';
  st.note = DEMO ? '체험판: 예시 친구들(모둠 분석의 예시 모둠원)의 문장과 이모티콘·친구 피드백이 미리 들어 있어요. 내가 남긴 것은 이 기기에만 저장돼요.' : note;
  st.uid = 'me';
  st.owner = false;
  st.gdocs = o.me ? [{ id: 'me', data: o.me }] : [];
  st.rdocs = DEMO ? demoReactionDocs() : [];
  st.myReact = cleanReactionDoc({ r: o.react || {} });
  st.myFb = cleanFeedbackDoc({ f: o.fb || {} });
  st.loaded = true;
  emit();
}

/** 저장소에서 읽은 내 reactions 문서로 내 반응·피드백을 맞춘다(저장 중이 아닐 때만) */
function adoptMine() {
  if (st.reactDirty) return;
  const mine = st.rdocs.find((d) => d.id === st.uid);
  st.myReact = mine ? cleanReactionDoc(mine.data) : {};
  st.myFb = mine ? cleanFeedbackDoc(mine.data) : {};
}

/** Claude 뷰어가 있는지 잠깐 기다려 본다(배포 주소에서는 없다) */
async function findClaude() {
  for (let k = 0; k < 4; k++) {
    const c = /** @type {any} */ (globalThis).claude;
    if (c && typeof c.use === 'function') return c;
    await new Promise((r) => setTimeout(r, 300));
  }
  return null;
}

const withTimeout = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);

/** @param {string} [classCode] 학생이 넣은 수업 코드 */
export async function start(classCode = '') {
  const cls = normClass(classCode);
  if (started && !(st.needClass && cls) && !(st.mode === 'server' && cls && cls !== st.cls)) return;
  started = true;
  const h = await health();
  if (h) {
    if (!cls) {
      st.needClass = true;
      return startLocal('수업 코드를 넣으면 우리 반 친구들과 같은 갤러리를 볼 수 있어요. 지금은 이 기기에만 저장해요.');
    }
    return startServer(cls);
  }
  if (DEMO) return startLocal('');
  const c = await findClaude();
  if (!c) return startLocal('이 주소에서는 공유 갤러리를 쓸 수 없어서, 이 기기에만 저장해요. 모둠 분석에 친구들의 공유 코드를 넣으면 그 문장도 여기에 보여요.');
  const [dbNs, user] = await Promise.all([withTimeout(c.use('db'), T.connect), withTimeout(c.use('user'), T.connect)]);
  if (!dbNs) return startLocal('Claude에 로그인한 상태에서 이 앱을 열면 반 친구들과 같은 갤러리를 볼 수 있어요. 지금은 이 기기에만 저장해요.');
  db = dbNs;
  let uid = null, canWrite = null, owner = false;
  try { uid = user ? await user.id() : null; } catch { uid = null; }
  try { canWrite = user ? await user.can('data.write') : null; } catch { canWrite = null; }
  try { owner = user ? !!(await user.isOwner()) : false; } catch { owner = false; }
  st.uid = uid;
  st.owner = owner;
  if (!uid || canWrite === false) readonly();
  else { st.mode = 'shared'; st.note = ''; }
  subscribe();
  emit();
}

// ── 서버(server 모드)
let pollTimer = 0;
async function startServer(cls) {
  st.mode = 'server';
  st.cls = cls;
  st.needClass = false;
  st.note = '';
  st.uid = device().dev;
  st.owner = !!teacherKey.get();
  st.loaded = false;
  st.gdocs = []; st.rdocs = []; st.myReact = {}; st.myFb = {}; st.reactDirty = false;
  emit();
  await pull();
  clearInterval(pollTimer);
  pollTimer = window.setInterval(() => { if (!document.hidden) pull(); }, T.poll);
}
async function pull() {
  if (st.mode !== 'server') return;
  const cls = st.cls;
  const res = await api.gallery(cls);
  if (st.cls !== cls) return;
  if (res.error) { st.note = res.message; st.loaded = true; emit(); return; }
  st.note = '';
  st.gdocs = res.docs || [];
  st.rdocs = res.reactions || [];
  adoptMine();
  st.loaded = true;
  emit();
}

function readonly() {
  st.mode = 'readonly';
  st.note = '이 갤러리는 볼 수만 있어요. 문장을 올리고 이모티콘을 달려면 선생님께 이 앱의 참여(Contributor) 권한을 받아 Claude에 로그인한 상태로 여세요.';
}

function subscribe() {
  const timer = setTimeout(() => { if (!st.loaded) { st.slow = true; emit(); } }, T.load);
  const done = () => { clearTimeout(timer); st.slow = false; };
  const fail = (e) => {
    done();
    st.loaded = true;
    st.note = e?.code === 'revoked' ? '갤러리에 더 이상 접근할 수 없어요.' : '갤러리를 불러오지 못했어요. 잠시 뒤 새로고침해 보세요.';
    emit();
  };
  db.collection('gallery').onSnapshot((snap) => {
    st.gdocs = snap.docs.filter((d) => d.exists).map((d) => ({ id: d.id, data: d.data() }));
    if (!snap.metadata.fromCache) { st.loaded = true; done(); }
    emit();
  }, fail);
  db.collection('reactions').onSnapshot((snap) => {
    st.rdocs = snap.docs.filter((d) => d.exists).map((d) => ({ id: d.id, data: d.data() }));
    adoptMine();
    emit();
  }, fail);
}

/** 문서 하나에 대한 쓰기를 차례로(같은 문서 동시 쓰기 금지). unavailable은 한 번만 다시 시도 */
function queueWrite(path, fn) {
  const prev = chains.get(path) || Promise.resolve();
  const run = prev.catch(() => {}).then(async () => {
    try { return await fn(); } catch (e) {
      if (e?.code === 'unavailable') { await new Promise((r) => setTimeout(r, 500 + Math.random() * 900)); return fn(); }
      throw e;
    }
  });
  chains.set(path, run);
  return run;
}

/** 쓰기 실패를 사람이 읽을 말로 */
function explain(e) {
  if (e?.code === 'invalid_argument' || e?.code === 'not_granted') { readonly(); emit(); return '이 계정으로는 갤러리에 쓸 수 없어요. 선생님께 참여 권한을 요청하세요.'; }
  if (e?.code === 'quota_exceeded') return '갤러리 저장 공간이 가득 찼어요. 선생님께 알려 주세요.';
  if (e?.code === 'revoked') return '갤러리에 더 이상 접근할 수 없어요.';
  return '저장하지 못했어요. 인터넷 연결을 확인하고 다시 해 보세요.';
}

/**
 * Claude 공유 저장소(db) 연결을 기다려 돌려준다(보고서 공유가 같은 저장소를 쓴다). 없으면 null.
 * 서버(Firebase)가 있는 주소에서는 부르지 않는다.
 */
export async function sharedDb() {
  start('');
  if (st.mode === 'connecting') {
    await new Promise((res) => {
      const t = setTimeout(() => { off(); res(null); }, T.connect + 2000);
      const off = onChange(() => { if (st.mode !== 'connecting') { clearTimeout(t); off(); res(null); } });
    });
  }
  return st.mode === 'shared' && db && st.uid ? { db, uid: st.uid } : null;
}

export const myDoc = () => (st.gdocs.find((d) => d.id === st.uid) || { data: null }).data;
export const canWrite = () => st.mode === 'shared' || st.mode === 'local' || st.mode === 'server';

/** 내 갤러리 문서 전체 저장. 성공하면 null, 실패하면 안내 문장 */
export async function saveMine(doc) {
  if (!canWrite()) return '지금은 갤러리에 쓸 수 없어요.';
  const clean = cleanGalleryDoc(doc);
  if (st.mode === 'local') {
    writeLocal({ me: clean });
    st.gdocs = [{ id: 'me', data: clean }, ...st.gdocs.filter((d) => d.id !== 'me')];
    emit();
    return null;
  }
  if (st.mode === 'server') {
    const res = await api.saveGallery(st.cls, clean);
    if (res.error) return res.message;
    const has = Object.keys(clean.entries).length;
    st.gdocs = [...(has ? [{ id: st.uid || '', data: clean }] : []), ...st.gdocs.filter((d) => d.id !== st.uid)];
    emit();
    return null;
  }
  try {
    const path = `gallery/${st.uid}`;
    if (Object.keys(clean.entries).length) await queueWrite(path, () => db.doc(path).set(clean));
    else await queueWrite(path, () => db.doc(path).delete());
    return null;
  } catch (e) { return explain(e); }
}

/** 선생님(소유자)만: 다른 사람 문장 내리기 */
export async function moderateRemove(uid, code) {
  if (st.mode === 'server') {
    const key = teacherKey.get();
    if (!key) return '교사 화면에서 비밀번호를 넣은 뒤에 문장을 내릴 수 있어요.';
    const res = await api.teacher(st.cls, key, 'remove', { dev: uid, scen: code });
    if (res.error) return res.message;
    await pull();
    return null;
  }
  if (!st.owner || st.mode !== 'shared') return '선생님(앱 소유자)만 문장을 내릴 수 있어요.';
  const cur = st.gdocs.find((d) => d.id === uid);
  if (!cur) return null;
  const doc = cleanGalleryDoc(cur.data);
  delete doc.entries[code];
  try {
    const path = `gallery/${uid}`;
    if (Object.keys(doc.entries).length) await queueWrite(path, () => db.doc(path).set(doc));
    else await queueWrite(path, () => db.doc(path).delete());
    return null;
  } catch (e) { return explain(e); }
}

/** 반응은 바로 화면에 반영하고, 잠깐 모았다가 한 번에 저장 */
export function setMyReact(map, onError) {
  st.myReact = map;
  saveMyReactions(onError);
}

/** 친구 피드백(내가 남긴 것)도 반응과 같은 내 문서에 저장 */
export function setMyFeedback(map, onError) {
  st.myFb = map;
  saveMyReactions(onError);
}

/** @param {(msg:string)=>void} [onError] */
function saveMyReactions(onError) {
  st.reactDirty = true;
  emit();
  clearTimeout(reactTimer);
  reactTimer = window.setTimeout(async () => {
    const live = new Set(st.gdocs.flatMap((d) => Object.keys(cleanGalleryDoc(d.data).entries).map((code) => cardKey(d.id, code))));
    const r = st.loaded ? pruneReactions(st.myReact, live) : st.myReact;
    const f = st.loaded ? pruneReactions(st.myFb, live) : st.myFb;
    if (st.mode === 'local') {
      writeLocal({ react: st.myReact, fb: st.myFb });
      st.reactDirty = false;
      return;
    }
    if (st.mode === 'server') {
      const res = await api.react(st.cls, r, f);
      st.reactDirty = false;
      if (res.error) { onError?.(res.message); emit(); }
      return;
    }
    if (st.mode !== 'shared') return;
    try {
      const path = `reactions/${st.uid}`;
      await queueWrite(path, () => db.doc(path).set({ v: 1, r, f }));
      st.reactDirty = false;
    } catch (e) { onError?.(explain(e)); st.reactDirty = false; emit(); }
  }, T.reactDebounce);
}

/** 선생님만: 알맞지 않은 피드백 내리기(from = 피드백을 쓴 사람, key = 카드) */
export async function moderateFeedback(from, key) {
  if (st.mode === 'server') {
    const tk = teacherKey.get();
    if (!tk) return '교사 화면에서 비밀번호를 넣은 뒤에 피드백을 내릴 수 있어요.';
    const res = await api.teacher(st.cls, tk, 'unfb', { dev: from, key });
    if (res.error) return res.message;
    await pull();
    return null;
  }
  if (!st.owner || st.mode !== 'shared') return '선생님(앱 소유자)만 피드백을 내릴 수 있어요.';
  const cur = st.rdocs.find((d) => d.id === from);
  if (!cur) return null;
  const f = cleanFeedbackDoc(cur.data);
  delete f[key];
  try {
    const path = `reactions/${from}`;
    await queueWrite(path, () => db.doc(path).set({ v: 1, r: cleanReactionDoc(cur.data), f }));
    return null;
  } catch (e) { return explain(e); }
}

/** 이 기기 모드에서 모둠 공유 코드로 만든 문서를 갤러리에 함께 보여 준다 */
export function setGuests(docs) {
  if (st.mode !== 'local') return;
  const me = st.gdocs.find((d) => d.id === 'me');
  st.gdocs = [...(me ? [me] : []), ...docs];
}

/** 테스트·처음 상태로 되돌리기용 */
export function clearLocal() {
  try { localStorage.removeItem(LOCAL_KEY); } catch { /* noop */ }
}
