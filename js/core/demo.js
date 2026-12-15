// @ts-check
/**
 * 체험판 예시 데이터 — 학번·이름 없이도 모든 단계를 둘러볼 수 있게 예시 학생의 탐험을 미리 채운다.
 *  - demoState(): 문제 7개마다 예시 탐험 하나(스토리북·감정 곡선·문제 정의·아이디어·보고서까지 끝낸 상태)
 *  - demoTeacherRows(): 교사 화면에 보일 예시 반 세 개(학생 28명, 모둠마다 문제 하나, 진행 정도가 저마다 다름)
 *  - demoReactionDocs(): 이 기기 갤러리에 보일 예시 이모티콘·친구 피드백
 * 순수 함수(테스트 대상). 인물·장면·인터뷰는 이야기 데이터에서 바로 만들어 낡지 않는다.
 */
import { SCENARIOS } from '../../data/index.js';
import { generateCast } from './persona.js';
import { composeDay, analyzeJourney } from './story.js';
import { initialState, newSession } from './store.js';
import { studentSnapshot } from './progress.js';
import { FORCE_TARGET, IDEA_SOLO } from './ideas.js';
import { cleanTeamWork } from './teamwork.js';

export const DEMO_SEED = 20261215;
export const DEMO_STUDENT = '30215 김하늘';

/**
 * 문제마다 예시 학생이 만난 사람(직업), 처음 떠오른 아이디어, 발상 도구로 낸 아이디어
 * ideas: [아이디어, 출처(SCAMPER 글자 또는 강제결합 카드), 만족한 적정기술 조건]. 개인 단계에서는 첫 번째 1가지만 쓴다(나머지는 예전 자료와 시험용)
 * @type {Record<string, {job:string, park:string, tool:string, ideas:[string, string, string[]][], verdict:string}>}
 */
export const DEMO_PLAN = {
  LA: { job: 'moringa', park: '햇빛을 거울로 모아 빨리 말리는 건조기', tool: 'scamper', verdict: 'fix', ideas: [
    ['비가 오면 레일을 따라 처마 밑으로 들어가는 바퀴 달린 채반', 'R', ['local', 'fix', 'easy']],
    ['대나무 틀에 비닐을 씌워 바람은 통하고 비는 막는 터널 건조대', 'C', ['local', 'cheap', 'fix']],
  ] },
  MN: { job: 'club', park: '스마트폰으로 온도를 보는 화분', tool: 'force', verdict: 'fix', ideas: [
    ['물탱크의 열로 밤에도 흙을 데우는 이중벽 새싹 상자', '보온병', ['cheap', 'easy']],
    ['흙이 마르면 작은 펌프가 물을 주고 LED로 알려 주는 화분', 'C', ['easy']],
  ] },
  LS: { job: 'duty', park: '연기를 빨아들이는 큰 환풍기', tool: 'scamper', verdict: 'drop', ideas: [
    ['흙과 벽돌로 불길을 굴뚝으로 모아 연기가 적은 로켓 화덕', 'S', ['local', 'cheap', 'fix']],
    ['아이 허리 높이에 맞춘 받침대와 불이 보이지 않는 덮개', 'M', ['local', 'easy']],
  ] },
  UG: { job: 'fetch', park: '물을 많이 싣는 바퀴 달린 물통', tool: 'scamper', verdict: 'fix', ideas: [
    ['지붕 홈통과 첫 빗물을 버리는 통, 뚜껑 있는 물탱크를 이은 장치', 'C', ['local', 'cheap', 'easy']],
    ['물탱크를 높은 받침대에 올려 수도꼭지로 바로 받기', 'M', ['local', 'easy', 'fix']],
  ] },
  IN: { job: 'student', park: '나만 쓰는 태양광 충전기', tool: 'force', verdict: 'fix', ideas: [
    ['페달을 밟으면 공부방 조명을 충전하는 마을 공부방', '자전거 바퀴', ['cheap', 'fix']],
    ['홍수에도 잠기지 않게 기둥 위에 올린 마을 태양광 충전소', 'M', ['easy', 'fix']],
  ] },
  SE: { job: 'student', park: '불 끄기 알림 포스터', tool: 'scamper', verdict: 'fix', ideas: [
    ['교실에 사람이 없으면 피에조부저가 울리고 LED가 깜빡이는 장치', 'C', ['cheap', 'easy']],
    ['태양전지로 충전해 쓰는 교실 전기 신호등(초록·노랑·빨강)', 'S', ['cheap', 'easy']],
  ] },
  SW: { job: 'student', park: '분리수거 방법을 적은 큰 안내판', tool: 'scamper', verdict: 'keep', ideas: [
    ['플라스틱 칸에 다른 것을 넣으면 삐 소리가 나는 분리수거함 뚜껑', 'C', ['cheap', 'easy']],
    ['맞게 넣을 때마다 LED 점수판이 올라가는 분리수거 게임', 'A', ['cheap', 'easy']],
  ] },
};

const clampMood = (v) => Math.max(-2, Math.min(2, v));
const castOf = (scen) => generateCast(scen, DEMO_SEED);

/** 예시 학생의 기분 추측: 대부분 맞히고 몇 장면은 한 칸 빗나간다 */
function guessesFor(pages, n) {
  return pages.map((pg, i) => clampMood(pg.mood + ((i + n) % 3 === 0 ? 1 : (i + n) % 5 === 1 ? -1 : 0)));
}

/** 그 문제의 발상 도구로 낸 아이디어 → 세션 형식 */
function ideasOf(scen, plan, count) {
  return plan.ideas.slice(0, count).map(([t, g, c]) => ({ t, g: g.length > 1 ? `${FORCE_TARGET[scen.code] || '대상'} + ${g}` : g, c }));
}

/**
 * 예시 탐험 하나
 * @param {any} scen
 * @param {any} p 인물
 * @param {{ level?: 'story'|'journey'|'define'|'report', ideas?: number, sketch?: boolean, n?: number, solWarn?: number, asks?: number, asksOpen?: number, keepUnfound?: boolean, firstGuess?: string, now?: number }} [o]
 *  sketch: 아이디어 스케치를 했는지(그림 자체는 화면 쪽 ui/demo.js가 그려 넣는다)
 */
export function exampleSession(scen, p, o = {}) {
  const { level = 'report', n = 0, now = 0 } = o;
  const plan = DEMO_PLAN[scen.code];
  const pages = composeDay(scen, p);
  const job = scen.jobs.find((j) => j.id === p.jobId);
  const L = ['story', 'journey', 'define', 'report'].indexOf(level);
  const shown = L === 0 ? 3 : 6; // 스토리북 중간이면 앞의 세 장만
  const all = guessesFor(pages, n);
  const guesses = all.map((g, i) => (i < shown ? g : null));
  const revealed = pages.map((_, i) => i < shown);
  const k = analyzeJourney(pages, all).lowIdx[0];
  /** @type {Record<string, boolean>} */
  const found = {};
  pages.forEach((pg, i) => {
    if (i >= shown) return;
    pg.clues.forEach((c, j) => {
      // 체험하는 사람이 직접 찾아볼 단서를 1장에 하나 남긴다(문제 장면의 단서는 모두 찾은 상태)
      if (o.keepUnfound && i === (k === 0 ? 1 : 0) && j === pg.clues.length - 1) return;
      found[c.id] = true;
    });
  });
  const s = newSession();
  const base = { ...s, page: 0, guesses, revealed, found, startedAt: now };
  if (L < 2) return base;
  const ideaCount = o.ideas ?? IDEA_SOLO;
  const define = {
    ...s.define,
    user: `${p.age}살 ${p.jobName} ${p.name}`,
    need: job.interview.need,
    insight: job.interview.why,
    clues: pages[k].clues.map((c) => c.id),
    tool: ideaCount ? plan.tool : '',
    ideas: ideasOf(scen, plan, ideaCount),
    solWarn: o.solWarn || 0,
    sketch: !!o.sketch && ideaCount > 0,
  };
  const asks = Array.from({ length: o.asks || 0 }, (_, i) => ({ q: `질문 ${i + 1}`, a: '(예시)', open: i < (o.asksOpen || 0), at: now }));
  const out = { ...base, problem: k, define, asks };
  if (L < 3) return out;
  const first = plan.ideas[0][0];
  return {
    ...out,
    parkReview: plan.verdict === 'keep'
      ? { verdict: 'keep', reason: `${job.interview.why} 때문에, 처음 생각처럼 바로 보여 주는 방법이 이 사람에게도 맞다.`, revised: '' }
      : plan.verdict === 'drop'
        ? { verdict: 'drop', reason: `${job.interview.why} 때문에, 처음 생각한 물건은 이 사람의 필요와 거리가 멀다.`, revised: '' }
        : { verdict: 'fix', reason: `${job.interview.why} 때문에, 처음 생각한 물건만으로는 부족하다.`, revised: first },
    impNote: `실루엣만 보고 ${o.firstGuess || '다른 직업'}일 거라고 짐작했는데 두 번째에야 맞혔다. 하루를 따라가 보니 ${job.interview.why} 때문에 힘들다는 걸 알았다.`,
  };
}

/** 실루엣만 보고 처음 고른(빗나간) 직업 */
function wrongJob(scen, p) {
  const i = scen.jobs.findIndex((j) => j.id === p.jobId);
  return scen.jobs[(i + 2) % scen.jobs.length];
}

/** 예시 학생이 문제마다 만난 사람 */
export function demoPersona(scen) {
  const cast = castOf(scen);
  return cast.find((p) => p.jobId === DEMO_PLAN[scen.code].job) || cast[0];
}

/**
 * 체험판 처음 상태: 예시 학생(30215 김하늘)이 일곱 문제를 모두 탐험해 보고서까지 만든 상태.
 * 첫 화면은 문제 고르기, 지금 문제는 ① 라오스 건조장치.
 */
export function demoState(now = Date.now()) {
  const S = initialState();
  /** @type {Record<string, any>} */
  const sessions = {}, park = {}, imps = {}, seen = {};
  SCENARIOS.forEach((scen, n) => {
    const p = demoPersona(scen);
    const plan = DEMO_PLAN[scen.code];
    const w = wrongJob(scen, p);
    sessions[p.code] = exampleSession(scen, p, { level: 'report', n, sketch: true, keepUnfound: true, firstGuess: w.name, now: now - (SCENARIOS.length - n) * 60000 });
    park[scen.id] = { text: plan.park, none: false, at: now };
    imps[p.code] = { job: w.id, firstName: w.name, tries: 2, wrong: [w.id], jobOk: false, at: now };
    seen[scen.id] = [p.jobId];
  });
  const first = SCENARIOS[0];
  return {
    ...S,
    view: 'start',
    student: DEMO_STUDENT,
    scenId: first.id,
    seed: DEMO_SEED,
    cur: demoPersona(first).code,
    sessions, park, imps, seen,
    teamCodes: `#예시 ${first.id}`, // 모둠 분석·갤러리에 예시 모둠원 4명
    teamWork: DEMO_TEAMWORK, // 예시 모둠(① 라오스)이 모둠 POV 합의 → 재구성 → 선정·구체화까지 마친 상태
  };
}

/**
 * 예시 모둠(① 라오스, 예시 학생 A~D)의 모둠 활동. 모둠원 아이디어는 모둠 분석 화면의 예시 데이터에서 온다.
 *  A 가공 담당: 마을 사람들이 직접 만들고 고치는 장치 / B 어르신: (필요) 꼬투리를 바닥에서 띄워 말리기
 *  C 중3 학생: 비가 오면 알아서 지붕이 닫히는 건조대 / D 과학 선생님: 마을 재료로 아이들이 만들고 고치는 건조기
 */
export const DEMO_TEAMWORK = cleanTeamWork({
  pov: { user: '우기에 잎과 꼬투리를 말려 파는 라오스 마을 사람들', need: '집을 비운 사이에도 말리던 것이 비를 피하고 바람으로 계속 마르는 것', insight: '소나기가 하루에도 여러 번 오는데, 일하러 간 사이에는 채반을 옮길 사람이 없기' },
  from: ['예시 학생 B', '예시 학생 C', '예시 학생 D'],
  ideas: [
    { t: '빗물이 작은 통에 고이면 그 무게로 비닐 덮개가 내려오는, 바닥에서 띄운 건조대', how: 'mix', src: ['예시 학생 B', '예시 학생 C'], c: ['local', 'cheap', 'easy'] },
    { t: '마을 대나무로 학생들이 만들고 고치는, 바람이 통하는 터널 건조기', how: 'mix', src: ['예시 학생 A', '예시 학생 D'], c: ['local', 'cheap', 'fix'] },
    { t: '터널 건조기 지붕을 헌 우산 천으로 바꿔 가볍게 접고 펴기', how: 'twist', src: ['예시 학생 D'], c: ['cheap', 'easy'] },
  ],
  pick: 0,
  why: '모둠원 셋의 공통 필요가 집에 아무도 없을 때 비를 피하는 것이었고, 전기 없이 빗물 무게로 저절로 닫혀서',
  parts: '대나무 기둥과 틀, 비닐 덮개, 빈 페트병 물통, 깔때기, 끈, 헌 자전거 바퀴(도르래), 그물망 선반',
  steps: ['아침에 잎을 그물망 선반에 펴 놓고 비닐 덮개를 걷어 올린다', '비가 오면 깔때기로 빗물이 페트병 통에 모인다', '통이 무거워지면 끈이 당겨져 비닐 덮개가 내려온다', '비가 그치면 통의 물을 비우고 덮개를 다시 올린다'],
  sk: true,
  at: 0,
});

/**
 * 예시 반 세 개. 실제 수업처럼 모둠(4명)마다 문제 하나를 골라 모둠원이 그 문제의 서로 다른 사람을 만난다.
 * 3-1: ①④⑦ 세 모둠, 3-2: ②⑥ 두 모둠(+ 이 기기의 예시 학생 30215 김하늘), 3-3: ③⑤ 두 모둠 → 문제 7개가 모두 나온다.
 */
export const DEMO_ME_CLASS = '3-2';
const CLASSES = [
  { cls: '3-1', groups: ['LA', 'UG', 'SW'], names: ['강민준', '김서연', '박도윤', '이하은', '정시우', '최지아', '한예준', '윤서아', '장주원', '임채원', '오건우', '서다인'] },
  { cls: '3-2', groups: ['MN', 'SE'], names: ['신유찬', '권나윤', '조하람', '배이안', '홍지호', '문채윤', '양시후', '송다온'] },
  { cls: '3-3', groups: ['LS', 'IN'], names: ['노은찬', '안서율', '유도하', '전하린', '곽태오', '남윤슬', '하준서', '엄소이'] },
];
// 학생마다 진행 정도·아이디어 수·해결책 경고·정체 확인·떠오른 아이디어 판단을 다르게(교사 화면 그래프가 고르게 보이게)
const LEVELS = ['report', 'report', 'define', 'report', 'journey', 'define', 'story', 'report', 'define', 'report', 'journey', 'define', 'report', 'story'];
const VIEWS = { story: 'story', journey: 'journey', define: 'define', report: 'gallery' };
const IDEAS = [1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0]; // 개인 아이디어(1가지)
const SKETCH = [1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0]; // 그중 스케치까지 한 학생
/** 모둠마다 모둠 대표 기기(보고서까지 간 첫 모둠원)의 모둠 활동 요약 — 창의성 기준(재구성 아이디어 수)이 고르게 보이게 */
const GROUP = [{ n: 3, pick: true, spec: 3 }, { n: 2, pick: true, spec: 2 }, { n: 1, pick: false, spec: 0 }, { n: 2, pick: true, spec: 3 }, { n: 2, pick: false, spec: 1 }, { n: 3, pick: true, spec: 1 }, { n: 0, pick: false, spec: 0 }];
const WARN = [0, 1, 3, 0, 0, 2, 0, 0, 4, 0, 0, 1, 0, 0];
const TRIES = [1, 2, 3, 2, 1, 4, 2, 1, 3, 2, 2, 1, 5, 0];
const VERDICT = { 0: 'keep', 1: 'fix', 7: 'drop', 9: 'fix', 12: 'keep' }; // 보고서까지 간 학생의 '처음 떠오른 아이디어 다시 보기'
const ASKS = [[3, 2], [2, 1], [0, 0], [3, 3], [0, 0], [1, 0], [0, 0], [2, 2], [1, 1], [3, 1], [0, 0], [2, 1], [1, 1], [0, 0]];

/** 교사 화면 예시 반: 세 반 학생 28명(모둠마다 문제 하나, 진행 정도가 저마다 다름) */
export function demoTeacherRows(now = Date.now()) {
  const out = [];
  let i = 0; // 반을 넘어 이어지는 학생 순번(진행 모양을 고르게 섞으려고)
  let g = 0; // 모둠 순번(반을 넘어)
  const rep = new Set(); // 모둠 활동 요약을 이미 붙인 모둠
  for (const { cls, groups, names } of CLASSES) {
    names.forEach((nm, k) => {
      const scen = SCENARIOS.find((s) => s.code === groups[Math.floor(k / 4)]);
      const cast = castOf(scen);
      const p = cast[(k % 4) + 1 < cast.length ? (k % 4) + 1 : 0]; // 모둠원은 서로 다른 사람(예시 학생이 만난 사람과도 다르게)
      const j = i % LEVELS.length;
      const level = /** @type {any} */ (LEVELS[j]);
      const sess = exampleSession(scen, p, { level, ideas: IDEAS[j], n: i, solWarn: WARN[j], asks: ASKS[j][0], asksOpen: ASKS[j][1], now });
      const tries = TRIES[j];
      const S = {
        ...initialState(), student: `3${cls.slice(2).padStart(2, '0')}${String(k + 1).padStart(2, '0')} ${nm}`, view: level === 'report' && i % 3 === 0 ? 'report' : VIEWS[level], scenId: scen.id, cur: p.code,
        felt: i % 3 === 2 ? {} : { [scen.id]: { at: now, result: null } },
        park: i % 4 === 3 ? { [scen.id]: { text: '', none: true, at: now } } : { [scen.id]: { text: DEMO_PLAN[scen.code].park, none: false, at: now } },
        imps: tries ? { [p.code]: { job: p.jobId, tries, jobOk: tries === 1, at: now } } : {},
      };
      if (VERDICT[j]) sess.parkReview = { verdict: VERDICT[j], reason: '(예시)', revised: '' };
      const snap = studentSnapshot(S, { scen, persona: p, pages: composeDay(scen, p), sess, sketch: !!SKETCH[j] && IDEAS[j] > 0 && level !== 'story' && level !== 'journey' });
      const gi = g + Math.floor(k / 4);
      if (level === 'report' && !rep.has(gi)) { rep.add(gi); snap.grp = GROUP[gi % GROUP.length]; }
      out.push({ dev: `demo${i + 1}`, cls, ...snap, at: now - (40 - i) * 45000, posted: level === 'report' ? 1 : 0 });
      i++;
    });
    g += groups.length;
  }
  return out;
}

const FB = [
  { g: '관찰한 장면에서 이유를 찾아서 설득력이 있어요', w: '누가 겪는 문제인지 나이나 하는 일을 조금 더 적어 주면 좋겠어요', m: '' },
  { g: '필요와 이유가 자연스럽게 이어져요', w: '', m: '만약 그 사람이 집에 없을 때라면 어떨까요?' },
  { g: '', w: '물건 이름은 빼고 필요만 쓰면 더 좋겠어요', m: '만약 돈이 거의 들지 않아야 한다면?' },
  { g: '나도 같은 장면이 제일 힘들어 보였어요', w: '', m: '만약 아이가 혼자 써야 한다면 어떨까요?' },
];
const RX = [['feel', 'same'], ['idea'], ['new', 'feel'], ['fire']];

/**
 * 이 기기 갤러리(체험판)에 보일 예시 반응·피드백 문서.
 * 예시 모둠원(갤러리의 team1~team4)이 서로의 문장과 내 문장('me')에 이모티콘과 피드백을 남긴 것처럼.
 * @returns {{id:string, data:any}[]}
 */
export function demoReactionDocs(now = Date.now()) {
  const codes = SCENARIOS.map((s) => s.code);
  return [1, 2, 3, 4].map((n) => {
    /** @type {Record<string, string[]>} */
    const r = {};
    /** @type {Record<string, any>} */
    const f = {};
    for (const code of codes) {
      for (const m of [1, 2, 3, 4]) if (m !== n && (m + n) % 2 === 1) r[`team${m}|${code}`] = RX[(m + n) % RX.length];
      r[`me|${code}`] = RX[n % RX.length];
      const target = (n % 4) + 1;
      if (target !== n) f[`team${target}|${code}`] = { ...FB[n % FB.length], at: now - n * 60000 };
      if (n <= 3) f[`me|${code}`] = { ...FB[(n + 1) % FB.length], at: now - n * 30000 };
    }
    return { id: `team${n}`, data: { v: 1, r, f } };
  });
}
