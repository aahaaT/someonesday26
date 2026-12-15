// @ts-check
/**
 * 29200억 중 하루 — 적정기술 공감하기 탐험
 * 상태 기계: start → roulette → story → journey → define → report → gallery (+ team, teacher)
 */
import { getScenario, SCENARIOS, COMMON_SOURCES } from '../data/index.js';
import { load, save, initialState, newSession, clear, latestSession, whoOk } from './core/store.js';
import { personaFromCode } from './core/persona.js';
import { composeDay } from './core/story.js';
import { $, esc, ICON, toast } from './ui/dom.js';
import { setMuted, stopSpeak } from './ui/sfx.js';
import * as start from './ui/start.js';
import * as problem from './ui/problem.js';
import * as roulette from './ui/roulette.js';
import * as book from './ui/book.js';
import * as journey from './ui/journey.js';
import * as defineView from './ui/defineView.js';
import * as report from './ui/report.js';
import * as team from './ui/team.js';
import * as gallery from './ui/gallery.js';
import * as teacher from './ui/teacher.js';
import { scheduleSync } from './net/sync.js';
import { clearLocal as clearGalleryLocal } from './ui/galleryStore.js';
import { startGloss } from './ui/gloss.js';
import { clearSketches, loadSketch } from './ui/sketch.js';
import { DEMO } from './core/mode.js';
import { demoState } from './core/demo.js';
import { seedDemoSketch, markDemo } from './ui/demo.js';

const VIEWS = { start, problem, roulette, story: book, journey, define: defineView, report, team, gallery, teacher };
const STEPS = [
  ['start', '문제 고르기'], ['roulette', '룰렛'], ['story', '하루 스토리북'], ['journey', '감정 곡선'], ['define', '문제 찾기'], ['report', '보고서'], ['gallery', '갤러리'],
];
const PERSONA_VIEWS = ['story', 'journey', 'define', 'report'];
/** 어려운 낱말에 풀이를 다는 화면(학생이 쓴 글이 중심인 보고서·모둠 분석·갤러리·교사 화면은 빼고) */
const GLOSS_VIEWS = new Set(['start', 'problem', 'roulette', 'story', 'journey', 'define']);

/** 처음 상태: 체험판은 예시 학생의 탐험이 채워진 상태로 시작한다 */
const fresh = () => (DEMO ? demoState() : initialState());
const loaded = load();
let S = loaded || fresh();
if (S.scenId && !getScenario(S.scenId)) S = fresh();
if (DEMO) { markDemo(); if (!loaded) { seedDemoSketch(); save(S); } } // 예시 그림은 처음 열 때만(학생이 지운 뒤 다시 생기지 않게)
const castNotice = !!S.castReset; // 인물 구성이 바뀌어 예전 탐험 기록을 정리했는지
if ('castReset' in S) { const { castReset, ...rest } = S; S = /** @type {any} */ (rest); save(S); } // 정리한 상태를 바로 저장(다음에 또 정리하지 않게)
setMuted(S.muted);

clearSketches(new Set(Object.keys(S.sessions))); // 정리된(예전 인물 구성의) 탐험에 남은 그림은 지운다

const memo = { code: '', persona: null, pages: [] };
function personaByCode(code) { return personaFromCode(code, getScenario); }
// 예전 버전에서 문제 카드만 바꾸면 '지금 인물'이 다른 문제의 사람으로 남았다 → 문제와 인물을 다시 맞춘다
if (S.cur) {
  const p = personaByCode(S.cur);
  if (!p) S = { ...S, cur: null };
  else if (p.scenId !== S.scenId) S = PERSONA_VIEWS.includes(S.view) ? { ...S, scenId: p.scenId } : { ...S, cur: latestSession(S, getScenario(S.scenId)) };
}
/** 교사 화면으로 보낼 진행 요약(수업 코드가 있을 때만 실제로 보냄) */
function curInfo() {
  const p = ctx.persona();
  return p && S.sessions[S.cur] ? { scen: getScenario(p.scenId), persona: p, pages: memo.pages, sess: S.sessions[S.cur], sketch: !!loadSketch(p.code) } : null;
}
const sync = () => scheduleSync(() => S, curInfo);

const ctx = {
  S: () => S,
  set(patch, opt = {}) {
    S = { ...S, ...patch };
    save(S);
    sync();
    if (opt.render !== false) draw();
  },
  scen: () => getScenario(S.scenId),
  persona() {
    if (!S.cur) return null;
    if (memo.code !== S.cur) {
      memo.code = S.cur;
      memo.persona = personaByCode(S.cur);
      memo.pages = memo.persona ? composeDay(getScenario(memo.persona.scenId), memo.persona) : [];
    }
    return memo.persona;
  },
  pages() { ctx.persona(); return memo.pages; },
  personaByCode,
  sess() {
    if (!S.cur) return newSession();
    if (!S.sessions[S.cur]) S.sessions = { ...S.sessions, [S.cur]: newSession() };
    return S.sessions[S.cur];
  },
  patchSess(patch, render = true) {
    const cur = ctx.sess();
    S = { ...S, sessions: { ...S.sessions, [S.cur]: { ...cur, ...patch } } };
    save(S);
    sync();
    if (render) draw(false);
  },
  openPersona(code) {
    const p = personaByCode(code);
    if (!p) return toast('인물을 찾을 수 없어요.');
    S = { ...S, cur: code, scenId: p.scenId };
    ctx.sess();
    ctx.go('story');
  },
  shareObject: () => report.shareObject(ctx),
  go(view) {
    if (!canEnter(view)) return;
    stopSpeak();
    S = { ...S, view };
    save(S);
    sync();
    draw(true);
  },
};

function canEnter(view) {
  const ss = S.cur ? S.sessions[S.cur] : null;
  if (DEMO) { // 체험판: 학번·이름이나 앞 단계를 마치지 않아도 모든 단계를 둘러본다
    if (['start', 'team', 'gallery', 'teacher'].includes(view)) return true;
    if (view === 'problem' || view === 'roulette') return !!S.scenId;
    return PERSONA_VIEWS.includes(view) && !!S.cur;
  }
  switch (view) {
    case 'start': case 'team': case 'gallery': case 'teacher': return true;
    case 'problem': return !!S.scenId && whoOk(S.student); // 학번·이름을 적어야 문제 페이지로
    case 'roulette': return !!S.scenId && whoOk(S.student) && !!S.park[S.scenId]; // 떠오른 아이디어를 적어야 사람을 만난다(상단 단계 버튼도 같은 규칙)
    case 'story': return !!S.cur;
    case 'journey': return !!ss && ss.revealed[5];
    case 'define': case 'report': return !!ss && ss.problem != null;
    default: return false;
  }
}

function drawSteps() {
  const cur = S.view === 'problem' ? 'start' : S.view; // 문제 페이지도 1단계(문제 고르기)
  const idx = STEPS.findIndex(([v]) => v === cur);
  $('#steps').innerHTML = STEPS.map(([v, label], k) => `<li><button data-step="${v}" ${cur === v ? 'aria-current="step"' : ''} class="${idx > k ? 'done' : ''}" ${canEnter(v) ? '' : 'disabled'}><i>${k + 1}</i><span>${label}</span></button></li>`).join('');
  $('#mute').innerHTML = S.muted ? ICON.mute : ICON.sound;
  $('#mute').setAttribute('aria-label', S.muted ? '소리 켜기' : '소리 끄기');
  $('#mute').setAttribute('aria-pressed', String(!S.muted));
}

function draw(scrollTop = true) {
  if (!canEnter(S.view)) S = { ...S, view: canEnter('roulette') ? 'roulette' : 'start' };
  if (S.view === 'roulette' && !S.seed) S.seed = 1;
  const y = window.scrollY;
  drawSteps();
  const app = $('#app');
  app.toggleAttribute('data-gloss', GLOSS_VIEWS.has(S.view));
  VIEWS[S.view].render(app, ctx);
  app.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ctx.go(/** @type {HTMLElement} */ (b).dataset.go)));
  if (scrollTop) window.scrollTo({ top: 0 });
  else window.scrollTo({ top: y });
  document.title = `29200억 중 하루${S.view === 'start' ? '' : ' — ' + (S.view === 'problem' ? ctx.scen()?.title || '문제' : STEPS.find(([v]) => v === S.view)?.[1] || (S.view === 'teacher' ? '교사 화면' : '모둠 분석'))}`;
}

// ── 상단 도구
$('#steps').addEventListener('click', (e) => {
  const b = /** @type {HTMLElement} */ (e.target).closest('[data-step]');
  if (b) ctx.go(/** @type {HTMLElement} */ (b).dataset.step);
});
$('#mute').addEventListener('click', () => { setMuted(!S.muted); ctx.set({ muted: !S.muted }, { render: false }); drawSteps(); });
// 좁은 화면(휴대폰·태블릿 세로)에서는 모둠 분석·교사 화면·교사용 안내를 메뉴 하나로 접는다
const topEl = /** @type {HTMLElement} */ (document.querySelector('.top'));
const menuBtn = $('#menu-btn');
const setMenu = (open) => { topEl.classList.toggle('menu-open', open); menuBtn.setAttribute('aria-expanded', String(open)); };
menuBtn.addEventListener('click', (e) => { e.stopPropagation(); setMenu(!topEl.classList.contains('menu-open')); });
document.addEventListener('click', (e) => { if (topEl.classList.contains('menu-open') && !$('#tools-menu').contains(/** @type {Node} */ (e.target))) setMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && topEl.classList.contains('menu-open')) { setMenu(false); menuBtn.focus(); } });
$('#to-team').addEventListener('click', () => { setMenu(false); ctx.go('team'); });
$('#to-teacher').addEventListener('click', () => { setMenu(false); ctx.go('teacher'); });
$('#to-guide').addEventListener('click', () => { setMenu(false); /** @type {HTMLDialogElement} */ ($('#guide')).showModal(); });
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => /** @type {HTMLDialogElement} */ (b.closest('dialog')).close()));
$('#reset').addEventListener('click', () => {
  const dlg = /** @type {HTMLDialogElement} */ ($('#confirm'));
  dlg.showModal();
});
$('#do-reset').addEventListener('click', () => { clear(); clearGalleryLocal(); clearSketches(); S = fresh(); if (DEMO) { seedDemoSketch(); save(S); } /** @type {HTMLDialogElement} */ ($('#confirm')).close(); /** @type {HTMLDialogElement} */ ($('#guide')).close(); draw(); toast(DEMO ? '체험판 처음 상태(예시 학생의 탐험)로 돌아갔어요.' : '처음 상태로 돌아갔어요.'); });

// 스토리북 키보드 넘기기(←, →)
document.addEventListener('keydown', (e) => {
  if (S.view !== 'story' || /** @type {HTMLElement} */ (e.target).closest('input,textarea,dialog')) return;
  const i = ctx.sess().page;
  if (e.key === 'ArrowRight') book.turn($('#app'), ctx, i + 1, 1);
  if (e.key === 'ArrowLeft') book.turn($('#app'), ctx, i - 1, -1);
});

// 교사용 안내 — 출처 목록 채우기
$('#src-list').innerHTML = [
  ...COMMON_SOURCES.map((s) => `<li>${esc(s.title)}${s.url ? ` <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a>` : ''}</li>`),
  ...SCENARIOS.flatMap((sc) => sc.facts.map((f) => `<li>예제 ${sc.no}: ${esc(f.src.title)} <a href="${esc(f.src.url)}" target="_blank" rel="noopener">링크</a></li>`)),
].join('');

if (location.hash === '#team') S = { ...S, view: 'team' };
if (location.hash === '#gallery') S = { ...S, view: 'gallery' };
if (location.hash === '#teacher') S = { ...S, view: 'teacher' };
window.addEventListener('hashchange', () => { for (const v of ['team', 'gallery', 'teacher']) if (location.hash === `#${v}`) ctx.go(v); });
startGloss();
draw();
if (castNotice) toast('마을 사람들의 구성이 새로 바뀌어서 예전에 만난 사람 기록을 정리했어요. 이름과 떠오른 아이디어는 그대로예요.');
