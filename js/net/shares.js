// @ts-check
/**
 * 보고서 공유 저장소 — 짧은 공유 코드 '학번 이름'으로 모둠원의 보고서를 찾는다.
 *  - server : Firebase 배포 주소(/api/share, /api/shares). 수업 코드별로 나뉜다.
 *  - shared : Claude 아티팩트의 공유 저장소(db) shares/<내 id>. 미리보기에서 반 친구들과 함께 쓴다.
 *  - 둘 다 없으면 null → 긴 코드(SD1.…)를 쓴다(제출용 Demo HTML, 파일로 열기).
 * 다른 사람이 올린 내용은 믿지 않고 cleanShare로 정리한다.
 */
import { health, api, normClass } from './api.js';
import { cleanShare, matchShare, shortCode, SHARE_KEEP, trimShareThumbs } from '../core/share.js';
import { sharedDb } from '../ui/galleryStore.js';

/** @typedef {{kind:'server', cls:string} | {kind:'needClass'} | {kind:'shared', db:any, uid:string}} Backend */

/** @param {string} classCode @returns {Promise<Backend|null>} */
export async function backend(classCode) {
  if (await health()) {
    const cls = normClass(classCode);
    return cls ? { kind: 'server', cls } : { kind: 'needClass' };
  }
  const c = await sharedDb();
  return c ? { kind: 'shared', db: c.db, uid: c.uid } : null;
}

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
/** 공유 저장소에서 읽은 항목 정리 */
function cleanItem(it) {
  if (!it || typeof it !== 'object') return null;
  const share = cleanShare(it.share);
  if (!share) return null;
  const sid = str(it.sid, 10).replace(/\D/g, ''), name = str(it.name, 10).replace(/[^가-힣A-Za-z]/g, '');
  return { code: shortCode({ sid, name }), sid, name, at: typeof it.at === 'number' ? it.at : 0, s: share.s, pc: share.c, share };
}

async function sharedItems(db) {
  const snap = await db.collection('shares').get();
  return snap.docs.filter((d) => d.exists).flatMap((d) => { const o = d.data(); return Array.isArray(o?.items) ? o.items : []; }).map(cleanItem).filter(Boolean);
}

/**
 * 내 보고서 올리기(같은 인물은 바뀐 내용으로 교체). 코드는 '학번 이름'
 * @param {Backend} b
 * @returns {Promise<{ok?:boolean, code?:string, at?:number, error?:string, message?:string}>}
 */
export async function upload(b, share, who) {
  if (b.kind === 'server') return api.shareUpload(b.cls, share, who);
  if (b.kind !== 'shared') return { error: 'share', message: '수업 코드를 넣어야 공유할 수 있어요.' };
  const clean = cleanShare(share);
  if (!clean) return { error: 'share', message: '보고서 내용이 올바르지 않아요.' };
  const at = Date.now();
  const sid = String(who.sid || ''), name = String(who.name || '');
  const path = `shares/${b.uid}`;
  try {
    const snap = await b.db.doc(path).get();
    const old = snap.exists && Array.isArray(snap.data()?.items) ? snap.data().items : [];
    const items = trimShareThumbs([{ code: shortCode({ sid, name }), sid, name, at, s: clean.s, pc: clean.c, share: clean }, ...old.filter((it) => it && it.pc !== clean.c)].slice(0, SHARE_KEEP));
    await b.db.doc(path).set({ items });
    return { ok: true, code: shortCode({ sid, name }), at };
  } catch (e) {
    return { error: 'share', message: e?.code === 'not_granted' || e?.code === 'invalid_argument' ? '이 계정으로는 공유할 수 없어요. 선생님께 참여 권한을 요청하세요.' : '공유하지 못했어요. 인터넷 연결을 확인하고 다시 해 보세요.' };
  }
}

/** 코드·학번·이름으로 찾기 @param {Backend} b @param {string} input */
export async function find(b, input) {
  if (b.kind === 'server') return api.share(b.cls, input);
  if (b.kind !== 'shared') return { error: 'share' };
  try {
    const it = matchShare(await sharedItems(b.db), input);
    return it ? { item: it } : { error: 'share', message: '그 공유 코드로 올라온 보고서가 없어요.' };
  } catch { return { error: 'net' }; }
}

/** 우리 반에 올라온 보고서 목록(내용은 빼고) @param {Backend} b */
export async function list(b) {
  if (b.kind === 'server') return api.shares(b.cls);
  if (b.kind !== 'shared') return { items: [] };
  try {
    const items = (await sharedItems(b.db)).map(({ code, sid, name, at, s, pc }) => ({ code, sid, name, at, s, pc }));
    items.sort((a, c) => (a.sid || '').localeCompare(c.sid || '') || c.at - a.at);
    return { items };
  } catch { return { items: [] }; }
}
