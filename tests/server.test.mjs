// 서버 API 테스트 — Firebase Cloud Functions와 같은 코드를 메모리 저장소 + 가짜 AI로 실행
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
const { handle } = await import('../server/handle.mjs');
const { resetMemoryStore, sharedMemoryStore } = await import('../server/store-memory.mjs');
const { firestoreStore } = await import('../server/store-firestore.mjs');
const { aiConfig } = await import('../server/ai.mjs');
const { SCENARIOS } = await import('../data/index.js');
const { generateCast } = await import('../js/core/persona.js');

const ENV = { TEACHER_PASSWORD: 'pass1234', AI_PROVIDER: 'mock' };
const A = { dev: 'aaaaaaaaaaaa1', token: 'A'.repeat(32) };
const B = { dev: 'bbbbbbbbbbbb2', token: 'B'.repeat(32) };
const get = (path, env = ENV) => handle(new Request(`http://x${path}`), env, sharedMemoryStore()).then(async (r) => ({ status: r.status, body: await r.json() }));
const post = (path, body, env = ENV, headers = {}) => handle(new Request(`http://x${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), env, sharedMemoryStore()).then(async (r) => ({ status: r.status, body: await r.json() }));
const entry = { scen: 'LA', u: '농부', nd: '비가 와도 마르는 것', i: '소나기가 잦기', who: '41살 농부', pc: 'LA-2K7Q3MZ-1', at: 1, up: 1 };

beforeEach(() => resetMemoryStore());

test('health: AI·교사 설정 상태를 알려 준다(키는 노출하지 않음)', async () => {
  const r = await get('/api/health');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, ai: true, provider: 'mock', classList: false, teacher: true });
  const off = await get('/api/health', {});
  assert.equal(off.body.ai, false); assert.equal(off.body.teacher, false);
  assert.ok(!JSON.stringify(await get('/api/health', { ...ENV, AI_PROVIDER: 'openai', AI_API_KEY: 'sk-secret' })).includes('sk-secret'));
});

test('AI 설정: 키 모양으로 제공사를 짐작하고 기본 모델을 고른다', () => {
  assert.equal(aiConfig({ AI_API_KEY: 'sk-ant-x' }).provider, 'anthropic');
  assert.equal(aiConfig({ AI_API_KEY: 'AIzaXX' }).provider, 'gemini');
  assert.equal(aiConfig({ AI_API_KEY: 'sk-proj-x' }).provider, 'openai');
  assert.equal(aiConfig({ AI_API_KEY: 'sk-x', AI_MODEL: 'my-model' }).model, 'my-model');
  assert.equal(aiConfig({}).ok, false);
  assert.equal(aiConfig({ AI_API_KEY: 'none' }).ok, false, 'none이면 AI 끔(비밀값은 꼭 있어야 해서)');
});

test('갤러리: 내 문서만 쓸 수 있고, 다른 기기는 바꿀 수 없다', async () => {
  let r = await post('/api/gallery', { class: '3-2', ...A, doc: { nick: '에이미', entries: { LA: entry } } });
  assert.equal(r.status, 200);
  // B가 A의 기기 id로 쓰려 하면 거절
  r = await post('/api/gallery', { class: '3-2', dev: A.dev, token: B.token, doc: { nick: '해커', entries: { LA: { ...entry, nd: '바꿈' } } } });
  assert.equal(r.status, 403);
  r = await get('/api/gallery?class=3-2');
  assert.equal(r.body.docs.length, 1);
  assert.equal(r.body.docs[0].data.nick, '에이미');
  assert.equal(r.body.docs[0].data.entries.LA.nd, '비가 와도 마르는 것');
  assert.ok(!JSON.stringify(r.body).includes(A.token), '열쇠는 내보내지 않음');
  // 다른 반에서는 보이지 않음
  assert.equal((await get('/api/gallery?class=3-3')).body.docs.length, 0);
  // 내 글을 모두 내리면 문서가 사라짐
  await post('/api/gallery', { class: '3-2', ...A, doc: { nick: '에이미', entries: {} } });
  assert.equal((await get('/api/gallery?class=3-2')).body.docs.length, 0);
});

test('반응: 사람마다 따로 저장하고, 내 글에 단 반응은 버린다', async () => {
  await post('/api/gallery', { class: '3-2', ...A, doc: { nick: 'A', entries: { LA: entry } } });
  await post('/api/react', { class: '3-2', ...B, r: { [`${A.dev}|LA`]: ['feel', 'idea', 'nope'], [`${B.dev}|LA`]: ['fire'] } });
  await post('/api/react', { class: '3-2', ...A, r: { [`${A.dev}|LA`]: ['feel'] } });
  const r = await get('/api/gallery?class=3-2');
  const byId = Object.fromEntries(r.body.reactions.map((x) => [x.id, x.data.r]));
  assert.deepEqual(byId[B.dev], { [`${A.dev}|LA`]: ['feel', 'idea'] });
  assert.deepEqual(byId[A.dev], {});
});

test('수업 코드: 형식 검사와 CLASS_CODES 목록', async () => {
  assert.equal((await get('/api/gallery?class=!!')).status, 400);
  const env = { ...ENV, CLASS_CODES: '3-1, 3-2' };
  assert.equal((await get('/api/gallery?class=3-9', env)).status, 403);
  assert.equal((await get('/api/gallery?class=3-1', env)).status, 200);
});

test('진행 기록 → 교사 화면(비밀번호 필요), 문장 내리기, 반 데이터 지우기', async () => {
  await post('/api/progress', { class: '3-2', ...A, snap: { name: '30101 가', step: 4, scen: 'LA', problem: 2, ideas: 2, tool: 'force', cond2: true, imp: { job: false, tries: 2 }, solWarn: 2 } });
  await post('/api/progress', { class: '3-2', ...B, snap: { name: '30102 나', step: 1 } });
  await post('/api/gallery', { class: '3-2', ...A, doc: { nick: 'A', entries: { LA: entry } } });
  assert.equal((await post('/api/teacher', { class: '3-2', action: 'dashboard' })).status, 401);
  assert.equal((await post('/api/teacher', { class: '3-2', action: 'dashboard' }, ENV, { 'x-teacher-key': 'wrong' })).status, 401);
  assert.equal((await post('/api/teacher', { class: '3-2', action: 'dashboard' }, {}, { 'x-teacher-key': '' })).status, 401, '비밀번호를 안 정했으면 열리지 않음');
  const T = { 'x-teacher-key': 'pass1234' };
  let r = await post('/api/teacher', { class: '3-2', action: 'dashboard' }, ENV, T);
  assert.equal(r.status, 200);
  assert.equal(r.body.rows.length, 2);
  const a = r.body.rows.find((x) => x.dev === A.dev);
  assert.equal(a.name, '30101 가'); assert.equal(a.posted, 1); assert.deepEqual(a.imp, { job: false, tries: 2 });
  r = await post('/api/teacher', { class: '3-2', action: 'remove', dev: A.dev, scen: 'LA' }, ENV, T);
  assert.equal(r.status, 200);
  assert.equal((await get('/api/gallery?class=3-2')).body.docs.length, 0);
  r = await post('/api/teacher', { class: '3-2', action: 'clear' }, ENV, T);
  assert.ok(r.body.removed >= 4);
  assert.equal((await post('/api/teacher', { class: '3-2', action: 'dashboard' }, ENV, T)).body.rows.length, 0);
});

test('교사 화면 반 고르기: 진행이 들어온 반과 정해 둔 반 목록, 모든 반 한꺼번에, 지운 반은 목록에서 빠짐', async () => {
  const T = { 'x-teacher-key': 'pass1234' };
  await post('/api/progress', { class: '3-2', ...A, snap: { name: '30201 가', step: 3, scen: 'MN' } });
  await post('/api/progress', { class: '3-10', ...B, snap: { name: '31001 나', step: 1, scen: 'LA' } });
  await post('/api/progress', { class: '3-2', ...A, snap: { name: '30201 가', step: 4, scen: 'MN' } }); // 같은 반은 한 번만 적힘
  // 비밀번호 없이는 반 목록도 못 봄(수업 코드 없이 묻는 요청)
  assert.equal((await post('/api/teacher', { action: 'classes' })).status, 401);
  assert.equal((await post('/api/teacher', { action: 'dashboard', all: true }, ENV, { 'x-teacher-key': 'nope' })).status, 401);
  let r = await post('/api/teacher', { action: 'classes' }, ENV, T);
  assert.deepEqual(r.body.classes, ['3-2', '3-10'], '숫자 순서');
  r = await post('/api/teacher', { action: 'classes' }, { ...ENV, CLASS_CODES: '3-1,3-2' }, T);
  assert.deepEqual(r.body.classes, ['3-1', '3-2', '3-10'], '선생님이 정해 둔 반(아직 기록 없음)도 고를 수 있음');
  r = await post('/api/teacher', { action: 'dashboard', all: true }, ENV, T);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.rows.map((x) => [x.cls, x.name, x.step]).sort(), [['3-10', '31001 나', 1], ['3-2', '30201 가', 4]]);
  r = await post('/api/teacher', { class: '3-2', action: 'dashboard' }, ENV, T);
  assert.deepEqual(r.body.rows.map((x) => x.cls), ['3-2'], '반 하나만');
  // 반 하나를 지우면 다른 반은 그대로, 목록에서도 빠짐
  await post('/api/teacher', { class: '3-10', action: 'clear' }, ENV, T);
  assert.deepEqual((await post('/api/teacher', { action: 'classes' }, ENV, T)).body.classes, ['3-2']);
  assert.equal((await post('/api/teacher', { action: 'dashboard', all: true }, ENV, T)).body.rows.length, 1);
});

test('AI 질문: 인물 코드로 서버가 이야기를 다시 만들고, 하루 한도를 지킨다', async () => {
  const p = generateCast(SCENARIOS[0], 99)[0];
  let r = await post('/api/ask', { class: '3-2', ...A, code: p.code, question: '가장 힘든 순간은 언제예요?' }, { ...ENV, AI_DAILY_LIMIT: '2' });
  assert.equal(r.status, 200);
  assert.ok(r.body.open);
  assert.match(r.body.answer, /시험용 대답/);
  assert.equal(r.body.left, 1);
  r = await post('/api/ask', { class: '3-2', ...A, code: p.code, question: '힘드세요?' }, { ...ENV, AI_DAILY_LIMIT: '2' });
  assert.equal(r.status, 200); assert.equal(r.body.open, false);
  r = await post('/api/ask', { class: '3-2', ...A, code: p.code, question: '왜요?' }, { ...ENV, AI_DAILY_LIMIT: '2' });
  assert.equal(r.status, 429);
  assert.equal((await post('/api/ask', { class: '3-2', ...B, code: 'XX-1-1', question: '왜요?' })).status, 400);
  assert.equal((await post('/api/ask', { class: '3-2', ...B, code: p.code, question: '왜요?' }, {})).status, 503, '키가 없으면 꺼짐');
});

test('너무 큰 요청과 잘못된 주소는 거절', async () => {
  assert.equal((await post('/api/gallery', { class: '3-2', ...A, doc: { nick: 'x'.repeat(140000) } })).status, 400);
  assert.equal((await post('/api/nope', { class: '3-2' })).status, 404);
  assert.equal((await get('/api/nope')).status, 404);
});

test('공유 코드: 올리면 "학번 이름" 코드가 나오고, 코드나 학번으로 찾는다(같은 학생은 가장 최근 보고서)', async () => {
  const scen = SCENARIOS[0];
  const [p1, p2] = generateCast(scen, 77);
  const share = (p) => ({ v: 1, s: scen.id, c: p.code, n: '30215 김하늘', g: [0, -1, -2, 0, 1, 0], p: 2, k: [], u: '농부', nd: '비가 와도 잎을 계속 말리는 것', i: '소나기가 잦기', tl: 'scamper', id: [{ t: '지붕 달린 채반', g: 'C', c: ['local', 'cheap'] }], f: 4, t: 1 });
  const up = await post('/api/share', { class: '3-2', ...A, share: share(p1), sid: '30215', name: '김하늘' });
  assert.equal(up.status, 200);
  assert.equal(up.body.code, '30215 김하늘');
  // 정확한 코드, 학번만, 띄어 쓴 코드 모두 찾는다
  for (const q of [up.body.code, '30215', '30215-김하늘', `30215 김하늘 ${p1.code}`]) {
    const r = await get(`/api/share?class=3-2&code=${encodeURIComponent(q)}`);
    assert.equal(r.status, 200, q);
    assert.equal(r.body.item.share.c, p1.code);
    assert.deepEqual(r.body.item.share.id, [{ t: '지붕 달린 채반', g: 'C', c: ['local', 'cheap'] }]);
  }
  assert.equal((await get('/api/share?class=3-2&code=99999')).status, 404);
  assert.equal((await get(`/api/share?class=3-1&code=${up.body.code}`)).status, 404, '다른 반에서는 안 보임');
  // 같은 인물을 다시 올리면 바꿔 넣고, 다른 인물은 따로 남는다
  await post('/api/share', { class: '3-2', ...A, share: { ...share(p1), nd: '고친 필요' }, sid: '30215', name: '김하늘' });
  await post('/api/share', { class: '3-2', ...A, share: share(p2), sid: '30215', name: '김하늘' });
  const list = await get('/api/shares?class=3-2');
  assert.equal(list.body.items.length, 2);
  assert.equal((await get(`/api/share?class=3-2&code=${encodeURIComponent('30215 김하늘')}`)).body.item.share.c, p2.code, '같은 학생은 가장 최근 보고서');
  assert.equal((await get(`/api/share?class=3-2&code=${encodeURIComponent(`30215 김하늘 ${p1.code}`)}`)).body.item.share.nd, '고친 필요', '인물 코드를 붙이면 그 보고서(바뀐 내용)');
  assert.ok(!('share' in list.body.items[0]), '목록에는 보고서 내용 없이 요약만');
  // 아이디어 스케치의 작은 그림도 함께(모둠 활동에서 모둠원에게 보임). PNG·큰 그림은 버림, 오래된 보고서의 그림은 줄여 둔다
  const jpg = `data:image/jpeg;base64,${'Q'.repeat(9000)}`;
  await post('/api/share', { class: '3-2', ...A, share: { ...share(p2), sk: jpg }, sid: '30215', name: '김하늘' });
  assert.equal((await get(`/api/share?class=3-2&code=${encodeURIComponent(`30215 김하늘 ${p2.code}`)}`)).body.item.share.sk, jpg);
  await post('/api/share', { class: '3-2', ...A, share: { ...share(p1), sk: 'data:image/png;base64,AAAA' }, sid: '30215', name: '김하늘' });
  assert.ok(!('sk' in (await get(`/api/share?class=3-2&code=${encodeURIComponent(`30215 김하늘 ${p1.code}`)}`)).body.item.share), 'PNG는 버림');
  const { trimShareThumbs } = await import('../js/core/share.js');
  const items = [0, 1, 2, 3].map((n) => ({ pc: `X${n}`, share: { c: `X${n}`, sk: jpg } }));
  assert.deepEqual(trimShareThumbs(items, 2).map((it) => !!it.share.sk), [true, true, false, false]);
  // 남의 기기 id로는 못 올림, 엉터리 내용은 거절
  assert.equal((await post('/api/share', { class: '3-2', dev: A.dev, token: 'X'.repeat(32), share: share(p1), sid: '1', name: '가' })).status, 403);
  assert.equal((await post('/api/share', { class: '3-2', ...B, share: { c: '<b>' } })).status, 400);
  // 교사가 반 데이터를 지우면 공유 보고서도 사라짐
  await post('/api/teacher', { class: '3-2', action: 'clear' }, ENV, { 'x-teacher-key': 'pass1234' });
  assert.equal((await get('/api/shares?class=3-2')).body.items.length, 0);
});

test('Firestore 저장소: 키·값을 문서로 두고 앞부분이 같은 키를 찾는다(가짜 Firestore)', async () => {
  const docs = new Map();
  const fake = {
    collection: () => ({
      doc: (id) => ({
        get: async () => ({ exists: docs.has(id), get: (f) => docs.get(id)?.[f] }),
        set: async (v) => { docs.set(id, v); },
        delete: async () => { docs.delete(id); },
      }),
      where: (f1, op1, a) => ({ where: (f2, op2, b) => ({ get: async () => ({ docs: [...docs.values()].filter((d) => d.k >= a && d.k < b).map((d) => ({ get: (f) => d[f] })) }) }) }),
    }),
  };
  const kv = firestoreStore(fake);
  await kv.setJSON('c/3-2/g/aaa', { x: [1, [2]], y: undefined });
  await kv.setJSON('c/3-2/g/bbb', { x: 2 });
  await kv.setJSON('c/3-1/g/ccc', { x: 3 });
  assert.ok([...docs.keys()].every((id) => !id.includes('/')), '문서 id에 / 없음');
  assert.deepEqual(await kv.get('c/3-2/g/aaa'), { x: [1, [2]] });
  assert.deepEqual((await kv.list({ prefix: 'c/3-2/' })).blobs.map((b) => b.key).sort(), ['c/3-2/g/aaa', 'c/3-2/g/bbb']);
  assert.equal((await kv.listJSON('c/3-2/g/')).length, 2);
  await kv.delete('c/3-2/g/aaa');
  assert.equal(await kv.get('c/3-2/g/aaa'), null);
  // 서버가 Firestore 저장소로도 그대로 돈다
  const r = await handle(new Request('http://x/api/gallery?class=3-2'), ENV, kv);
  assert.equal(r.status, 200);
});
