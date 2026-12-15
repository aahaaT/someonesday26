// @ts-check
/**
 * 인물의 하루를 6장짜리 스토리북으로 조립한다.
 * 직업 장면 4장(아침·장면 2개·저녁) + 취미 장면 1장을 시각 순서로 놓고, 마지막 6장은 잠들기 전 인터뷰.
 * 장 이름(아침·오전·오후·해질녘·저녁·잠들기 전)은 놓인 순서대로 붙는다 → 같은 룰렛의 사람들은 하루 6장이 모두 다르다.
 */
import { josa } from './josa.js';

export const SLOTS = ['아침', '오전', '오후', '해질녘', '저녁', '잠들기 전'];
export const MOODS = [
  { v: -2, label: '매우 힘들어요' },
  { v: -1, label: '힘들어요' },
  { v: 0, label: '그저 그래요' },
  { v: 1, label: '괜찮아요' },
  { v: 2, label: '즐거워요' },
];

/** 템플릿 채우기: {n} {n:은} {n:이} {n:을} {n:의} {n:에게} {a} {j} {h} */
export function fill(text, p) {
  return String(text).replace(/\{(\w)(?::([가-힣]+))?\}/g, (_, k, ps) => {
    const base = k === 'n' ? p.title : k === 'a' ? `${p.age}살` : k === 'j' ? p.jobName : k === 'h' ? p.hobbyName : '';
    if (!ps) return base;
    if (ps === '의' || ps === '에게' || ps === '도' || ps === '만') return base + ps;
    return josa(base, ps);
  });
}

function makeClues(page, pageNo) {
  return (page.clues || []).map((c, i) => ({ ...c, id: `p${pageNo}c${i}` }));
}

/** 마지막 장면보다 30분 뒤(최소 base, 최대 23:50) */
function laterThan(last, base) {
  const [h, m] = last.split(':').map(Number);
  const t = Math.min(h * 60 + m + 30, 23 * 60 + 50);
  const out = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  return out > base ? out : base;
}

/**
 * @param {any} scen
 * @param {import('./persona.js').Persona} p
 * @returns {Array<any>} 6장의 페이지
 */
export function composeDay(scen, p) {
  const job = scen.jobs.find((j) => j.id === p.jobId);
  const hobby = scen.hobbies.find((h) => h.id === p.hobbyId);
  const iv = job.interview;
  const interview = {
    t: '21:30', title: '잠들기 전, 마음속 이야기', scene: scen.nightScene || 'indoor', w: 'night', x: 54, pose: 'sit',
    props: [['lamp', 34], ['stool', 80]],
    text: `하루를 마친 {n:에게} 물었어요. “오늘 가장 힘들었던 순간은 언제였어요?” 그리고 이렇게 덧붙였어요. “무엇이 달라지면 좋겠어요?” {n:은} ${josa(job.name, '으로')} 보낸 하루를 천천히 떠올렸어요.`,
    say: `${iv.hard} …${iv.wish}`,
    mood: iv.mood,
    interview: true,
    clues: [{ on: 'person', ...iv.clue }, { on: 'lamp', label: '하루를 돌아보는 시간', obs: '인터뷰에서 들은 말은 관찰한 장면보다 마음을 더 잘 보여 줘요. 말 그대로 받아 적어 두세요.', q: [] }],
  };
  const legacy = p.group === 'teen' ? 'child' : p.group; // 예전 데이터(나이대 공통 장면)와도 호환
  // 사람마다 하루의 시각이 달라서(새벽 요가, 늦은 밤 퇴근 등) 시간순으로 다시 정렬한다. 인터뷰는 늘 마지막.
  const day = [job.morning || scen.morning?.[legacy], job.pages[0], job.pages[1], hobby.page, job.evening || scen.evening?.[legacy]]
    .map((pg, k) => ({ pg, k }))
    .sort((a, b) => a.pg.t.localeCompare(b.pg.t) || a.k - b.k)
    .map(({ pg }) => pg);
  interview.t = laterThan(day.at(-1).t, '21:30');
  const raw = [...day, interview];
  return raw.map((pg, i) => ({
    ...pg,
    no: i + 1,
    slot: SLOTS[i],
    title: fill(pg.title, p),
    text: fill(pg.text, p),
    say: fill(pg.say, p),
    clues: makeClues(pg, i + 1).map((c) => ({ ...c, label: fill(c.label, p), obs: fill(c.obs, p) })),
  }));
}

/** 추측(학생) vs 실제(인터뷰로 확인) 감정 비교 분석 */
export function analyzeJourney(pages, guesses) {
  const actual = pages.map((p) => p.mood);
  const lowest = Math.min(...actual);
  const lowIdx = actual.map((v, i) => (v === lowest ? i : -1)).filter((i) => i >= 0);
  const gaps = actual.map((v, i) => (guesses[i] == null ? null : Math.abs(v - guesses[i])));
  const known = gaps.filter((g) => g != null);
  const maxGap = known.length ? Math.max(...known) : 0;
  const gapIdx = gaps.map((g, i) => (g === maxGap && maxGap > 0 ? i : -1)).filter((i) => i >= 0);
  const exact = gaps.filter((g) => g === 0).length;
  const avg = actual.reduce((a, b) => a + b, 0) / actual.length;
  return { actual, lowest, lowIdx, gaps, maxGap, gapIdx, exact, answered: known.length, avg };
}
