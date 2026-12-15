// 보편적 학습 설계(UDL) 기능 테스트 — 낱말 풀이, 친구 피드백, 아이디어 그림, 음성 입력 다듬기
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { GLOSSARY } = await import('../data/glossary.js');
const { makeGlossary } = await import('../js/core/gloss.js');
const G = await import('../js/core/gallery.js');
const { cleanSketch } = await import('../js/ui/sketch.js');
const { tidySpeech } = await import('../js/ui/voice.js');
const { handle } = await import('../server/handle.mjs');
const { resetMemoryStore, sharedMemoryStore } = await import('../server/store-memory.mjs');

test('낱말 풀이: 조사가 붙어도 찾고, 다른 낱말 속 글자는 건너뛴다', () => {
  const g = makeGlossary(GLOSSARY);
  const forms = (t) => g.find(t).map((h) => h.form);
  assert.deepEqual(forms('건기와 우기가 반복되는 열대·아열대 지역'), ['건기', '우기', '아열대']);
  assert.deepEqual(forms('건기·우기를 고려할 때'), ['건기', '우기']);
  assert.deepEqual(forms('아이디어 지우기, 줄 세우기, 불 피우기'), [], '지우기·세우기의 "우기"는 낱말이 아님');
  assert.deepEqual(forms('생활폐기물 직매립이 금지'), ['생활폐기물', '직매립']);
  assert.deepEqual(forms('유지보수와 유지·보수'), ['유지보수', '유지·보수']);
  assert.equal(g.find('유지보수')[0].term, '유지·보수', '다른 표기도 같은 풀이');
  const h = g.find('서울시 탄소중립 문제')[0];
  assert.equal(h.index, 4);
  assert.match(h.def, /온실가스/);
});

test('낱말 풀이: 모든 낱말이 앱 글에 실제로 나오고, 풀이는 짧다', () => {
  const g = makeGlossary(GLOSSARY);
  const read = (d) => fs.readdirSync(d, { recursive: true }).filter((f) => String(f).endsWith('.js')).map((f) => fs.readFileSync(`${d}/${f}`, 'utf8')).join('\n');
  const all = [read('data/scenarios'), read('js/ui'), read('js/core')].join('\n');
  const seen = new Set(g.find(all).map((x) => x.term));
  for (const [term, def] of GLOSSARY) {
    assert.ok(seen.has(term), `${term}: 앱에 나오지 않는 낱말`);
    assert.ok(def.length <= 90, `${term}: 풀이가 너무 길어요(${def.length}자)`);
    assert.match(def, /요\.$/, `${term}: 풀이는 '~요.'로 끝내요`);
  }
  assert.equal(new Set(GLOSSARY.map((x) => x[0])).size, GLOSSARY.length, '같은 낱말이 두 번');
});

test('친구 피드백: 한 칸 이상, 고운 말만, 칸마다 글자 수 제한', () => {
  assert.equal(G.cleanFeedback({ g: '', w: ' ', m: '' }), null);
  assert.deepEqual(G.cleanFeedback({ g: ' 이유가 분명해요 ', at: 3 }), { g: '이유가 분명해요', w: '', m: '', at: 3 });
  assert.equal(G.cleanFeedback({ g: '바 보 같아', at: 1 }), null, '띄어 써도 거른다');
  assert.equal(G.cleanFeedback({ m: '만약 불이 꺼져서 식물이 죽어요?', at: 1 })?.m, '만약 불이 꺼져서 식물이 죽어요?', '수업 글에 흔한 말은 막지 않음');
  assert.equal(G.cleanFeedback({ g: '이 문장이 시발점이 됐어요', at: 1 })?.g, '이 문장이 시발점이 됐어요');
  assert.equal(G.cleanFeedback({ w: 'ㄱ'.repeat(200), at: 1 })?.w.length, G.LIMITS.fb);
  assert.equal(G.feedbackProblem({}), '세 칸 가운데 한 칸 이상 적어 주세요.');
  assert.match(G.feedbackProblem({ w: 'ㅅㅂ' }), /고운 말/);
  assert.equal(G.feedbackProblem({ m: '만약 밤에 비가 오면?' }), '');
});

test('친구 피드백: 내 글에는 못 남기고, 고치면 바뀌고, 지우면 사라진다', () => {
  let m = G.setFeedback({}, 'bob|LA', { g: '좋아요' }, 'amy', 10);
  assert.deepEqual(m, { 'bob|LA': { g: '좋아요', w: '', m: '', at: 10 } });
  assert.deepEqual(G.setFeedback(m, 'amy|LA', { g: '셀프' }, 'amy'), m, '내 글');
  m = G.setFeedback(m, 'bob|LA', { w: '더 자세히' }, 'amy', 20);
  assert.equal(m['bob|LA'].w, '더 자세히');
  assert.equal(m['bob|LA'].g, '');
  assert.deepEqual(G.setFeedback(m, 'bob|LA', null, 'amy'), {});
  assert.deepEqual(G.setFeedback(m, 'bob|LA', { g: '병신' }, 'amy'), {}, '거친 말은 저장하지 않음');
});

test('친구 피드백: 문서 정리(최근 것부터 개수 제한) + 카드에 모으기', () => {
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`u${i}|LA`, { g: `좋아요 ${i}`, at: i }]));
  const doc = G.cleanFeedbackDoc({ f: { ...many, 'nobar': { g: 'x', at: 1 }, 'x|LA': 'str' } });
  assert.equal(Object.keys(doc).length, G.LIMITS.fbCount);
  assert.ok(doc['u59|LA'] && !doc['u0|LA'], '오래된 것부터 버림');
  const entry = { scen: 'LA', u: '농부', nd: '비가 와도 마르는 것', i: '소나기가 잦기', who: '41살 농부', pc: 'LA-1', at: 1, up: 1 };
  const gdocs = [{ id: 'amy', data: { nick: '', entries: { LA: entry } } }, { id: 'bob', data: { nick: '', entries: { LA: { ...entry, at: 2 } } } }];
  const rdocs = [
    { id: 'bob', data: { r: {}, f: { 'amy|LA': { g: '장면이 떠올라요', at: 5 }, 'bob|LA': { g: '셀프', at: 6 } } } },
    { id: 'cat', data: { f: { 'amy|LA': { m: '만약 밤이라면?', at: 3 } } } },
    { id: 'amy', data: { f: { 'bob|LA': { g: '저장된 예전 값', at: 1 } } } },
  ];
  const cards = G.buildCards(gdocs, rdocs, 'amy', {}, { 'bob|LA': { g: '방금 쓴 값', w: '', m: '', at: 9 } });
  const amy = cards.find((c) => c.uid === 'amy'), bob = cards.find((c) => c.uid === 'bob');
  assert.deepEqual(amy.fb.map((f) => [f.from, f.g || f.m]), [['cat', '만약 밤이라면?'], ['bob', '장면이 떠올라요']], '오래된 순, 자기 글 피드백은 뺌');
  assert.equal(bob.fb.length, 1);
  assert.equal(bob.fb[0].g, '방금 쓴 값', '내 피드백은 저장 중이어도 화면 값');
  assert.ok(bob.fb[0].mine);
  assert.equal(bob.myFb.g, '방금 쓴 값');
  assert.equal(amy.myFb, null);
  assert.deepEqual(Object.keys(G.pruneReactions({ 'bob|LA': 1, 'gone|SE': 2 }, new Set(['bob|LA']))), ['bob|LA']);
});

const ENV = { TEACHER_PASSWORD: 'pass1234' };
const A = { dev: 'aaaaaaaaaaaa1', token: 'A'.repeat(32) };
const B = { dev: 'bbbbbbbbbbbb2', token: 'B'.repeat(32) };
const get = (path) => handle(new Request(`http://x${path}`), ENV, sharedMemoryStore()).then(async (r) => ({ status: r.status, body: await r.json() }));
const post = (path, body, headers = {}) => handle(new Request(`http://x${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), ENV, sharedMemoryStore()).then(async (r) => ({ status: r.status, body: await r.json() }));
beforeEach(() => resetMemoryStore());

test('서버: 친구 피드백은 반응 문서에 함께 저장하고, 내 글·거친 말은 버리고, 교사가 내릴 수 있다', async () => {
  const entry = { scen: 'LA', u: '농부', nd: '비가 와도 마르는 것', i: '소나기가 잦기', who: '41살 농부', pc: 'LA-2K7Q3MZ-1', at: 1, up: 1 };
  await post('/api/gallery', { class: '3-2', ...A, doc: { entries: { LA: entry } } });
  const key = `${A.dev}|LA`;
  let r = await post('/api/react', { class: '3-2', ...B, r: { [key]: ['feel'] }, f: { [key]: { g: '이유가 분명해요', at: 5 }, [`${B.dev}|LA`]: { g: '셀프', at: 5 }, [`${A.dev}|SE`]: { g: '바보', at: 5 } } });
  assert.equal(r.status, 200);
  r = await get('/api/gallery?class=3-2');
  const bdoc = r.body.reactions.find((x) => x.id === B.dev).data;
  assert.deepEqual(bdoc.r, { [key]: ['feel'] });
  assert.deepEqual(Object.keys(bdoc.f), [key]);
  assert.equal(bdoc.f[key].g, '이유가 분명해요');
  // 예전 앱(피드백 없이 반응만 보냄)도 그대로 된다
  assert.equal((await post('/api/react', { class: '3-2', ...A, r: {} })).status, 200);
  // 교사: 피드백 내리기(비밀번호 필요), 반응은 남는다
  assert.equal((await post('/api/teacher', { class: '3-2', action: 'unfb', dev: B.dev, key }, { 'x-teacher-key': 'wrong' })).status, 401);
  assert.equal((await post('/api/teacher', { class: '3-2', action: 'unfb', dev: B.dev, key }, { 'x-teacher-key': 'pass1234' })).status, 200);
  r = await get('/api/gallery?class=3-2');
  const after = r.body.reactions.find((x) => x.id === B.dev).data;
  assert.deepEqual(after.f, {});
  assert.deepEqual(after.r, { [key]: ['feel'] });
});

test('아이디어 그림: 그림 데이터만 받고, 망가지거나 너무 큰 것은 버린다', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  assert.deepEqual(cleanSketch({ draw: png, idea: 1, note: ' 레일로 들어가요 ', at: 5 }), { draw: png, idea: 1, note: '레일로 들어가요', at: 5 });
  assert.equal(cleanSketch({ draw: 'javascript:alert(1)' }), null);
  assert.equal(cleanSketch({ photo: 'data:image/svg+xml;base64,PHN2Zz4=' }), null, 'SVG는 받지 않음');
  assert.equal(cleanSketch({ photo: `data:image/jpeg;base64,${'A'.repeat(1_500_000)}` }), null);
  assert.equal(cleanSketch({ draw: png, idea: 99 })?.idea, -1);
  assert.equal(cleanSketch(null), null);
});

test('음성 입력: 받아 적은 말을 다듬는다', () => {
  assert.equal(tidySpeech('  비가   와도 젖지 않는 것.  '), '비가 와도 젖지 않는 것');
  assert.equal(tidySpeech(''), '');
});

test('체험판 예시: 일곱 문제 모두 보고서까지 끝낸 탐험, 수업용 저장 키와 따로', async () => {
  const D = await import('../js/core/demo.js');
  const { DEMO, NS } = await import('../js/core/mode.js');
  const { SCENARIOS, getScenario } = await import('../data/index.js');
  const { personaFromCode } = await import('../js/core/persona.js');
  const { lintDefine, completeness } = await import('../js/core/define.js');
  const { cleanIdeas, IDEA_LIMITS } = await import('../js/core/ideas.js');
  assert.equal(DEMO, false, '브라우저 밖(테스트·서버)에서는 체험판이 아님');
  assert.equal(NS, 'someones-day');
  const S = D.demoState(1000);
  assert.equal(S.student, '30215 김하늘');
  assert.equal(Object.keys(S.sessions).length, SCENARIOS.length);
  assert.equal(personaFromCode(S.cur, getScenario).scenId, SCENARIOS[0].id);
  for (const [code, ss] of Object.entries(S.sessions)) {
    const p = personaFromCode(code, getScenario);
    assert.ok(p, `${code}: 인물 코드로 다시 만들 수 있음`);
    assert.equal(completeness(lintDefine(ss.define)), 100, `${code}: 문제 정의·아이디어·스케치 점검 100%`);
    assert.equal(cleanIdeas(ss.define.ideas).length, 1, '개인 아이디어는 1가지');
    assert.equal(ss.define.sketch, true, '스케치까지 한 상태(그림은 화면 쪽에서 그려 넣음)');
    assert.ok(ss.define.ideas.every((x) => x.t.length <= IDEA_LIMITS.text));
    assert.ok(ss.revealed.every(Boolean) && ss.problem != null);
    assert.equal(Object.keys(ss.found).length, 11, '단서 하나는 체험하는 사람이 찾게 남김');
    assert.ok(ss.define.clues.every((id) => ss.found[id]), '문제 장면 단서는 찾은 상태');
    assert.equal(S.imps[code].tries, 2);
    assert.ok(S.park[p.scenId].text);
    assert.match(ss.impNote, /일 거라고 짐작했는데/);
  }
  assert.equal(S.teamCodes, `#예시 ${SCENARIOS[0].id}`);
  const T = await import('../js/core/teamwork.js');
  assert.ok(T.lintTeamWork(T.cleanTeamWork(S.teamWork), { sketch: true }).every((l) => l.level === 'ok'), '예시 모둠 활동은 점검을 모두 통과');
  assert.ok(S.teamWork.ideas.length >= 2 && S.teamWork.ideas.every((x) => x.src.length), '모둠 아이디어 2가지 이상, 출처 있음');
});

test('체험판 교사 화면: 예시 반 세 개 28명의 진행이 서버 정리 함수를 그대로 통과하고 그래프가 고르게 나온다', async () => {
  const D = await import('../js/core/demo.js');
  const { SCENARIOS } = await import('../data/index.js');
  const { cleanSnapshot, aggregate } = await import('../js/core/progress.js');
  const rows = D.demoTeacherRows();
  assert.equal(rows.length, 28);
  for (const r of rows) {
    const { dev, posted, cls, ...snap } = r;
    assert.deepEqual(cleanSnapshot(snap), snap, `${r.name}: 서버가 받는 모양과 같음`);
    assert.equal(r.name.slice(1, 3), cls.slice(2).padStart(2, '0'), `${r.name}: 학번의 반과 수업 코드가 맞음`);
  }
  assert.deepEqual([...new Set(rows.map((r) => r.cls))], ['3-1', '3-2', '3-3']);
  assert.deepEqual(new Set(rows.map((r) => r.scen)), new Set(SCENARIOS.map((s) => s.code)), '세 반을 합치면 문제 7개가 모두 나옴');
  for (const c of ['3-1', '3-2', '3-3']) {
    const byScen = Object.groupBy(rows.filter((r) => r.cls === c), (r) => r.scen);
    for (const [code, g] of Object.entries(byScen)) assert.equal(new Set(g.map((r) => r.job)).size, g.length, `${c} ${code}: 모둠원은 서로 다른 사람`);
  }
  assert.equal(D.DEMO_ME_CLASS, '3-2', '예시 학생 30215 김하늘은 3학년 2반');
  const a = aggregate(rows);
  assert.equal(a.n, 28);
  assert.ok(a.steps.filter(Boolean).length >= 3, '진행 단계가 여러 곳에 퍼짐');
  assert.ok(a.ideas.one && a.ideas.none && a.ideas.sk && a.ideas.sk < a.ideas.one, '개인 아이디어 1가지·없음, 스케치 한 학생과 안 한 학생');
  assert.ok(a.grp.two && a.grp.one && a.grp.none, '모둠 재구성 아이디어 2가지 이상·1개·0개가 모두 있음');
  assert.ok(a.grp.pick && a.grp.spec && a.grp.spec < a.grp.n, '선정·구체화 진행이 모둠마다 다름');
  assert.equal(new Set(rows.filter((r) => r.grp).map((r) => `${r.cls}|${r.scen}`)).size, rows.filter((r) => r.grp).length, '모둠마다 대표 기기 하나');
  assert.ok(a.warned.length >= 3, '해결책 경고가 뜬 학생');
  assert.ok(a.park.keep && a.park.fix && a.park.drop, '떠오른 아이디어 유지·고침·버림');
  assert.ok(a.imp.jobMiss > 0 && a.imp.jobMiss < a.imp.n);
  assert.ok(a.asks > a.asksOpen && a.asksOpen > 0);
});

test('체험판 갤러리: 예시 친구들의 이모티콘·피드백이 정리 함수를 통과한다', async () => {
  const D = await import('../js/core/demo.js');
  const docs = D.demoReactionDocs(9000);
  assert.equal(docs.length, 4);
  for (const { data } of docs) {
    const f = G.cleanFeedbackDoc(data);
    assert.equal(Object.keys(f).length, Object.keys(data.f).length, '고운 말·글자 수 조건을 모두 지킴');
    assert.ok(Object.keys(f).length <= G.LIMITS.fbCount);
    assert.equal(Object.keys(G.cleanReactionDoc(data)).length, Object.keys(data.r).length);
  }
  const cards = G.buildCards([{ id: 'me', data: { entries: { LA: { scen: 'LA', u: '농부', nd: '비가 와도 마르는 것', i: '소나기가 잦기', who: 'x', pc: 'LA-1', at: 1, up: 1 } } } }], docs, 'me', {}, {});
  assert.ok(cards[0].fb.length >= 2 && cards[0].total >= 4, '내 문장에도 예시 피드백·이모티콘');
});

test('갤러리 스케치: 작은 JPEG만 받고, 그림 설명은 그림이 있을 때만 남긴다', () => {
  const jpg = `data:image/jpeg;base64,${'A'.repeat(800)}`;
  const base = { scen: 'LA', u: '농부', nd: '비가 와도 마르는 것', i: '소나기가 잦기', who: 'x', pc: 'LA-1', at: 1, up: 1 };
  const keep = G.cleanGalleryDoc({ entries: { LA: { ...base, sk: jpg, skn: ' 레일로 들어가요 ' } } }).entries.LA;
  assert.equal(keep.sk, jpg);
  assert.equal(keep.skn, '레일로 들어가요');
  for (const bad of ['data:image/png;base64,AAAA', 'data:image/svg+xml;base64,PHN2Zz4=', 'javascript:alert(1)', `data:image/jpeg;base64,${'A'.repeat(G.LIMITS.sk)}`, 'data:image/jpeg;base64,"><script>']) {
    const e = G.cleanGalleryDoc({ entries: { LA: { ...base, sk: bad, skn: '설명' } } }).entries.LA;
    assert.equal(e.sk, undefined, bad.slice(0, 30));
    assert.equal(e.skn, undefined, '그림이 없으면 설명도 버림');
  }
  const SC = { code: 'LA' }, P = { age: 32, jobName: '농부', code: 'LA-1' };
  assert.equal(G.entryFromSession(SC, P, { user: 'a', need: 'b', insight: 'c' }, 1, { sk: jpg, skn: '설명' }).sk, jpg);
  assert.equal('sk' in G.entryFromSession(SC, P, { user: 'a', need: 'b', insight: 'c' }, 1, null), false);
  const doc = G.upsertEntry({}, { ...base, sk: jpg }, { nick: '', room: '' });
  assert.equal(G.buildCards([{ id: 'u1', data: doc }], [], 'me', {}).at(0)?.sk, jpg, '카드에 그림');
  const { sk, ...noSk } = doc.entries.LA;
  assert.equal(G.upsertEntry(doc, noSk, { nick: '', room: '' }).entries.LA.sk, undefined, '고치기에서 빼면 사라짐');
});

test('서버: 갤러리 문서에 작은 스케치가 여러 장 있어도 받고, 잘못된 그림은 버린다', async () => {
  const jpg = (n) => `data:image/jpeg;base64,${String.fromCharCode(65 + n).repeat(13000)}`;
  const entry = (code, n) => ({ scen: code, u: '농부', nd: '비가 와도 마르는 것', i: '소나기가 잦기', who: 'x', pc: `${code}-1`, at: 1, up: 1, sk: jpg(n), skn: `그림 ${n}` });
  const entries = Object.fromEntries(['LA', 'MN', 'LS', 'UG', 'IN', 'SE', 'SW'].map((c, n) => [c, entry(c, n)]));
  entries.SW.sk = 'data:image/png;base64,AAAA';
  const r = await post('/api/gallery', { class: '3-2', ...A, doc: { entries } });
  assert.equal(r.status, 200, '문제 7개 모두 그림이 있어도(약 90KB) 받음');
  const g = await get('/api/gallery?class=3-2');
  const got = g.body.docs[0].data.entries;
  assert.equal(got.LA.sk, jpg(0));
  assert.equal(got.LA.skn, '그림 0');
  assert.equal(got.SW.sk, undefined, 'PNG는 버림');
});
