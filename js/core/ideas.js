// @ts-check
/**
 * 아이디어 발상 도구 — 문제 정의(필요)에서 출발해 실현 가능한 아이디어를 2가지 이상 낸다.
 *  - SCAMPER: 일곱 가지 질문 중 하나를 골라 생각한다.
 *  - 강제결합법: 문제의 대상과 관계없어 보이는 물건 카드를 억지로 이어 본다.
 * 아이디어마다 적정기술 조건(현지 재료, 싼 값, 마을에서 고치기, 쓰기 쉬움)을 확인한다.
 * 브라우저·서버가 함께 쓴다.
 */

export const IDEA_LIMITS = { text: 80, max: 6 };
/** 개인 단계에서 내는 아이디어 수(모둠 단계에서 2가지 이상으로 재구성한다) */
export const IDEA_SOLO = 1;

export const TOOLS = {
  scamper: { name: 'SCAMPER', short: '일곱 가지 질문으로 바꿔 생각하기' },
  force: { name: '강제결합법', short: '관계없는 물건과 억지로 이어 보기' },
};

export const SCAMPER = [
  { key: 'S', name: '바꾸기', q: '다른 재료·에너지·사람으로 바꾸면?' },
  { key: 'C', name: '합치기', q: '이미 있는 두 물건이나 기능을 합치면?' },
  { key: 'A', name: '빌려오기', q: '자연이나 다른 곳의 방법을 빌려오면?' },
  { key: 'M', name: '크기·모양 바꾸기', q: '더 크게·작게·높게·가볍게 바꾸면?' },
  { key: 'P', name: '다르게 쓰기', q: '마을에 이미 있는 물건을 다른 데 쓰면?' },
  { key: 'E', name: '빼기', q: '없어도 되는 부분이나 일을 빼면?' },
  { key: 'R', name: '뒤집기', q: '순서·방향·위치를 바꾸거나 거꾸로 하면?' },
];

/** 문제마다 강제결합법의 '대상' */
export const FORCE_TARGET = { LA: '채반(건조대)', MN: '화분·작은 온실', LS: '화덕', UG: '빗물 통', IN: '랜턴·전기', SE: '스위치·전등', SW: '분리수거함' };

/** 관계없어 보이는 물건 카드 */
const FORCE_CARDS = ['우산', '해바라기', '거북이 등껍질', '자전거 바퀴', '모래시계', '텐트', '선풍기', '바구니', '페트병', '대나무',
  '거울', '스펀지', '신호등', '알람 시계', '풍선', '용수철', '자석', '지퍼', '서랍', '깔때기', '고무줄', '종', '손수레', '낙하산', '연',
  '물레방아', '해시계', '선인장', '보온병', '도르래', '저울', '빨대', '책갈피', '돋보기', '부채', '양동이', '사다리', '나침반'];

export const CONDS = [
  { key: 'local', name: '현지 재료' },
  { key: 'cheap', name: '싼 값' },
  { key: 'fix', name: '마을에서 고치기' },
  { key: 'easy', name: '쓰기 쉬움' },
];

/** 카드 두 장 뽑기(겹치지 않게) */
export function drawCards(rnd = Math.random, n = 2) {
  const pool = [...FORCE_CARDS];
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}

/**
 * 아이디어 정리: [{ t: 글, g: 나온 곳(SCAMPER 글자 또는 '대상 + 카드'), c: 만족한 조건 }]
 * @param {any} list
 */
export function cleanIdeas(list) {
  if (!Array.isArray(list)) return [];
  const keys = new Set(CONDS.map((c) => c.key));
  return list.filter((x) => x && typeof x.t === 'string' && x.t.trim()).slice(0, IDEA_LIMITS.max).map((x) => ({
    t: x.t.trim().slice(0, IDEA_LIMITS.text),
    g: typeof x.g === 'string' ? x.g.slice(0, 40) : '',
    c: Array.isArray(x.c) ? [...new Set(x.c.filter((k) => keys.has(k)))] : [],
  }));
}

/** 아이디어가 나온 곳을 사람이 읽는 말로: 'S' → 'S 바꾸기' */
export function ideaSource(g) {
  const s = SCAMPER.find((x) => x.key === g);
  return s ? `${s.key} ${s.name}` : g;
}

/**
 * 인터뷰의 바람 → 예시 아이디어 한 줄 ('…건조대가 있으면 좋겠어요' → '…건조대')
 * @param {string} wish
 */
export function sampleIdea(wish) {
  const w = String(wish || '').split(/[.!]\s/)[0].replace(/[.!]+$/, '').trim();
  let m;
  if ((m = w.match(/^(.+?) ?(이|가|게) (?:있(?:으|다)면|있었으면) (?:정말 )?좋겠어/))) return m[2] === '게' ? `${m[1]} 장치` : m[1];
  if ((m = w.match(/^(.+?)(?:이|가) 필요해/))) return m[1];
  if ((m = w.match(/^(.+(?:화덕|방법|사무실))(?:이)?면 (?:정말 )?좋겠어/))) return m[1];
  if ((m = w.match(/^(.+ 수 있)(?:으면|다면) (?:정말 )?좋겠어/))) return `${m[1]}는 방법`;
  if ((m = w.match(/^(.+?)(았|었|였)?(?:으)?면 (?:정말 )?좋겠어/))) return `${m[1]}${m[2] === '였' ? '이' : ''}게 하는 방법`;
  if ((m = w.match(/^(.+?)했으면 해/))) return `${m[1]}하게 하는 방법`;
  if ((m = w.match(/^(.+)고 싶어/))) return `${m[1]}기`;
  return '';
}
