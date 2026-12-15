// 새 기능의 순수 로직 테스트: AI 프롬프트, 진행 요약·집계, 체감 장면의 근거 사실
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../data/index.js';
import { generateCast } from '../js/core/persona.js';
import { composeDay } from '../js/core/story.js';
import { initialState, newSession, latestSession } from '../js/core/store.js';
import { isOpenQuestion, openHint, buildAskPrompt, cleanQuestion, cleanAnswer } from '../js/core/ask.js';
import { studentSnapshot, cleanSnapshot, aggregate, FLOW, normClass } from '../js/core/progress.js';
import { FEELS } from '../js/ui/feel.js';

test('열린 질문과 닫힌 질문 구분', () => {
  for (const q of ['가장 힘든 순간은 언제예요?', '왜 그렇게 생각했어요?', '그때 어떤 기분이었어요?', '하루에 몇 번 옮겨요?', '무엇이 제일 필요해요?']) assert.ok(isOpenQuestion(q), q);
  for (const q of ['힘드세요?', '비가 오면 싫어요?', '학교 가요?']) assert.ok(!isOpenQuestion(q), q);
  assert.match(openHint('힘드세요?'), /언제, 왜, 어떻게/);
  assert.equal(openHint('왜 힘들어요?'), '');
});

test('AI 프롬프트: 인물 이야기 안에서만, 해결책 제안 금지, 질문 종류에 맞는 길이', () => {
  const s = SCENARIOS[0];
  const p = generateCast(s, 77)[0];
  const pages = composeDay(s, p);
  const open = buildAskPrompt(s, p, pages, '가장 힘든 순간은 언제예요?');
  assert.ok(open.open);
  assert.ok(open.system.includes(p.title) && open.system.includes(pages[0].title), '인물과 하루 장면이 들어감');
  assert.match(open.system, /지어내지 않는다/);
  assert.match(open.system, /해결 방법을 제안하거나/);
  assert.match(open.system, /3~4문장/);
  const closed = buildAskPrompt(s, p, pages, '힘드세요?');
  assert.ok(!closed.open);
  assert.match(closed.system, /1~2문장/);
  for (const f of s.facts) assert.ok(open.system.includes(f.text), '마을 사실 포함');
  assert.equal(cleanQuestion('  a\u0007b  '.padEnd(400, 'x')).length, 160);
  assert.equal(cleanAnswer('“안녕하세요”'), '안녕하세요');
});

test('진행 요약: 학생 상태 → 교사 화면용 요약, 믿을 수 없는 값은 정리', () => {
  const s = SCENARIOS[1];
  const p = generateCast(s, 5)[2];
  const pages = composeDay(s, p);
  const sess = { ...newSession(), revealed: [true, true, true, true, true, true], problem: 2, found: { a: true, b: true, c: true } };
  sess.guesses = pages.map((pg) => pg.mood);
  sess.define = { ...sess.define, user: '농업 전공 대학생', need: '자동 센서 장치를 만드는 것', insight: '물이 차가워서 상추가 안 자라기', solWarn: 3,
    tool: 'scamper', ideas: [{ t: '온수 호스 화분', g: 'C', c: ['local', 'cheap'] }, { t: '거꾸로 매단 화분', g: 'R', c: [] }] };
  sess.parkReview = { verdict: 'fix', reason: 'r', revised: 'x' };
  sess.asks = [{ q: '언제?', a: 'a', open: true, at: 1 }, { q: '네?', a: 'b', open: false, at: 2 }];
  const S = { ...initialState(), view: 'define', student: '30101 홍길동', scenId: s.id, cur: p.code, park: { [s.id]: { text: '스마트 온실', none: false, at: 1 } }, felt: { [s.id]: { at: 1, result: {} } }, imps: { [p.code]: { job: 'x', firstName: '엉뚱한 직업', tries: 3, wrong: ['x', 'y'], jobOk: false, at: 1 } } };
  const snap = studentSnapshot(S, { scen: s, persona: p, pages, sess });
  assert.equal(snap.scen, s.code);
  assert.equal(snap.step, FLOW.indexOf('define'));
  assert.equal(snap.exact, 6);
  assert.equal(snap.clues, 3);
  assert.equal(snap.ideas, 2); assert.equal(snap.tool, 'scamper'); assert.equal(snap.cond2, true);
  assert.equal(snap.solWarn, 3);
  assert.deepEqual(snap.imp, { job: false, tries: 3 });
  assert.deepEqual(snap.park, { has: true, verdict: 'fix' });
  assert.equal(snap.asks, 2); assert.equal(snap.asksOpen, 1);
  assert.ok(snap.felt);
  assert.equal(snap.sk, false); assert.equal(snap.grp, null);
  assert.equal(studentSnapshot(S, { scen: s, persona: p, pages, sess, sketch: true }).sk, true, '스케치는 그림 저장소에서 확인한 값');
  const tw = { pov: { user: 'a', need: 'b', insight: 'c' }, ideas: [{ t: 'x' }, { t: 'y' }, { t: 'z' }], pick: 1, why: 'w', parts: '대나무, 비닐', steps: ['1', '2'], sk: true };
  assert.deepEqual(studentSnapshot({ ...S, teamWork: tw }, null).grp, { n: 3, pick: true, spec: 3 }, '모둠 대표 기기의 모둠 활동 요약');
  assert.deepEqual(cleanSnapshot(snap), { ...snap });
  const bad = cleanSnapshot({ name: 'x'.repeat(99), step: 99, problem: 9, ideas: 99, tool: 'hack', cond2: 1, pc: '<b>', park: { has: 1, verdict: 'hack' }, pov: 5 });
  assert.equal(bad.name.length, 30); assert.equal(bad.step, FLOW.length - 1); assert.equal(bad.problem, 5);
  assert.equal(bad.ideas, 6); assert.equal(bad.tool, ''); assert.equal(bad.cond2, false); assert.equal(bad.pc, ''); assert.deepEqual(bad.park, { has: false, verdict: '' }); assert.equal(bad.pov, '');
  // 인물을 아직 안 만났으면 기본값
  const early = studentSnapshot({ ...initialState(), view: 'start', scenId: s.id, park: S.park }, null);
  assert.equal(early.step, 0); assert.deepEqual(early.park, { has: true, verdict: '' });
});

test('반 집계: 단계·시간대·아이디어 수·첫인상·주차·해결책 경고', () => {
  const row = (o) => cleanSnapshot({ step: 4, problem: 1, scen: 'LA', ideas: 0, ...o });
  const a = aggregate([
    row({ name: 'A', imp: { job: false, tries: 3 }, solWarn: 2, park: { has: true, verdict: 'keep' }, felt: true, asks: 2, asksOpen: 1, ideas: 1, sk: true, tool: 'force', cond2: true, grp: { n: 3, pick: true, spec: 3 } }),
    row({ name: 'B', imp: { job: true, tries: 1 }, problem: 3, ideas: 0, tool: 'scamper', park: { has: false }, grp: { n: 1, pick: false, spec: 1 } }),
    row({ name: 'C', step: 6, problem: -1, scen: 'MN', ideas: 2, solWarn: 5 }),
    row({ name: 'D', step: 5, ideas: 1, grp: { n: 99, pick: 'yes', spec: 9 } }),
  ]);
  assert.equal(a.n, 4);
  assert.deepEqual(a.steps, [0, 0, 0, 0, 2, 1, 1]);
  assert.deepEqual(a.slots, [0, 2, 0, 1, 0, 0]);
  assert.deepEqual(a.ideas, { none: 1, one: 2, cond2: 1, sk: 1, scamper: 1, force: 1 }, '문제 장면을 고른 학생만 센다(개인: 1가지 + 스케치)');
  assert.deepEqual(a.grp, { n: 3, two: 2, one: 1, none: 0, pick: 1, spec: 2 }, '모둠(창의성 기준): 재구성 2가지 이상 / 1개 / 0개, 값은 정리해서 센다');
  assert.deepEqual(a.imp, { n: 2, jobMiss: 1, tries: 4, triesN: 2 });
  assert.deepEqual(a.park, { has: 1, none: 1, keep: 1, fix: 0, drop: 0 });
  assert.deepEqual(a.warned.map((r) => r.name), ['C', 'A']);
  assert.equal(a.felt, 1); assert.equal(a.asks, 2); assert.equal(a.asksOpen, 1);
});

test('몸으로 느끼기: 일곱 문제 모두 장면이 있고, 근거 사실이 데이터에 출처와 함께 있다', () => {
  for (const s of SCENARIOS) {
    const f = FEELS[s.code];
    assert.ok(f, `${s.code} 체감 장면`);
    assert.ok(f.facts.length >= 1);
    for (const id of f.facts) {
      const fact = s.facts.find((x) => x.id === id);
      assert.ok(fact && fact.src?.url?.startsWith('https://'), `${s.code}: 사실 ${id}`);
    }
  }
  // 화면의 숫자가 사실과 같은지
  const fact = (code, id) => SCENARIOS.find((s) => s.code === code).facts.find((f) => f.id === id).text;
  assert.match(fact('UG', 'rain-week'), /72%/); assert.match(fact('UG', 'rain-week'), /83%/);
  assert.match(fact('MN', 'ub-jan'), /-21°C/); assert.match(fact('MN', 'seoul-jan'), /-2°C/);
  assert.match(fact('SW', 'waste-day'), /3,052톤/); assert.match(fact('SW', 'waste-day'), /850톤/); assert.match(fact('SW', 'vinyl'), /406톤/);
  assert.match(fact('SE', 'building-share'), /68\.8%/);
});

test('문제를 바꾸면 그 문제에서 가장 최근에 만난 사람으로 이어진다(다른 문제의 인물이 남지 않음)', () => {
  const [la, mn] = SCENARIOS;
  const a = generateCast(la, 11), b = generateCast(mn, 22);
  const S = { ...initialState(), sessions: { [a[0].code]: { ...newSession(), startedAt: 10 }, [a[3].code]: { ...newSession(), startedAt: 30 }, [b[1].code]: { ...newSession(), startedAt: 50 } } };
  assert.equal(latestSession(S, la), a[3].code);
  assert.equal(latestSession(S, mn), b[1].code);
  assert.equal(latestSession(S, SCENARIOS[3]), null);
  assert.equal(latestSession(S, null), null);
});

test('수업 코드 규칙은 브라우저와 서버가 같다', () => {
  assert.equal(normClass(' 3-2 '), '3-2');
  assert.equal(normClass('abc'), 'ABC');
  assert.equal(normClass('-x'), '');
  assert.equal(normClass('a'), '');
  assert.equal(normClass('반1'), '');
  assert.equal(normClass('A'.repeat(25)), '');
});
