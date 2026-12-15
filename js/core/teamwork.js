// @ts-check
/**
 * 모둠 활동 — 모둠 분석 화면 아래에서 모둠 대표 기기 하나로 함께 쓴다.
 *  ① 모둠 POV 합의: 모둠원의 핵심 필요를 보고 한 문장으로 합친다(근거로 삼은 모둠원 표시).
 *  ② 아이디어 재구성: 모둠원 아이디어(1인 1가지 + 스케치)를 합치거나 바꿔 2가지 이상 만든다 → 창의성 평가 기준.
 *  ③ 선정·구체화: 하나를 골라 이유를 적고, 현지 재료와 부품, 작동 방법(사용 순서), 모둠 스케치로 구체화한다.
 * 순수 로직(테스트 대상). 그림(모둠 스케치)은 sketch 저장소의 'team' 칸에 따로 둔다.
 */
import { povSentence, lintDefine } from './define.js';
import { CONDS } from './ideas.js';

export const TW_LIMITS = { field: 90, idea: 80, ideas: 6, why: 120, parts: 300, step: 80, steps: 5, from: 8 };
/** 재구성 방법 */
export const HOW = { mix: '합치기(결합)', twist: '바꾸기(변형)', new: '새로 떠올림' };
const CKEYS = CONDS.map((c) => c.key);

const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const strs = (a, n, max) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').map((x) => x.slice(0, max)) : []).slice(0, n);

/** 빈 모둠 활동 */
export function newTeamWork() {
  return { pov: { user: '', need: '', insight: '' }, from: /** @type {string[]} */ ([]), ideas: /** @type {{t:string, how:string, src:string[], c:string[]}[]} */ ([]), pick: -1, why: '', parts: '', steps: ['', '', ''], sk: false, at: 0 };
}

/** 저장된 모둠 활동 정리 */
export function cleanTeamWork(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const base = newTeamWork();
  const pov = o.pov && typeof o.pov === 'object' ? o.pov : {};
  const ideas = (Array.isArray(o.ideas) ? o.ideas : []).map((x) => ({
    t: str(x && x.t, TW_LIMITS.idea),
    how: x && HOW[x.how] ? x.how : 'mix',
    src: strs(x && x.src, TW_LIMITS.from, 40),
    c: strs(x && x.c, CKEYS.length, 10).filter((k) => CKEYS.includes(k)),
  })).filter((x) => x.t).slice(0, TW_LIMITS.ideas);
  const steps = strs(o.steps, TW_LIMITS.steps, TW_LIMITS.step);
  while (steps.length < 3) steps.push('');
  return {
    pov: { user: str(pov.user, TW_LIMITS.field), need: str(pov.need, TW_LIMITS.field), insight: str(pov.insight, TW_LIMITS.field) },
    from: strs(o.from, TW_LIMITS.from, 40),
    ideas,
    pick: Number.isInteger(o.pick) && o.pick >= 0 && o.pick < ideas.length ? o.pick : -1,
    why: str(o.why, TW_LIMITS.why),
    parts: str(o.parts, TW_LIMITS.parts),
    steps,
    sk: o.sk === true, // 모둠 스케치가 이 기기에 있는지(그림은 그림 저장소에)
    at: typeof o.at === 'number' ? o.at : base.at,
  };
}

/** 재료·부품 칸 → 목록(쉼표·줄바꿈으로 나눔) */
export const partsList = (t) => String(t || '').split(/[\n,，、]+/).map((x) => x.trim()).filter(Boolean);

/**
 * 모둠 활동 점검(ok/warn). 창의성 기준은 '모둠이 재구성한 아이디어 2가지 이상'.
 * @param {ReturnType<typeof cleanTeamWork>} w
 * @param {{ sketch?: boolean }} [o]
 */
export function lintTeamWork(w, o = {}) {
  const out = [];
  const pov = povSentence(w.pov);
  const pl = lintDefine({ ...w.pov, clues: ['', ''] }).filter((l) => ['user', 'need', 'insight'].includes(l.key));
  const povBad = pl.find((l) => l.level === 'warn');
  const blank = !w.pov.user && !w.pov.need && !w.pov.insight;
  out.push(pov && !povBad ? { level: 'ok', key: 'pov', msg: '모둠 POV를 한 문장으로 합의했어요.' } : { level: 'warn', key: 'pov', msg: blank || !povBad ? '모둠원의 핵심 필요를 견주어 보고, 모둠 POV의 세 칸(사용자, 필요, 이유)을 채워 주세요.' : `모둠 POV: ${povBad.msg}` });
  out.push(w.from.length >= 2 ? { level: 'ok', key: 'from', msg: `모둠원 ${w.from.length}명의 관찰을 근거로 삼았어요.` } : { level: 'warn', key: 'from', msg: '모둠 POV의 근거가 된 모둠원을 2명 이상 골라 주세요.' });
  const n = w.ideas.length;
  out.push(n >= 2 ? { level: 'ok', key: 'ideas', msg: `모둠원 아이디어를 재구성해 ${n}가지를 만들었어요.` } : { level: 'warn', key: 'ideas', msg: `모둠원 아이디어를 합치거나 바꿔 2가지 이상 만들어 주세요. (지금 ${n}가지)` });
  out.push(w.pick >= 0 && w.why ? { level: 'ok', key: 'pick', msg: '구체화할 아이디어를 고르고 이유를 적었어요.' } : { level: 'warn', key: 'pick', msg: w.pick >= 0 ? '그 아이디어를 고른 이유를 적어 주세요.' : '구체화할 아이디어를 하나 골라 주세요.' });
  out.push(partsList(w.parts).length >= 2 ? { level: 'ok', key: 'parts', msg: '현지 재료와 부품을 적었어요.' } : { level: 'warn', key: 'parts', msg: '현지에서 구할 수 있는 재료와 부품을 2가지 이상 적어 주세요.' });
  const st = w.steps.filter(Boolean).length;
  out.push(st >= 2 ? { level: 'ok', key: 'steps', msg: `작동 방법을 ${st}단계로 적었어요.` } : { level: 'warn', key: 'steps', msg: '사용하는 순서(작동 방법)를 2단계 이상 적어 주세요.' });
  out.push(o.sketch ? { level: 'ok', key: 'sketch', msg: '구체화한 아이디어를 모둠 스케치로 그렸어요.' } : { level: 'warn', key: 'sketch', msg: '구체화한 아이디어를 모둠 스케치로 다시 그려 주세요.' });
  return out;
}

/**
 * 교사 화면에 보낼 요약(모둠 대표 기기에서만)
 * @returns {{ n:number, pick:boolean, spec:number }|null} n 재구성 아이디어 수, spec 구체화(재료·작동·스케치) 마친 수 0~3
 */
export function teamWorkSummary(w, o = {}) {
  if (!w) return null;
  const c = cleanTeamWork(w);
  const started = povSentence(c.pov) || c.ideas.length || c.parts || c.steps.some(Boolean);
  if (!started) return null;
  const spec = Number(partsList(c.parts).length >= 2) + Number(c.steps.filter(Boolean).length >= 2) + Number(!!o.sketch);
  return { n: c.ideas.length, pick: c.pick >= 0, spec };
}
