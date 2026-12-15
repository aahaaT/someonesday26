// @ts-check
/** 1단계: 학번·이름을 적고 공학적 문제 고르기 → 문제 페이지(problem.js) */
import { SCENARIOS } from '../../data/index.js';
import { renderScene } from '../render/scene.js';
import { figure } from '../render/figure.js';
import { freshSeed } from '../core/rng.js';
import { latestSession, whoOk, whoParts } from '../core/store.js';
import { esc, circled, $, toast } from './dom.js';
import { health, normClass } from '../net/api.js';
import { DEMO } from '../core/mode.js';

/** 체험판은 학번·이름 없이도 고를 수 있다 */
const whoGate = (student) => DEMO || whoOk(student);

let artCache = null;
function cardArt() {
  if (artCache) return artCache;
  artCache = Object.fromEntries(SCENARIOS.map((s) => {
    const scene = s.backdrop === 'city' ? 'street' : 'yard';
    const props = s.backdrop === 'city' ? [['tree', 70]] : [];
    return [s.id, renderScene({ scene, w: 'sun', props }, s, null).svg];
  }));
  return artCache;
}

/** 시작 화면 무대: 일곱 마을의 실루엣이 한 줄로 */
function marqueeSVG() {
  const people = [
    { group: 'adult', g: 'f', hat: 'brim', item: 'basket', pose: 'walk' },
    { group: 'elder', g: 'm', hat: 'fur', item: 'none', coat: true, pose: 'walk' },
    { group: 'child', g: 'm', hat: 'none', item: 'none', pose: 'carry', carry: 'basket' },
    { group: 'adult', g: 'f', hat: 'scarf', item: 'none', pose: 'carry', carry: 'jerrycan' },
    { group: 'elder', g: 'm', hat: 'wrap', item: 'none', pose: 'stand' },
    { group: 'child', g: 'f', hat: 'none', item: 'pack', pose: 'walk' },
    { group: 'adult', g: 'm', hat: 'helmet', item: 'box', pose: 'walk' },
  ];
  const figs = people.map((p, i) => figure({ ...p, item: p.carry || p.item, x: 70 + i * 110, y: 190, s: 1.05, flip: i % 3 === 2 })).join('');
  return `<svg viewBox="0 0 860 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true" style="color:#221d45">
    <rect x="0" y="190" width="860" height="10" fill="#221d45" opacity=".85"/>
    <g fill="currentColor">${figs}</g></svg>`;
}

export function render(root, ctx) {
  const S = ctx.S();
  const art = cardArt();
  const who = whoParts(S.student);
  root.innerHTML = `
  <section class="band intro">
    <div class="intro-head">
      <div class="intro-t">
        <h1>누구의 하루를 살아 볼까요?</h1>
        <p class="intro-num"><span>세계 80억 명 × 365일 = <i>29200억 개의 하루.</i></span> <span>그 가운데 한 사람의 하루를 살아 봐요.</span></p>
        <p class="lead">적정기술 문제가 일어나는 마을에는 저마다의 하루를 사는 사람들이 있어요. 공학적 문제를 고르고, 룰렛으로 한 사람을 만나, 그 사람의 하루 속에서 해결할 문제를 찾아보세요.</p>
      </div>
      <form class="who-card${DEMO ? ' demo' : ''}" id="who" autocomplete="off" novalidate>
        <h2>${DEMO ? '학번과 이름 <small>(체험판에서는 적지 않아도 돼요)</small>' : '먼저 학번과 이름을 적어요'}</h2>
        <div class="who-row">
          <label class="field big"><span>학번</span><input type="text" id="sid" value="${esc(who.sid)}" inputmode="numeric" pattern="[0-9]*" placeholder="30215" maxlength="10" required aria-describedby="who-note"></label>
          <label class="field big"><span>이름</span><input type="text" id="sname" value="${esc(who.name)}" placeholder="김하늘" maxlength="20" required aria-describedby="who-note"></label>
        </div>
        <label class="field" id="class-field" hidden><span>수업 코드</span><input type="text" id="class-code" value="${esc(S.classCode)}" placeholder="선생님이 알려 준 코드" autocomplete="off" maxlength="24" spellcheck="false"></label>
        <p id="who-note">${DEMO ? '예시 학생의 학번과 이름이 들어 있어요. 지우거나 바꿔도 모든 단계를 둘러볼 수 있어요.' : '학번과 이름을 모두 적어야 문제를 고를 수 있어요. 보고서와 모둠 분석에 표시돼요.'}</p>
      </form>
    </div>
    ${DEMO ? `<div class="card demo-note" role="note">
      <h2>체험판이에요</h2>
      <p>예시 학생 <b>30215 김하늘</b>이 일곱 문제마다 한 사람씩 만나 <b>스토리북, 감정 곡선, 문제 정의, 아이디어, 보고서</b>까지 마친 상태로 들어 있어요. 위의 단계 버튼(1~7)으로 어느 단계든 바로 가 볼 수 있고, 무엇이든 직접 바꿔 봐도 돼요.</p>
      <ul>
        <li>문제 카드를 고르면 그 문제의 예시 탐험으로 바뀌어요. 룰렛을 돌려 새 사람을 만나 볼 수도 있어요.</li>
        <li><b>모둠 분석</b>에는 예시 모둠원 4명, <b>갤러리</b>에는 예시 친구들의 문장·이모티콘·피드백, <b>교사 화면</b>에는 예시 반 세 개(28명)의 진행이 반별·문제별로 들어 있어요.</li>
        <li>스토리북 1장에는 아직 찾지 않은 단서가 하나 남아 있어요. 그림 속 물건에 마우스를 올려 찾아보세요.</li>
      </ul>
      <button class="btn small ghost" id="demo-reset">체험판 처음 상태로 되돌리기</button>
    </div>` : ''}
    <div class="marquee stage">${marqueeSVG()}</div>
  </section>
  <section class="band" style="padding-top:0">
    <h2>공학적 문제를 하나 골라요</h2>
    <p class="muted cards-hint" id="cards-hint"></p>
    <div class="cards" role="list" id="cards">
      ${SCENARIOS.map((s) => `<button class="pcard" role="listitem" data-id="${s.id}" aria-pressed="${S.scenId === s.id}">
        <div class="pcard-art">${art[s.id]}</div>
        <div class="pcard-body"><span class="pcard-no">예제 ${circled(s.no)}</span><b>${esc(s.title)}</b><span>${esc(s.country)}, ${esc(s.place)}</span></div>
      </button>`).join('')}
    </div>
  </section>`;

  const sid = /** @type {HTMLInputElement} */ ($('#sid', root));
  const sname = /** @type {HTMLInputElement} */ ($('#sname', root));
  const cards = /** @type {HTMLElement} */ ($('#cards', root));
  const hint = /** @type {HTMLElement} */ ($('#cards-hint', root));
  // 학번·이름은 'S.student'(예: "30215 김하늘") 한 줄로 저장한다(보고서·교사 화면·공유 코드가 그대로 쓴다)
  const sync = () => {
    sid.value = sid.value.replace(/\D/g, '');
    const student = `${sid.value} ${sname.value.trim()}`.trim();
    ctx.set({ student }, { render: false });
    const ok = whoGate(student);
    cards.classList.toggle('locked', !ok);
    if (ok) $('#who', root)?.classList.remove('shake');
    hint.textContent = DEMO ? '카드를 누르면 그 문제의 예시 탐험으로 바뀌고 문제 페이지로 넘어가요.' : ok ? '카드를 누르면 문제 페이지로 넘어가요.' : '학번과 이름을 적으면 고를 수 있어요.';
    /** @type {[HTMLInputElement, boolean][]} */
    const checks = [[sid, /^\d{3,10}$/.test(sid.value)], [sname, whoParts(student).name.length >= 2]];
    for (const [el, good] of checks) el.toggleAttribute('aria-invalid', !DEMO && !good && el.dataset.touched === '1');
  };
  for (const el of [sid, sname]) {
    el.addEventListener('input', sync);
    el.addEventListener('blur', () => { el.dataset.touched = '1'; sync(); });
  }
  $('#who', root).addEventListener('submit', (e) => { e.preventDefault(); if (whoGate(ctx.S().student)) cards.querySelector('button')?.focus(); });
  $('#demo-reset', root)?.addEventListener('click', () => /** @type {HTMLDialogElement} */ (document.getElementById('confirm')).showModal());
  sync();

  root.querySelectorAll('.pcard').forEach((b) => b.addEventListener('click', () => {
    const now = ctx.S();
    if (!whoGate(now.student)) {
      const miss = !/^\d{3,10}$/.test(sid.value) ? sid : sname;
      for (const el of [sid, sname]) el.dataset.touched = '1';
      sync();
      toast(miss === sid ? '학번을 먼저 적어 주세요(숫자만).' : '이름을 먼저 적어 주세요.');
      const card = /** @type {HTMLElement} */ ($('#who', root));
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      miss.focus({ preventScroll: true });
      return;
    }
    const id = /** @type {HTMLElement} */ (b).dataset.id;
    // 문제를 바꾸면 '지금 인물'도 그 문제에서 만난 사람(없으면 없음)으로 바꾼다. 다른 문제의 사람이 남아 있으면 화면이 섞인다.
    if (now.scenId !== id) ctx.set({ scenId: id, seed: freshSeed(), spinNo: 0, landed: null, cur: latestSession(now, SCENARIOS.find((s) => s.id === id)) }, { render: false });
    else if (DEMO && !now.cur) ctx.set({ cur: latestSession(now, SCENARIOS.find((s) => s.id === id)) }, { render: false });
    ctx.go('problem');
  }));

  // 수업 코드: 서버(Firebase 배포 주소)가 있을 때만 보인다(반 갤러리·교사 화면·AI 질문)
  health().then((h) => {
    if (!h || !root.isConnected) return;
    $('#class-field', root)?.removeAttribute('hidden');
    const note = $('#who-note', root);
    if (note) note.textContent = '학번과 이름을 모두 적어야 문제를 고를 수 있어요. 수업 코드를 넣으면 우리 반 갤러리와 교사 화면에 내 진행이 모여요. 학번과 이름은 교사 화면·모둠 분석에만 보이고, 갤러리에는 내가 정한 이름이 보여요.';
  });
  $('#class-code', root)?.addEventListener('change', (e) => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    const v = normClass(el.value);
    if (el.value.trim() && !v) { toast('수업 코드는 영문·숫자·-로 2~24자예요.'); return; }
    el.value = v;
    ctx.set({ classCode: v }, { render: false });
    if (v) toast(`수업 코드 ${v}로 연결했어요.`);
  });
}
