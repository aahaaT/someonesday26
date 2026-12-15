// 단위 테스트 — node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, encodeSeed, decodeSeed, hash32 } from '../js/core/rng.js';
import { josa } from '../js/core/josa.js';
import { generateCast, spinTarget, markSeen, personaFromCode, hobbyAllowed, castSize, MAX_CAST, AGE } from '../js/core/persona.js';
import { composeDay, analyzeJourney, fill } from '../js/core/story.js';
import { povSentence, hmwSentence, needToHmw, lintDefine, completeness, encodeShare, decodeShare } from '../js/core/define.js';
import { SCENARIOS, getScenario } from '../data/index.js';

test('PRNG는 같은 시드에서 같은 수열을 낸다', () => {
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 100; i++) assert.equal(a(), b());
  const c = mulberry32(43);
  assert.notEqual(mulberry32(42)(), c());
});

test('탐험 코드 인코딩 왕복', () => {
  for (const n of [0, 1, 31, 123456789, 2 ** 32 - 1, hash32('x')]) {
    assert.equal(decodeSeed(encodeSeed(n)), n >>> 0);
  }
  assert.equal(decodeSeed('O0I1'), null, '헷갈리는 글자는 거부');
});

test('조사 자동 선택(받침)', () => {
  assert.equal(josa('솜차이', '은'), '솜차이는');
  assert.equal(josa('바트', '은'), '바트는');
  assert.equal(josa('간바트', '이'), '간바트가');
  assert.equal(josa('분헝', '이'), '분헝이');
  assert.equal(josa('캄라 씨', '을'), '캄라 씨를');
  assert.equal(josa('체렌 할아버지', '은'), '체렌 할아버지는');
  assert.equal(josa('서울', '으로'), '서울로');
  assert.equal(josa('농부', '으로'), '농부로');
  assert.equal(josa('조리사', '으로'), '조리사로');
  assert.equal(josa('학생', '으로'), '학생으로');
});

test('룰렛 인물(문제마다 직업 수만큼)은 시드로 재현되고 나이 범위·직업에 맞는 취미를 지킨다', () => {
  for (const s of SCENARIOS) {
    const c1 = generateCast(s, 777), c2 = generateCast(s, 777);
    assert.equal(c1.length, castSize(s));
    assert.equal(c1.length, s.jobs.length);
    assert.deepEqual(c1, c2);
    for (const p of c1) {
      const job = s.jobs.find((j) => j.id === p.jobId);
      const range = job.ageRange || AGE[p.group];
      assert.ok(p.age >= range[0] && p.age <= range[1], `${s.id} ${p.jobName} ${p.age}`);
      const hobby = s.hobbies.find((h) => h.id === p.hobbyId);
      assert.ok(hobbyAllowed(hobby, job) && job.hobbies.includes(hobby.id), `${s.id} ${job.id}에게 묶인 취미가 아님: ${hobby.id}`);
    }
    assert.equal(new Set(c1.map((p) => p.name)).size, c1.length, `${s.id} 이름 중복 없음`);
  }
});

test('인물 코드로 같은 인물을 되살린다', () => {
  const s = SCENARIOS[3];
  const p = generateCast(s, 99)[5];
  assert.deepEqual(personaFromCode(p.code, getScenario), p);
  assert.equal(personaFromCode('XX-ABC-9', getScenario), null);
});

test('룰렛 결과는 결정적이며 칸 범위 안', () => {
  for (let i = 0; i < 50; i++) {
    const t = spinTarget(1234, i);
    assert.ok(t >= 0 && t < MAX_CAST);
    assert.equal(t, spinTarget(1234, i));
  }
});

test('룰렛은 아직 안 나온 인물부터: 사람 수만큼 돌리면 모두 한 번씩 나온다', () => {
  for (const s of SCENARIOS) {
    for (const seed of [1, 42, 9001, 123456]) {
      const cast = generateCast(s, seed);
      let seen = [];
      const order = [];
      const n = cast.length;
      for (let spin = 0; spin < n; spin++) {
        const t = spinTarget(seed, spin, cast, seen);
        order.push(cast[t].jobId);
        seen = markSeen(seen, cast[t].jobId, n);
      }
      assert.equal(new Set(order).size, n, `${s.id}/${seed}: ${order.join(',')}`);
      // 한 바퀴를 다 돈 뒤에는 새로 시작하되, 방금 나온 사람은 바로 다시 나오지 않는다
      const last = seen.at(-1);
      for (let spin = n; spin < n + 20; spin++) {
        assert.notEqual(cast[spinTarget(seed, spin, cast, seen)].jobId, last);
      }
    }
  }
});

test('markSeen: 중복 없이 쌓이고, 다 차면 새 바퀴를 시작한다', () => {
  let seen = [];
  for (const id of ['a', 'b', 'a', 'c']) seen = markSeen(seen, id, 3);
  assert.deepEqual(seen, ['a', 'b', 'c']);
  assert.deepEqual(markSeen(seen, 'b', 3), ['b']);
});

test('템플릿 채우기', () => {
  const p = { title: '분미 씨', age: 34, jobName: '모링가 잎 농부', hobbyName: '낚시' };
  assert.equal(fill('{n:은} {a} {j:이에요}', p), '분미 씨는 34살 모링가 잎 농부예요');
  assert.equal(fill('{n:의} {n:에게}', p), '분미 씨의 분미 씨에게');
});

test('하루 스토리북은 6장이고 감정 분석이 동작한다', () => {
  const s = SCENARIOS[0];
  const p = generateCast(s, 5)[0];
  const pages = composeDay(s, p);
  assert.equal(pages.length, 6);
  const r = analyzeJourney(pages, [0, 0, 0, 0, 0, 0]);
  assert.equal(r.answered, 6);
  assert.ok(r.lowIdx.length >= 1);
});

test('POV·HMW 문장과 자기 점검', () => {
  assert.equal(povSentence({ user: '모링가 농부 분미', need: '비가 와도 잎을 계속 말리는 것', insight: '소나기 때문에 잎이 젖어 버려진다' }),
    '모링가 농부 분미는 비가 와도 잎을 계속 말리는 것이 필요하다. 왜냐하면 소나기 때문에 잎이 젖어 버려진다.');
  assert.equal(povSentence({ user: '분미', need: '젖지 않는 건조 공간', insight: '잎이 젖으면 팔 수 없기' }), '분미는 젖지 않는 건조 공간이 필요하다. 왜냐하면 잎이 젖으면 팔 수 없기 때문이다.');
  assert.equal(hmwSentence('비 오는 날에도 잎을 말릴'), '우리는 어떻게 하면 비 오는 날에도 잎을 말릴 수 있을까?');
  assert.equal(hmwSentence('어떻게 하면 비 오는 날에도 잎을 말릴 수 있을까?'), '우리는 어떻게 하면 비 오는 날에도 잎을 말릴 수 있을까?');
  const lint = lintDefine({ user: '농부', need: '자동 건조기를 만드는 것', insight: '불편해서', clues: [] });
  assert.ok(lint.find((l) => l.key === 'need' && l.level === 'warn' && l.msg.includes('해결책')));
  assert.ok(lint.find((l) => l.key === 'insight' && l.level === 'warn'));
});

test('필요 문장에서 아이디어용 HMW 질문 만들기(학생이 따로 쓰지 않음)', () => {
  assert.equal(needToHmw('비가 와도 잎을 그 자리에서 계속 말리는 것'), '우리는 어떻게 하면 비가 와도 잎을 그 자리에서 계속 말릴 수 있을까?');
  assert.equal(needToHmw('말린 농산물이 젖지 않는 것'), '우리는 어떻게 하면 말린 농산물이 젖지 않을 수 있을까?');
  assert.equal(needToHmw('채소를 꾸준히 얻는 것'), '우리는 어떻게 하면 채소를 꾸준히 얻을 수 있을까?');
  assert.equal(needToHmw('흙으로 화덕을 직접 만드는 것'), '우리는 어떻게 하면 흙으로 화덕을 직접 만들 수 있을까?');
  assert.equal(needToHmw('주변 재료로 고쳐 쓰는 화덕'), '', '것으로 끝나지 않으면 바꾸지 않음');
  assert.equal(needToHmw(''), '');
});

test('자기 점검(개인): 근거·문제 정의·아이디어 1가지·적정기술 조건·스케치(꼭)', () => {
  const base = { user: '우기에 혼자 잎을 말리는 40대 농부', need: '비가 와도 잎을 계속 말리는 것', insight: '소나기가 올 때마다 채반을 혼자 다 옮길 수 없어 잎이 젖기', clues: ['a', 'b'] };
  const keys = (d) => lintDefine(d).filter((l) => l.level === 'warn').map((l) => l.key);
  assert.deepEqual(keys({ ...base, ideas: [] }), ['ideas', 'cond', 'sketch']);
  assert.deepEqual(keys({ ...base, ideas: [{ t: '지붕 채반', g: 'C', c: ['local'] }] }), ['cond', 'sketch'], '개인은 1가지면 충분');
  assert.deepEqual(keys({ ...base, ideas: [{ t: '지붕 채반', g: 'C', c: ['local', 'cheap'] }] }), ['sketch'], '스케치가 없으면 완성이 아님');
  const full = { ...base, ideas: [{ t: '지붕 채반', g: 'C', c: ['local', 'cheap'] }], sketch: true };
  assert.deepEqual(keys(full), []);
  assert.equal(completeness(lintDefine(full)), 100);
  assert.ok(!lintDefine(full).some((l) => ['empathy', 'hmw', 'qs'].includes(l.key)), '공감 지도·HMW·탐구 질문은 점검하지 않음');
});

test('모둠 활동: 모둠 POV 합의 → 재구성 아이디어 2가지 이상(창의성 기준) → 선정 → 구체화(재료·작동 방법·모둠 스케치)', async () => {
  const T = await import('../js/core/teamwork.js');
  const keys = (w, sk = false) => T.lintTeamWork(T.cleanTeamWork(w), { sketch: sk }).filter((l) => l.level === 'warn').map((l) => l.key);
  assert.deepEqual(keys(null), ['pov', 'from', 'ideas', 'pick', 'parts', 'steps', 'sketch']);
  const pov = { user: '우기에 잎을 말려 파는 마을 사람들', need: '집을 비워도 잎이 비를 피하는 것', insight: '소나기가 잦은데 일하는 사이에는 채반을 옮길 사람이 없기' };
  const w = { pov, from: ['A', 'B'], ideas: [{ t: '빗물 무게로 덮개가 닫히는 건조대', how: 'mix', src: ['A', 'C'], c: ['local'] }], pick: 0, why: '전기 없이 닫혀서', parts: '대나무, 비닐', steps: ['펴 놓는다', '덮개가 닫힌다'] };
  assert.deepEqual(keys(w, true), ['ideas'], '모둠 아이디어가 1가지면 창의성 기준 미달');
  w.ideas.push({ t: '대나무 터널 건조기', how: 'twist', src: ['D'], c: [] });
  assert.deepEqual(keys(w, true), []);
  assert.deepEqual(keys({ ...w, pov: { ...pov, need: '자동으로 닫히는 장치를 만드는 것' } }, true), ['pov'], '모둠 POV에도 해결책을 쓰지 않는다');
  assert.deepEqual(keys({ ...w, parts: '대나무' }, true), ['parts']);
  assert.deepEqual(keys(w, false), ['sketch']);
  // 정리: 이상한 값은 버리고 고른 번호는 범위 안에서만
  const c = T.cleanTeamWork({ ...w, ideas: [...w.ideas, { t: '', how: 'x' }, { t: 'z'.repeat(300), how: 'hack', src: [1, 'A'], c: ['local', 'hack'] }], pick: 9, steps: ['a'], from: 'A' });
  assert.equal(c.ideas.length, 3); assert.equal(c.ideas[2].t.length, T.TW_LIMITS.idea); assert.equal(c.ideas[2].how, 'mix');
  assert.deepEqual(c.ideas[2].src, ['A']); assert.deepEqual(c.ideas[2].c, ['local']);
  assert.equal(c.pick, -1); assert.deepEqual(c.steps, ['a', '', '']); assert.deepEqual(c.from, []);
  assert.deepEqual(T.partsList('대나무, 비닐\n끈、못'), ['대나무', '비닐', '끈', '못']);
  // 교사 화면 요약
  assert.equal(T.teamWorkSummary(null), null);
  assert.equal(T.teamWorkSummary(T.newTeamWork()), null, '시작하지 않았으면 보내지 않음');
  assert.deepEqual(T.teamWorkSummary(w, { sketch: true }), { n: 2, pick: true, spec: 3 });
  assert.deepEqual(T.teamWorkSummary({ ...w, pick: -1, steps: [] }), { n: 2, pick: false, spec: 1 });
});

test('공유 코드 왕복(한글 포함)', () => {
  const obj = { v: 1, n: '3학년 2반 김하늘', pov: '비가 와도 잎을 말리는 것이 필요하다', f: [0, -1, -2, 1, 0, -1] };
  assert.deepEqual(decodeShare(encodeShare(obj)), obj);
  assert.equal(decodeShare('garbage'), null);
});



test('학번·이름: 둘 다 있어야 문제를 고를 수 있다', async () => {
  const { whoOk, whoParts } = await import('../js/core/store.js');
  assert.deepEqual(whoParts('30215 김하늘'), { sid: '30215', name: '김하늘' });
  assert.deepEqual(whoParts('30215'), { sid: '30215', name: '' });
  assert.equal(whoOk('30215 김하늘'), true);
  assert.equal(whoOk('30215'), false, '이름 없음');
  assert.equal(whoOk('김하늘'), false, '학번 없음');
  assert.equal(whoOk('30215 김'), false, '이름 한 글자');
  assert.equal(whoOk('12 김하늘'), false, '학번이 너무 짧음');
});
