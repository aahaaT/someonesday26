// @ts-check
/**
 * 교사 화면용 데이터
 *  - studentSnapshot: 학생 기기의 상태 → 서버에 보낼 작은 요약(문장 전체 대신 숫자·선택 위주)
 *  - aggregate: 반 학생들의 요약 → 교사 화면 그래프용 집계
 * 둘 다 순수 함수라서 테스트하기 쉽고, 서버도 같은 정리 함수(cleanSnapshot)를 쓴다.
 */
import { lintDefine, completeness, povSentence } from './define.js';
import { SLOTS } from './story.js';
import { TOOLS, IDEA_LIMITS, cleanIdeas } from './ideas.js';
import { teamWorkSummary, TW_LIMITS } from './teamwork.js';

const ideasOf = (d) => cleanIdeas(d.ideas);

export const FLOW = ['start', 'roulette', 'story', 'journey', 'define', 'report', 'gallery'];
export const FLOW_LABEL = ['문제 고르기', '룰렛', '하루 스토리북', '감정 곡선', '문제 찾기', '보고서', '갤러리'];
export const VERDICTS = { keep: '유지', fix: '고침', drop: '버림' };

/** 수업 코드 정리: 영문·숫자·- 2~24자, 대문자로(브라우저와 서버가 함께 씀) */
export function normClass(v) {
  const c = String(v || '').trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{1,23}$/.test(c) ? c : '';
}

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const int = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : lo);
const bool = (v) => v === true;

/**
 * @param {any} S 앱 상태
 * @param {{scen:any, persona:any, pages:any[], sess:any, sketch?:boolean}|null} cur 지금 탐험 중인 인물(없으면 null). sketch: 이 인물의 아이디어 스케치가 기기에 있는지
 */
export function studentSnapshot(S, cur) {
  const viewIdx = FLOW.indexOf(S.view);
  const base = {
    name: str(S.student, 30),
    view: viewIdx < 0 ? 0 : viewIdx,
    scen: '', pc: '', job: '',
    step: 0, clues: 0, revealed: 0, exact: 0,
    problem: -1, ideas: 0, tool: '', cond2: false, pct: 0, solWarn: 0, pov: '',
    imp: null, park: null, felt: false, asks: 0, asksOpen: 0,
    sk: false, // 개인 아이디어 스케치(종이 사진 포함)
    grp: teamWorkSummary(S.teamWork, { sketch: !!(S.teamWork && S.teamWork.sk) }), // 모둠 활동(이 기기에서 모둠 대표로 썼을 때)
    at: Date.now(),
  };
  const scenId = S.scenId;
  if (scenId) {
    base.felt = !!(S.felt && S.felt[scenId]);
    const pk = S.park && S.park[scenId];
    base.park = pk ? { has: !!pk.text, verdict: '' } : null;
  }
  if (!cur || !cur.persona) return base;
  const { scen, persona: p, pages, sess } = cur;
  const d = sess.define;
  const furthest = sess.problem != null ? 4 : sess.revealed[5] ? 3 : 2; // 기기 안의 진행 기록으로 확인되는 가장 먼 단계
  const imp = S.imps && S.imps[p.code];
  return {
    ...base,
    scen: scen.code, pc: p.code, job: str(p.jobName, 40),
    step: Math.max(base.view, furthest),
    clues: Object.keys(sess.found || {}).length,
    revealed: sess.revealed.filter(Boolean).length,
    exact: pages.filter((pg, k) => sess.guesses[k] === pg.mood).length,
    problem: sess.problem ?? -1,
    ideas: ideasOf(d).length,
    tool: d.tool || '',
    cond2: ideasOf(d).some((x) => x.c.length >= 2),
    pct: completeness(lintDefine(d)),
    solWarn: d.solWarn || 0,
    pov: povSentence(d).slice(0, 240),
    imp: imp ? { job: !!imp.jobOk, tries: imp.tries || 0 } : null, // 첫 짐작이 맞았나, 몇 번째에 맞혔나
    park: base.park ? { has: base.park.has, verdict: (sess.parkReview && sess.parkReview.verdict) || '' } : null,
    asks: (sess.asks || []).length,
    asksOpen: (sess.asks || []).filter((a) => a.open).length,
    sk: cur.sketch ?? !!d.sketch,
  };
}

/** 서버에서 받은 요약을 믿지 않고 정리한다 */
export function cleanSnapshot(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const imp = r.imp && typeof r.imp === 'object' ? { job: bool(r.imp.job), tries: int(r.imp.tries, 0, 8) } : null;
  const park = r.park && typeof r.park === 'object' ? { has: bool(r.park.has), verdict: ['keep', 'fix', 'drop'].includes(r.park.verdict) ? r.park.verdict : '' } : null;
  return {
    name: str(r.name, 30),
    view: int(r.view, 0, FLOW.length - 1),
    scen: /^[A-Z]{2}$/.test(r.scen) ? r.scen : '',
    pc: typeof r.pc === 'string' && /^[A-Z]{2}-[0-9A-Z]+-[1-8]$/.test(r.pc) ? r.pc : '',
    job: str(r.job, 40),
    step: int(r.step, 0, FLOW.length - 1),
    clues: int(r.clues, 0, 12), revealed: int(r.revealed, 0, 6), exact: int(r.exact, 0, 6),
    problem: int(r.problem, -1, 5),
    ideas: int(r.ideas, 0, IDEA_LIMITS.max),
    tool: TOOLS[r.tool] ? r.tool : '',
    cond2: bool(r.cond2),
    pct: int(r.pct, 0, 100), solWarn: int(r.solWarn, 0, 999),
    pov: str(r.pov, 240),
    imp, park,
    felt: bool(r.felt),
    asks: int(r.asks, 0, 99), asksOpen: int(r.asksOpen, 0, 99),
    sk: bool(r.sk),
    grp: r.grp && typeof r.grp === 'object' ? { n: int(r.grp.n, 0, TW_LIMITS.ideas), pick: bool(r.grp.pick), spec: int(r.grp.spec, 0, 3) } : null,
    at: int(r.at, 0, 9e15),
  };
}

const count = (n) => Array.from({ length: n }, () => 0);

/** 반 전체 집계 */
export function aggregate(rows) {
  const steps = count(FLOW.length);
  const slots = count(SLOTS.length);
  const ideas = { none: 0, one: 0, cond2: 0, sk: 0, scamper: 0, force: 0 }; // 개인: 아이디어 1가지 + 스케치
  const grp = { n: 0, two: 0, one: 0, none: 0, pick: 0, spec: 0 }; // 모둠(창의성 기준): 재구성 아이디어 2가지 이상 / 1개 / 0개 → 선정 → 구체화(재료·작동·스케치 모두)
  const imp = { n: 0, jobMiss: 0, tries: 0, triesN: 0 }; // 첫 짐작이 빗나간 수, 맞힐 때까지 고른 횟수 합
  const park = { has: 0, none: 0, keep: 0, fix: 0, drop: 0 };
  let felt = 0, asks = 0, asksOpen = 0;
  for (const r of rows) {
    steps[r.step]++;
    if (r.problem >= 0) slots[r.problem]++;
    if (r.problem >= 0) {
      if (r.ideas >= 1) ideas.one++; else ideas.none++;
      if (r.cond2) ideas.cond2++;
      if (r.sk) ideas.sk++;
      if (r.tool) ideas[r.tool]++;
    }
    if (r.grp) {
      grp.n++;
      if (r.grp.n >= 2) grp.two++; else if (r.grp.n === 1) grp.one++; else grp.none++;
      if (r.grp.pick) grp.pick++;
      if (r.grp.spec >= 3) grp.spec++;
    }
    if (r.imp) { imp.n++; if (!r.imp.job) imp.jobMiss++; if (r.imp.tries) { imp.tries += r.imp.tries; imp.triesN++; } }
    if (r.park) { if (r.park.has) park.has++; else park.none++; if (r.park.verdict) park[r.park.verdict]++; }
    if (r.felt) felt++;
    asks += r.asks; asksOpen += r.asksOpen;
  }
  const warned = rows.filter((r) => r.solWarn > 0).sort((a, b) => b.solWarn - a.solWarn);
  return { n: rows.length, steps, slots, ideas, grp, imp, park, felt, asks, asksOpen, warned };
}
