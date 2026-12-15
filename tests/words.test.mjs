// 모둠 분석 낱말 뽑기·핵심 필요 찾기
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractWords, teamWords, needCore, nounSetFrom } from '../js/core/words.js';
import { SCENARIOS } from '../data/index.js';

const has = (arr, ...ws) => ws.forEach((w) => assert.ok(arr.includes(w), `${w} 없음: ${arr.join(', ')}`));
const lacks = (arr, ...ws) => ws.forEach((w) => assert.ok(!arr.includes(w), `${w} 있으면 안 됨: ${arr.join(', ')}`));

test('조사·어미가 아니라 낱말 자체를 뽑는다(선생님 예시 문장)', () => {
  const need = extractWords('비가 와도 잎을 그 자리에서 계속 말리는 것');
  has(need, '비', '잎', '자리', '말리다');
  lacks(need, '와도', '것', '말리는', '자리에서', '그');
  const why = extractWords('소나기가 올 때마다 채반을 혼자 다 옮길 수 없어 잎이 젖고 곰팡이가 피기 때문이다');
  has(why, '소나기', '채반', '옮기다', '잎', '젖다', '곰팡이', '피다');
  lacks(why, '때마다', '때문', '때문이다', '수', '없다', '다');
});

test('명사+하다는 명사로, 줄어든 꼴은 원형으로', () => {
  has(extractWords('전기 없이 건조하는 방법'), '전기', '건조하다', '방법');
  has(extractWords('창문을 열어서 연기를 빼고 불편해서'), '창문', '연기', '불편하다');
  has(extractWords('켜져 있는 불이 섞여 버려진다'), '켜지다', '불', '섞이다');
  has(extractWords('채반을 말려서 옮겨야 한다'), '채반', '말리다', '옮기다');
  has(extractWords('날씨가 더워서 아이들이 지친다'), '날씨', '덥다', '아이');
  has(extractWords('통을 비워도 금방 차는 것'), '통', '비우다');
});

test('해요체로 써도 낱말은 같다', () => {
  const w = extractWords('비가 오면 잎이 젖어서 곰팡이가 피거든요. 혼자 옮기기 힘들어요');
  has(w, '비', '잎', '젖다', '곰팡이', '피다', '혼자');
  lacks(w, '피거든요', '힘들어요');
});

test('받침 ㄴ·ㄹ로 끝나는 명사를 동사로 잘못 읽지 않는다', () => {
  const w = extractWords('빗물을 모아 두는 시간 동안 마을 주변 짐칸 순간', nounSetFrom(['빗물이', '시간이', '마을에', '주변을', '짐칸에', '순간에']));
  has(w, '빗물', '시간', '마을', '주변', '짐칸', '순간');
  for (const x of w) assert.ok(!/[가-힣]다$/.test(x) || ['모으다', '두다'].includes(x), x);
});

test('모든 문제의 인터뷰 문장에서 이상한 꼴(…다다, …었다, …요)이 나오지 않는다', () => {
  const walk = (o, out) => { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach((v) => walk(v, out)); return out; };
  for (const s of SCENARIOS) {
    const nouns = nounSetFrom(walk(s, []));
    for (const j of s.jobs) {
      for (const w of [...extractWords(j.interview.need, nouns), ...extractWords(j.interview.why, nouns)]) {
        assert.ok(!/(다다|었다|았다|였다|요)$/.test(w), `${s.code} ${w}`);
        assert.ok(/^[가-힣A-Z]+$/.test(w), w);
      }
    }
  }
});

test('모둠 낱말은 쓴 사람 수로 센다(한 사람이 여러 번 써도 1명)', () => {
  const rows = teamWords([
    ['비가 와도 잎을 말리는 것', '소나기 때문에 잎이 젖기'],
    ['비를 피해 잎을 지키는 것', '잎이 젖고 잎이 썩기'],
    ['전기 없이 말리는 것', '전기 요금이 비싸기'],
  ]);
  const get = (w) => rows.find((r) => r.w === w);
  assert.equal(get('잎').members, 2);
  assert.equal(get('잎').count, 5);
  assert.equal(get('말리다').members, 2);
  assert.equal(rows[0].w, '잎', '가장 많은 사람이 쓴 낱말이 먼저');
});

test('필요 문장의 핵심 구절: 조건을 빼고 어떻게 할지를 강조', () => {
  assert.deepEqual(needCore('비가 와도 잎을 그 자리에서 계속 말리는 것'), { pre: '비가 와도 잎을', core: '그 자리에서 계속 말리는 것' });
  assert.equal(needCore('집에 아무도 없을 때도 말리던 잎이 비를 피하는 것').core, '말리던 잎이 비를 피하는 것');
  assert.equal(needCore('시장까지 옮기는 동안에도 말린 농산물이 젖지 않는 것').core, '말린 농산물이 젖지 않는 것');
  assert.equal(needCore('키가 작아도 불씨나 뜨거운 김에 다치지 않고 부엌일을 돕는 것').core, '불씨나 뜨거운 김에 다치지 않고 부엌일을 돕는 것');
  assert.equal(needCore('비가 오면 자동으로 덮이는 건조대').core, '자동으로 덮이는 건조대');
});

test('핵심 구절: 조건이 없거나 짧으면 문장 전체, "써도 될 만큼"은 조건이 아님', () => {
  assert.deepEqual(needCore('적은 땔감으로 수백 명의 밥을 짓는 것'), { pre: '', core: '적은 땔감으로 수백 명의 밥을 짓는 것' });
  assert.equal(needCore('모은 빗물을 가게에서 써도 될 만큼 깨끗하게 지키는 것').pre, '');
  assert.equal(needCore('짠 우유를 시원하게 보관하는 것').pre, '');
  assert.deepEqual(needCore('비가 와도'), { pre: '', core: '비가 와도' });
  assert.deepEqual(needCore(''), { pre: '', core: '' });
  // 앞부분과 핵심을 이으면 원래 문장
  for (const s of SCENARIOS) for (const j of s.jobs) {
    const { pre, core } = needCore(j.interview.need);
    assert.equal((pre ? `${pre} ` : '') + core, j.interview.need);
  }
});

// ── 짧은 공유 코드
import { parseStudent, shortCode, kstStamp, matchShare, normCode, cleanShare, shareSig, isLongCode } from '../js/core/share.js';

test('짧은 공유 코드: 처음부터 "학번 이름"', () => {
  assert.deepEqual(parseStudent('30215 김하늘'), { sid: '30215', name: '김하늘' });
  assert.deepEqual(parseStudent('김하늘(30215)'), { sid: '30215', name: '김하늘' });
  assert.deepEqual(parseStudent(''), { sid: '', name: '' });
  const at = Date.UTC(2026, 11, 8, 5, 32); // 한국 시간 12월 8일 14:32
  assert.equal(kstStamp(at), '12081432');
  assert.equal(shortCode({ sid: '30215', name: '김하늘' }), '30215 김하늘');
  assert.equal(shortCode({}), '학생');
  assert.equal(normCode(' 30215 김하늘 12081432 '), '30215-김하늘-12081432');
  assert.ok(isLongCode('SD1.abc') && !isLongCode('30215'));
});

test('공유 코드 찾기: 인물 코드 → "학번 이름"(가장 최근) → 학번만 → 이름만, 예전 시각 코드도', () => {
  const items = [
    { code: '30215-김하늘-12081432', sid: '30215', name: '김하늘', at: Date.UTC(2026, 11, 8, 5, 32) },
    { code: '30215-김하늘-12081501', sid: '30215', name: '김하늘', at: Date.UTC(2026, 11, 8, 6, 1) },
    { code: '30216-이준-12081440', sid: '30216', name: '이준', at: Date.UTC(2026, 11, 8, 5, 40) },
  ];
  assert.equal(matchShare(items, '30215-김하늘-12081432').at, items[0].at);
  assert.equal(matchShare(items, '30215 12081432').at, items[0].at);
  assert.equal(matchShare(items, '30215').code, '30215-김하늘-12081501', '학번만 넣으면 가장 최근');
  assert.equal(matchShare(items, '이준').sid, '30216');
  assert.equal(matchShare(items, '99999'), null);
  assert.equal(matchShare(items, ''), null);
  // 새 코드: 같은 학생이 여러 보고서를 올리면 '학번 이름'은 가장 최근 것, 반 목록에서 고른 줄은 그 인물의 것
  const now = [
    { code: '30215 김하늘', sid: '30215', name: '김하늘', at: 10, pc: 'LA-ABC-1' },
    { code: '30215 김하늘', sid: '30215', name: '김하늘', at: 20, pc: 'MN-XYZ-2' },
  ];
  assert.equal(matchShare(now, '30215 김하늘').pc, 'MN-XYZ-2', '가장 최근 보고서');
  assert.equal(matchShare(now, '30215 김하늘 LA-ABC-1').pc, 'LA-ABC-1', '인물 코드가 붙으면 그 보고서');
  assert.equal(matchShare(now, '30215 김하늘 ZZ-NOP-3').pc, 'MN-XYZ-2', '없는 인물이면 학번 이름으로');
});

test('공유 내용 정리: 모양이 틀린 값은 버리고 아이디어는 다듬는다', () => {
  assert.equal(cleanShare({ c: '<script>' }), null);
  const o = cleanShare({ s: 'laos-dryer', c: 'la-2k7q3mz-1', n: 'x'.repeat(99), g: [0, 9, -1], id: [{ t: '  지붕 채반  ', g: 'C', c: ['local', 'hack'] }, { t: '' }], tl: 'hack', u: 1 });
  assert.equal(o.c, 'LA-2K7Q3MZ-1');
  assert.equal(o.n.length, 40);
  assert.deepEqual(o.g, [0, null, -1]);
  assert.deepEqual(o.id, [{ t: '지붕 채반', g: 'C', c: ['local'] }]);
  assert.equal(o.tl, '');
  assert.equal(o.u, '');
  assert.equal(shareSig({ a: 1, t: 1 }), shareSig({ a: 1, t: 2 }), '시각만 다르면 같은 지문');
  assert.notEqual(shareSig({ a: 1 }), shareSig({ a: 2 }));
});

test('needCore: "상관없이"도 조건으로 본다', () => {
  assert.deepEqual(needCore('날씨와 상관없이 같은 색과 향으로 잎을 말리는 것'), { pre: '날씨와 상관없이', core: '같은 색과 향으로 잎을 말리는 것' });
});

test('예시 학생 아이디어: 바람 문장을 아이디어 한 줄로', async () => {
  const { sampleIdea } = await import('../js/ui/team.js').catch(() => ({ sampleIdea: null }));
  if (!sampleIdea) return; // 브라우저 전용 모듈이면 건너뜀
  assert.equal(sampleIdea('비가 오면 알아서 지붕이 닫히는 건조대가 있으면 좋겠어요!'), '비가 오면 알아서 지붕이 닫히는 건조대');
  assert.equal(sampleIdea('비가 와도, 해가 너무 세도 늘 같은 품질로 말릴 수 있으면 좋겠어요.'), '비가 와도, 해가 너무 세도 늘 같은 품질로 말릴 수 있는 방법');
  assert.equal(sampleIdea('나갈 때 버튼 하나만 누르면 다 꺼지는 게 있으면 좋겠어요.'), '나갈 때 버튼 하나만 누르면 다 꺼지는 장치');
});
