// 데이터 검증 테스트 — 콘텐츠 작성 실수(오타 키, 빠진 필드, 남은 템플릿 토큰)를 자동으로 잡는다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../data/index.js';
import { PROPS, SCENES, BACKDROPS, WEATHERS, renderScene } from '../js/render/scene.js';
import { POSES, HATS, ITEMS } from '../js/render/figure.js';
import { generateCast, castSize, MAX_CAST, hobbyAllowed, AGE } from '../js/core/persona.js';
import { composeDay } from '../js/core/story.js';

const GROUPS = ['child', 'teen', 'adult', 'elder'];

function checkPage(where, pg) {
  assert.ok(pg.t && /^\d\d:\d\d$/.test(pg.t), `${where}: 시각 형식`);
  assert.ok(pg.title, `${where}: 제목`);
  assert.ok(SCENES[pg.scene], `${where}: scene '${pg.scene}' 없음`);
  assert.ok(WEATHERS.includes(pg.w || 'sun'), `${where}: 날씨 '${pg.w}' 없음`);
  assert.ok(POSES.includes(pg.pose || 'stand'), `${where}: 포즈 '${pg.pose}' 없음`);
  if (pg.item) assert.ok(ITEMS.includes(pg.item), `${where}: item '${pg.item}' 없음`);
  assert.ok(Number.isInteger(pg.mood) && pg.mood >= -2 && pg.mood <= 2, `${where}: mood 범위`);
  assert.ok(pg.text.length > 20 && pg.say.length > 4, `${where}: 본문/속마음`);
  const keys = (pg.props || []).map(([k]) => k);
  for (const k of keys) assert.ok(PROPS[k], `${where}: 소품 '${k}' 없음`);
  assert.equal((pg.clues || []).length, 2, `${where}: 단서는 2개`);
  for (const c of pg.clues) {
    assert.ok(c.on === 'person' || c.on === 'sky' || keys.includes(c.on), `${where}: 단서 위치 '${c.on}'가 장면에 없음`);
    assert.ok(c.label && c.obs && Array.isArray(c.q), `${where}: 단서 필드`);
    for (const qi of c.q) assert.ok(qi >= 0 && qi <= 3, `${where}: 질문 번호`);
  }
  for (const e of pg.extra || []) assert.ok(GROUPS.includes(e.group), `${where}: extra group`);
}

for (const s of SCENARIOS) {
  test(`시나리오 ${s.no}. ${s.title}`, () => {
    assert.ok(BACKDROPS[s.backdrop], '배경 지형');
    assert.ok(SCENES[s.nightScene], '밤 장면');
    assert.ok(s.problem.length >= 3 && s.questions.length === 4, '문제 원문·질문 4개');
    assert.ok(s.facts.length >= 2 && s.facts.every((f) => f.src?.title && /^https:\/\//.test(f.src.url)), '사실마다 출처(URL)');
    assert.ok(s.names.filter(([, g]) => g === 'f').length >= 4 && s.names.filter(([, g]) => g === 'm').length >= 4, '이름 풀');
    assert.ok(!s.morning && !s.evening, '아침·저녁은 사람마다 따로(공통 장면 없음)');
    assert.ok(s.jobs.length >= 6 && s.jobs.length <= MAX_CAST, `직업 6~${MAX_CAST}개(룰렛 칸 수와 같음): ${s.jobs.length}`);
    assert.equal(new Set(s.jobs.map((j) => j.id)).size, s.jobs.length, '직업 id 중복 없음');
    assert.equal(new Set(s.jobs.map((j) => j.name)).size, s.jobs.length, '직업 이름 중복 없음');
    assert.ok(['child', 'adult', 'elder'].every((g) => s.jobs.some((j) => j.group === g)), '세 나이대 모두 등장');
    const student = s.jobs.find((j) => j.group === 'child' && /중3|9학년/.test(j.name));
    assert.ok(student && student.ageRange?.[0] === 14 && student.ageRange?.[1] === 15, '중3 또래 학생(14~15살)이 있음');
    for (const j of s.jobs) {
      assert.ok(GROUPS.includes(j.group), `${j.id} 나이대`);
      if (j.ageRange) {
        const [a0, a1] = j.ageRange;
        assert.ok(a0 <= a1 && a0 >= 10 && a1 <= 81, `${j.id} 나이 범위`);
      }
      assert.ok(HATS.includes(j.attire.hat) && ITEMS.includes(j.attire.item), `${j.id} 옷차림`);
      checkPage(`${s.id}/${j.id}/morning`, j.morning);
      checkPage(`${s.id}/${j.id}/evening`, j.evening);
      assert.equal(j.pages.length, 2);
      j.pages.forEach((pg, i) => checkPage(`${s.id}/${j.id}/${i}`, pg));
      assert.ok(j.interview.hard && j.interview.wish && j.interview.clue?.obs, `${j.id} 인터뷰`);
      assert.ok(j.interview.need && /기$/.test(j.interview.why) && j.interview.hmw, `${j.id} 예시 답안(need·why·hmw)`);
    }
    const titles = s.jobs.flatMap((j) => [j.morning.title, j.evening.title, ...j.pages.map((p) => p.title)]);
    assert.equal(new Set(titles).size, titles.length, '사람마다 장면 제목이 모두 다름');
    assert.equal(new Set(s.hobbies.map((h) => h.id)).size, s.hobbies.length, '취미 id 중복 없음');
    for (const h of s.hobbies) checkPage(`${s.id}/hobby/${h.id}`, h.page);
    // 취미는 직업마다 그 사람의 하루에 어울리는 것만 1~2개 묶는다. 묶이지 않은 취미는 두지 않는다
    for (const j of s.jobs) {
      assert.ok(Array.isArray(j.hobbies) && j.hobbies.length >= 1 && j.hobbies.length <= 2, `${j.id}: 취미 1~2개`);
      for (const id of j.hobbies) assert.ok(s.hobbies.some((h) => h.id === id), `${j.id}: 없는 취미 ${id}`);
    }
    const bound = new Set(s.jobs.flatMap((j) => j.hobbies));
    for (const h of s.hobbies) assert.ok(bound.has(h.id), `어느 직업에도 묶이지 않은 취미 ${h.id}`);
    // 하루 시간표: 직업 장면 4개와 고를 수 있는 취미 장면이 같은 시각에 겹치지 않는다
    for (const j of s.jobs) {
      const times = [j.morning.t, ...j.pages.map((p) => p.t), j.evening.t];
      assert.equal(new Set(times).size, 4, `${j.id}: 직업 장면 시각 중복 ${times}`);
      for (const id of j.hobbies) {
        const h = s.hobbies.find((x) => x.id === id);
        assert.ok(!times.includes(h.page.t), `${j.id}+${id}: 취미 장면이 ${h.page.t}에 다른 장면과 겹침`);
      }
    }
    // 같은 문제 안에서 두 사람의 '필요'가 같으면 하루가 겹친다는 뜻
    assert.equal(new Set(s.jobs.map((j) => j.interview.need)).size, s.jobs.length, '필요 문장 중복 없음');
    assert.ok(s.names.filter(([, g]) => g === 'f').length >= 7 && s.names.filter(([, g]) => g === 'm').length >= 7, '이름 풀(성별마다 7개 이상)');
  });

  test(`시나리오 ${s.no}: 한 룰렛의 사람들은 직업·취미·이름이 모두 다르다`, () => {
    const n = castSize(s);
    for (let seed = 1; seed <= 300; seed++) {
      const cast = generateCast(s, seed * 104729);
      assert.equal(cast.length, n);
      assert.equal(new Set(cast.map((p) => p.jobId)).size, n, `seed ${seed}: 직업 중복`);
      assert.equal(new Set(cast.map((p) => p.hobbyId)).size, n, `seed ${seed}: 취미 중복`);
      assert.equal(new Set(cast.map((p) => p.name)).size, n, `seed ${seed}: 이름 중복`);
      for (const p of cast) {
        const job = s.jobs.find((j) => j.id === p.jobId);
        const hobby = s.hobbies.find((h) => h.id === p.hobbyId);
        assert.ok(hobbyAllowed(hobby, job), `seed ${seed}: ${p.jobName}에게 맞지 않는 취미 ${p.hobbyName}`);
        assert.ok(s.names.some(([n, g]) => n === p.name && g === p.g), `seed ${seed}: 이름과 성별`);
        if (job.g) assert.equal(p.g, job.g, `seed ${seed}: ${job.name} 성별 고정`);
        const [a0, a1] = job.ageRange || AGE[p.group];
        assert.ok(p.age >= a0 && p.age <= a1, `seed ${seed}: ${job.name} 나이 ${p.age}`);
      }
    }
  });

  test(`시나리오 ${s.no}: 모든 인물의 하루를 조립·렌더링할 수 있다`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const p of generateCast(s, seed * 7919)) {
        const pages = composeDay(s, p);
        for (const pg of pages) {
          for (const field of [pg.title, pg.text, pg.say, ...pg.clues.map((c) => c.obs + c.label)]) {
            assert.ok(!/[{}]/.test(field), `남은 토큰: ${field}`);
            assert.ok(!/undefined|NaN/.test(field), `빈 값: ${field}`);
          }
          const { svg, anchors } = renderScene(pg, s, p);
          assert.ok(pg.no === 6 || pg.t <= pages[pg.no].t, `시간순: ${pg.t} → ${pages[pg.no]?.t}`);
          assert.ok(svg.startsWith('<svg') && svg.length > 500);
          for (const c of pg.clues) assert.ok(anchors[c.on], `단서 좌표 ${c.on}`);
        }
      }
    }
  });
}
