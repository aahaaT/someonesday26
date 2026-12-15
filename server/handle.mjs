// 「29200억 중 하루」 서버 API (경로 /api/*) — 호스팅과 상관없는 Request → Response 함수
//   Firebase: functions/src/index.mjs가 Cloud Functions로 감싸고 Firestore 저장소를 넘긴다.
//   내 컴퓨터: scripts/serve.mjs가 메모리 저장소를 넘긴다.
//
// 로그인 없이 쓰는 학교 수업용이라 다음 세 가지로 지킨다.
//  1) 수업 코드: 반마다 데이터를 나눈다. CLASS_CODES를 정하면 그 코드만 받는다.
//  2) 기기 열쇠: 학생 기기가 처음 저장할 때 만든 비밀 열쇠(token)의 해시만 서버에 둔다.
//     다른 기기는 열쇠가 없어서 남의 문장·반응·진행 기록을 바꿀 수 없다.
//  3) 교사 비밀번호: TEACHER_PASSWORD를 아는 사람만 교사 화면을 보고, 문장을 내리고, 반 데이터를 지운다.
// 설정값은 README의 "Firebase 설정값" 표를 보세요.
import { createHash, timingSafeEqual } from 'node:crypto';
import { aiConfig, callAI } from './ai.mjs';
import { getScenario } from '../data/index.js';
import { personaFromCode } from '../js/core/persona.js';
import { composeDay } from '../js/core/story.js';
import { buildAskPrompt, cleanQuestion, cleanAnswer } from '../js/core/ask.js';
import { cleanGalleryDoc, cleanReactionDoc, cleanFeedbackDoc, removeEntry } from '../js/core/gallery.js';
import { cleanSnapshot, normClass } from '../js/core/progress.js';
import { cleanShare, matchShare, shortCode, SHARE_KEEP, trimShareThumbs } from '../js/core/share.js';

const MAX_BODY = 128 * 1024; // 갤러리 문서에 작은 스케치(한 장 14KB 이하, 문제 7개까지)가 들어갈 수 있어서
const sha = (s) => createHash('sha256').update(String(s)).digest('hex');

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
const fail = (status, error, message) => json(status, { error, message });

function allowedClasses(env) {
  return String(env.CLASS_CODES || '').split(',').map(normClass).filter(Boolean);
}
const okDev = (d) => typeof d === 'string' && /^[a-z0-9]{12,32}$/.test(d);
const okToken = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{24,64}$/.test(t);

function teacherOk(req, env) {
  const want = String(env.TEACHER_PASSWORD || '');
  const got = String(req.headers.get('x-teacher-key') || '');
  if (want.length < 4 || !got) return false;
  return timingSafeEqual(Buffer.from(sha(want), 'hex'), Buffer.from(sha(got), 'hex'));
}

/** 수업 코드 확인 → 정상이면 코드, 아니면 에러 응답 */
function checkClass(raw, env) {
  const cls = normClass(raw);
  if (!cls) return { err: fail(400, 'class', '수업 코드는 영문·숫자·-로 2~24자예요.') };
  const list = allowedClasses(env);
  if (list.length && !list.includes(cls)) return { err: fail(403, 'class', '선생님이 정한 수업 코드가 아니에요. 코드를 다시 확인하세요.') };
  return { cls };
}

/** 기기 열쇠 확인. 처음 보는 기기면 열쇠 해시를 등록한다. */
async function checkOwner(store, cls, dev, token) {
  if (!okDev(dev) || !okToken(token)) return fail(400, 'device', '기기 정보가 올바르지 않아요.');
  const key = `c/${cls}/own/${dev}`;
  const own = await store.get(key, { type: 'json' });
  if (!own) { await store.setJSON(key, { th: sha(token), at: Date.now() }); return null; }
  if (own.th !== sha(token)) return fail(403, 'owner', '다른 기기의 기록은 바꿀 수 없어요.');
  return null;
}

async function listJSON(store, prefix) {
  if (store.listJSON) { // Firestore: 한 번의 검색으로 값까지
    const rows = await store.listJSON(prefix);
    return rows.filter((x) => x.data).map((x) => ({ id: x.key.slice(prefix.length), data: x.data }));
  }
  const { blobs } = await store.list({ prefix });
  const out = await Promise.all(blobs.map(async (b) => ({ id: b.key.slice(prefix.length), data: await store.get(b.key, { type: 'json' }) })));
  return out.filter((x) => x.data);
}

async function readBody(req) {
  const len = +(req.headers.get('content-length') || 0);
  if (len > MAX_BODY) return null;
  const text = await req.text();
  if (text.length > MAX_BODY) return null;
  try { const o = JSON.parse(text || '{}'); return o && typeof o === 'object' ? o : null; } catch { return null; }
}

const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** 반에 올라온 보고서(기기마다 최근 SHARE_KEEP개) 전체 */
async function classShares(store, cls) {
  const docs = await listJSON(store, `c/${cls}/s/`);
  return docs.flatMap(({ data }) => (Array.isArray(data.items) ? data.items : []));
}

// ── 반 목록(교사 화면에서 반을 골라 보려고). 학생 진행이 처음 들어온 수업 코드를 meta/classes 문서에 적어 둔다.
// 함수 인스턴스마다 이미 적은 반을 기억해, 진행을 보낼 때마다 문서를 다시 읽지 않는다.
const CLASS_KEY = 'meta/classes';
const MAX_CLASSES = 60;
/** @type {WeakMap<object, Set<string>>} */
const knownClasses = new WeakMap();
async function readClasses(store) {
  const doc = await store.get(CLASS_KEY, { type: 'json' });
  const list = Array.isArray(doc?.list) ? doc.list : [];
  return list.filter((x) => x && typeof x.cls === 'string' && normClass(x.cls) === x.cls).slice(0, MAX_CLASSES);
}
async function registerClass(store, cls) {
  let seen = knownClasses.get(store);
  if (!seen) knownClasses.set(store, (seen = new Set()));
  if (seen.has(cls)) return;
  const list = await readClasses(store);
  if (!list.some((x) => x.cls === cls) && list.length < MAX_CLASSES) await store.setJSON(CLASS_KEY, { list: [...list, { cls, at: Date.now() }] });
  seen.add(cls);
}
async function forgetClass(store, cls) {
  knownClasses.get(store)?.delete(cls);
  const list = await readClasses(store);
  if (list.some((x) => x.cls === cls)) await store.setJSON(CLASS_KEY, { list: list.filter((x) => x.cls !== cls) });
}
/** 교사가 고를 수 있는 반: 선생님이 정한 코드(CLASS_CODES) + 학생 진행이 들어온 코드 */
async function teacherClasses(store, env) {
  const set = new Set([...allowedClasses(env), ...(await readClasses(store)).map((x) => x.cls)]);
  return [...set].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true })).slice(0, MAX_CLASSES);
}
/** 한 반의 진행 줄(교사 화면) */
async function classRows(store, cls) {
  const [p, g] = await Promise.all([listJSON(store, `c/${cls}/p/`), listJSON(store, `c/${cls}/g/`)]);
  const posted = new Map(g.map(({ id, data }) => [id, Object.keys(cleanGalleryDoc(data).entries).length]));
  return p.map(({ id, data }) => ({ dev: id, cls, ...cleanSnapshot(data), posted: posted.get(id) || 0 }));
}

/**
 * @param {Request} req
 * @param {Record<string,string|undefined>} env
 * @param {import('./store-memory.mjs').KV} store
 */
export async function handle(req, env, store) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  try {
    if (path === '/api/health' && method === 'GET') {
      const ai = aiConfig(env);
      return json(200, { ok: true, ai: ai.ok, provider: ai.ok ? ai.provider : '', classList: allowedClasses(env).length > 0, teacher: String(env.TEACHER_PASSWORD || '').length >= 4 });
    }

    if (path === '/api/shares' && method === 'GET') {
      const { cls, err } = checkClass(url.searchParams.get('class'), env);
      if (err) return err;
      const items = (await classShares(store, cls)).map(({ code, sid, name, at, s, pc }) => ({ code, sid, name, at, s, pc }));
      items.sort((a, b) => (a.sid || '').localeCompare(b.sid || '') || b.at - a.at);
      return json(200, { items });
    }

    if (path === '/api/share' && method === 'GET') {
      const { cls, err } = checkClass(url.searchParams.get('class'), env);
      if (err) return err;
      const it = matchShare(await classShares(store, cls), str(url.searchParams.get('code'), 40));
      if (!it) return fail(404, 'share', '그 공유 코드로 올라온 보고서가 없어요. 코드를 다시 확인하세요.');
      return json(200, { item: { code: it.code, sid: it.sid, name: it.name, at: it.at, share: cleanShare(it.share) } });
    }

    if (path === '/api/gallery' && method === 'GET') {
      const { cls, err } = checkClass(url.searchParams.get('class'), env);
      if (err) return err;
      const [g, r] = await Promise.all([listJSON(store, `c/${cls}/g/`), listJSON(store, `c/${cls}/r/`)]);
      return json(200, {
        docs: g.map(({ id, data }) => ({ id, data: cleanGalleryDoc(data) })),
        reactions: r.map(({ id, data }) => ({ id, data: { r: cleanReactionDoc(data), f: cleanFeedbackDoc(data) } })),
      });
    }

    if (method !== 'POST') return fail(404, 'route', '없는 주소예요.');
    const body = await readBody(req);
    if (!body) return fail(400, 'body', '보낸 내용이 너무 크거나 형식이 맞지 않아요.');

    // 교사: 반 목록, 모든 반 한꺼번에 보기(수업 코드 없이)
    if (path === '/api/teacher' && (body.action === 'classes' || (body.action === 'dashboard' && body.all === true))) {
      if (!teacherOk(req, env)) return fail(401, 'teacher', '교사 비밀번호가 맞지 않거나, 아직 정하지 않았어요.');
      const classes = await teacherClasses(store, env);
      if (body.action === 'classes') return json(200, { classes });
      const rows = (await Promise.all(classes.map((c) => classRows(store, c)))).flat();
      return json(200, { classes, rows, at: Date.now() });
    }

    const { cls, err } = checkClass(body.class, env);
    if (err) return err;

    if (path === '/api/gallery') {
      const bad = await checkOwner(store, cls, body.dev, body.token);
      if (bad) return bad;
      const doc = cleanGalleryDoc(body.doc);
      const key = `c/${cls}/g/${body.dev}`;
      if (Object.keys(doc.entries).length) await store.setJSON(key, doc); else await store.delete(key);
      return json(200, { ok: true, doc });
    }

    if (path === '/api/react') {
      const bad = await checkOwner(store, cls, body.dev, body.token);
      if (bad) return bad;
      const r = cleanReactionDoc({ r: body.r });
      const f = cleanFeedbackDoc({ f: body.f }); // 친구 피드백(좋은 점·바라는 점·만약에), 고운 말만
      for (const m of [r, f]) for (const k of Object.keys(m)) if (k.startsWith(`${body.dev}|`)) delete m[k]; // 내 글에는 반응·피드백 불가
      await store.setJSON(`c/${cls}/r/${body.dev}`, { r, f });
      return json(200, { ok: true });
    }

    if (path === '/api/share') {
      const bad = await checkOwner(store, cls, body.dev, body.token);
      if (bad) return bad;
      const share = cleanShare(body.share);
      const p = share && personaFromCode(share.c, getScenario);
      if (!share || !p || p.scenId !== share.s) return fail(400, 'share', '보고서 내용이 올바르지 않아요.');
      const sid = str(body.sid, 10).replace(/\D/g, '');
      const name = str(body.name, 10).replace(/[^가-힣A-Za-z]/g, '');
      const key = `c/${cls}/s/${body.dev}`;
      const doc = (await store.get(key, { type: 'json' })) || { items: [] };
      const others = (Array.isArray(doc.items) ? doc.items : []).filter((it) => it.pc !== share.c);
      const at = Date.now();
      const code = shortCode({ sid, name }); // '학번 이름' — 같은 학생의 여러 보고서는 가장 최근 것이 먼저 찾아진다
      const items = trimShareThumbs([{ code, sid, name, at, s: share.s, pc: share.c, share }, ...others].slice(0, SHARE_KEEP), 3);
      await store.setJSON(key, { items });
      return json(200, { ok: true, code, at });
    }

    if (path === '/api/progress') {
      const bad = await checkOwner(store, cls, body.dev, body.token);
      if (bad) return bad;
      await store.setJSON(`c/${cls}/p/${body.dev}`, cleanSnapshot(body.snap));
      await registerClass(store, cls);
      return json(200, { ok: true });
    }

    if (path === '/api/ask') {
      const ai = aiConfig(env);
      if (!ai.ok) return fail(503, 'ai-off', 'AI 기능이 아직 설정되지 않았어요. 선생님께 알려 주세요.');
      const bad = await checkOwner(store, cls, body.dev, body.token);
      if (bad) return bad;
      const p = typeof body.code === 'string' ? personaFromCode(body.code, getScenario) : null;
      const q = cleanQuestion(body.question);
      if (!p || q.length < 2) return fail(400, 'ask', '질문을 두 글자 이상 적어 주세요.');
      const day = kstDay();
      const perDev = Math.max(1, +(env.AI_DAILY_LIMIT || 15));
      const perClass = Math.max(1, +(env.AI_CLASS_DAILY_LIMIT || 300));
      const kd = `ask/${day}/${cls}/${body.dev}`, kc = `ask/${day}/${cls}/_class`;
      const [nd, nc] = await Promise.all([store.get(kd, { type: 'json' }), store.get(kc, { type: 'json' })]);
      if ((nd?.n || 0) >= perDev) return fail(429, 'limit', `오늘은 질문을 ${perDev}번까지 할 수 있어요. 내일 다시 해 보세요.`);
      if ((nc?.n || 0) >= perClass) return fail(429, 'limit', '우리 반이 오늘 쓸 수 있는 질문을 모두 썼어요.');
      const scen = getScenario(p.scenId);
      const prompt = buildAskPrompt(scen, p, composeDay(scen, p), q);
      let answer;
      try { answer = cleanAnswer(await callAI(prompt, ai)); } catch (e) {
        console.error(e);
        return fail(502, 'ai', 'AI가 지금 대답하지 못했어요. 잠시 뒤 다시 해 보세요.');
      }
      if (!answer) return fail(502, 'ai', 'AI가 빈 대답을 보냈어요. 질문을 조금 바꿔 다시 해 보세요.');
      await Promise.all([store.setJSON(kd, { n: (nd?.n || 0) + 1 }), store.setJSON(kc, { n: (nc?.n || 0) + 1 })]);
      return json(200, { answer, open: prompt.open, left: perDev - (nd?.n || 0) - 1 });
    }

    if (path === '/api/teacher') {
      if (!teacherOk(req, env)) return fail(401, 'teacher', '교사 비밀번호가 맞지 않거나, 아직 정하지 않았어요.');
      if (body.action === 'dashboard') {
        return json(200, { class: cls, rows: await classRows(store, cls), at: Date.now() });
      }
      if (body.action === 'remove') {
        if (!okDev(body.dev) || !/^[A-Z]{2}$/.test(body.scen || '')) return fail(400, 'remove', '내릴 문장을 찾지 못했어요.');
        const key = `c/${cls}/g/${body.dev}`;
        const cur = await store.get(key, { type: 'json' });
        if (cur) {
          const doc = removeEntry(cur, body.scen);
          if (Object.keys(doc.entries).length) await store.setJSON(key, doc); else await store.delete(key);
        }
        return json(200, { ok: true });
      }
      if (body.action === 'unfb') { // 알맞지 않은 친구 피드백 내리기
        if (!okDev(body.dev) || typeof body.key !== 'string' || body.key.length > 300) return fail(400, 'unfb', '내릴 피드백을 찾지 못했어요.');
        const key = `c/${cls}/r/${body.dev}`;
        const cur = await store.get(key, { type: 'json' });
        if (cur) {
          const f = cleanFeedbackDoc(cur);
          delete f[body.key];
          await store.setJSON(key, { r: cleanReactionDoc(cur), f });
        }
        return json(200, { ok: true });
      }
      if (body.action === 'clear') {
        const { blobs } = await store.list({ prefix: `c/${cls}/` });
        await Promise.all(blobs.map((b) => store.delete(b.key)));
        await forgetClass(store, cls); // 지운 반은 교사 화면의 반 목록에서도 뺀다
        return json(200, { ok: true, removed: blobs.length });
      }
      return fail(400, 'action', '알 수 없는 요청이에요.');
    }

    return fail(404, 'route', '없는 주소예요.');
  } catch (e) {
    console.error(e);
    return fail(500, 'server', '서버에서 문제가 생겼어요. 잠시 뒤 다시 해 보세요.');
  }
}
