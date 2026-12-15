// @ts-check
/**
 * 교사 화면 — 반 전체의 진행을 한 화면에(칠판 화면에 띄우기 좋게)
 * Firebase 배포 주소에서만 동작: 교사 비밀번호(TEACHER_PASSWORD 비밀값)로 열고,
 * 위쪽에서 반(전체 반 또는 수업 코드 하나)과 문제(전체 또는 ①~⑦)를 골라 본다.
 * 그래프·표·학생 목록은 모두 고른 반·문제의 학생만으로 다시 센다.
 */
import { SCENARIOS } from '../../data/index.js';
import { SLOTS } from '../core/story.js';
import { FLOW_LABEL, VERDICTS, aggregate } from '../core/progress.js';
import { TOOLS } from '../core/ideas.js';
import { health, api, teacherKey, normClass } from '../net/api.js';
import { esc, $, toast, circled } from './dom.js';
import { DEMO } from '../core/mode.js';
import { demoTeacherRows, DEMO_ME_CLASS } from '../core/demo.js';
import { studentSnapshot } from '../core/progress.js';
import { loadSketch } from './sketch.js';
import { getScenario } from '../../data/index.js';

const ui = {
  cls: '', // 고른 반('' = 전체 반)
  scen: '', // 고른 문제 코드('' = 전체 문제)
  classes: /** @type {string[]} */ ([]),
  rows: /** @type {any[]} */ ([]), at: 0, hide: false, armed: false, err: '', loading: false, demo: false,
};
let timer = 0;
const REFRESH = 15000, REFRESH_ALL = 30000; // 모든 반을 볼 때는 서버 읽기를 줄이려고 천천히

const scenOf = (code) => SCENARIOS.find((s) => s.code === code);
/** 문제 이름(짧게): ① 건조장치 */
const scenName = (sc) => `${circled(sc.no)} ${sc.short || sc.title}`;
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function bars(items) {
  const max = Math.max(1, ...items.map((x) => x.n));
  return `<div class="bars">${items.map((x) => `<div class="bar" title="${esc(x.title || x.label)}: ${x.n}명"><span>${esc(x.label)}</span><span class="track"><i style="width:${(x.n / max) * 100}%"></i></span><b>${x.n}</b></div>`).join('')}</div>`;
}

export function render(root, ctx) {
  root.innerHTML = '<section class="band teacher" id="teacher"><p class="muted">교사 화면을 여는 중이에요…</p></section>';
  const sec = $('#teacher', root);
  // 체험판: 서버 없이 예시 반 세 개(학생 28명) + 지금 이 기기의 예시 학생 기록을 보여 준다
  if (DEMO) {
    const S = ctx.S(), p = ctx.persona();
    const cur = p && S.sessions[S.cur] ? { scen: getScenario(p.scenId), persona: p, pages: ctx.pages(), sess: S.sessions[S.cur], sketch: !!loadSketch(p.code) } : null;
    const me = { dev: 'me', cls: DEMO_ME_CLASS, ...studentSnapshot(S, cur), name: S.student || '체험 학생', posted: Object.keys(S.autoPosted || {}).length ? 1 : 0 };
    const rows = [...demoTeacherRows(), me];
    Object.assign(ui, { demo: true, rows, classes: [...new Set(rows.map((r) => r.cls))].sort(), at: Date.now(), err: '' });
    paint(sec);
    return;
  }
  health().then((h) => {
    if (!sec.isConnected) return;
    if (!h) {
      sec.innerHTML = `<h1>교사 화면</h1><div class="card"><p style="margin-top:0">교사 화면은 Firebase에 배포한 주소에서 열려요. 학생들의 진행 기록이 그 주소의 서버에 모이기 때문이에요.</p><p class="muted" style="margin-bottom:0">지금 주소에서는 학생 한 명의 기록만 이 기기에 있어요. 모둠 결과는 <button class="link" data-go="team">모둠 분석</button>에서 공유 코드로 모아 볼 수 있어요.</p></div>`;
      sec.querySelector('[data-go]')?.addEventListener('click', () => ctx.go('team'));
      return;
    }
    if (!h.teacher) {
      sec.innerHTML = '<h1>교사 화면</h1><div class="card"><p style="margin:0">교사 비밀번호가 아직 정해지지 않았어요. Firebase 비밀값 <code>TEACHER_PASSWORD</code>를 4자 이상으로 넣고 다시 배포하세요.</p></div>';
      return;
    }
    if (teacherKey.get()) { paint(sec); load(sec); } else login(sec);
  });
}

function login(sec) {
  clearInterval(timer);
  sec.innerHTML = `<h1>교사 화면</h1>
  <form class="card t-login" id="t-login" autocomplete="off">
    <p style="margin-top:0">반별·문제별 진행 단계, 문제 장면의 시간대, 개인 아이디어와 스케치, 모둠 아이디어 수(창의성 기준), 해결책 경고, 첫인상이 빗나간 비율을 한 화면에 모아 봐요.</p>
    <label class="field"><span>교사 비밀번호</span><input type="password" id="t-key" maxlength="64" autocomplete="current-password"></label>
    <label class="field"><span>먼저 볼 반의 수업 코드 (비우면 모든 반)</span><input type="text" id="t-cls" value="${esc(ui.cls)}" maxlength="24" placeholder="예: 3-2" spellcheck="false"></label>
    <p class="err" id="t-err" role="alert">${esc(ui.err)}</p>
    <button class="btn primary big">교사 화면 열기</button>
    <p class="muted" style="font-size:13.5px;margin-bottom:0">연 뒤에도 위쪽에서 반과 문제를 바꿔 볼 수 있어요. 비밀번호는 이 탭을 닫으면 잊어요. 학생 기기에서는 열지 마세요.</p>
  </form>`;
  $('#t-login', sec).addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = /** @type {HTMLInputElement} */ ($('#t-cls', sec)).value.trim();
    const cls = raw ? normClass(raw) : '';
    const key = /** @type {HTMLInputElement} */ ($('#t-key', sec)).value;
    if (raw && !cls) { $('#t-err', sec).textContent = '수업 코드는 영문·숫자·-로 2~24자예요. 모든 반을 보려면 비워 두세요.'; return; }
    const res = await api.teacher('', key, 'classes');
    if (res.error) { $('#t-err', sec).textContent = res.message; return; }
    teacherKey.set(key);
    Object.assign(ui, { cls, scen: '', classes: res.classes, rows: [], err: '' });
    paint(sec);
    load(sec);
  });
}

async function load(sec) {
  if (ui.loading || ui.demo) return;
  ui.loading = true;
  const want = ui.cls;
  const res = want ? await api.teacher(want, teacherKey.get(), 'dashboard') : await api.teacher('', teacherKey.get(), 'dashboard', { all: true });
  ui.loading = false;
  if (!sec.isConnected) return;
  if (want !== ui.cls) return load(sec); // 불러오는 사이에 반을 바꿨으면 다시
  if (res.error) {
    if (res.error === 'teacher') { teacherKey.set(''); ui.err = res.message; return login(sec); }
    ui.err = res.message;
  } else {
    ui.rows = res.rows.map((r) => ({ cls: want, ...r }));
    ui.at = res.at;
    ui.err = '';
    if (res.classes) ui.classes = res.classes;
    else if (want && !ui.classes.includes(want)) ui.classes = [...ui.classes, want].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
  }
  paint(sec);
  schedule(sec);
}

function schedule(sec) {
  clearInterval(timer);
  timer = window.setInterval(() => { if (!sec.isConnected) { clearInterval(timer); return; } if (!document.hidden) load(sec); }, ui.cls ? REFRESH : REFRESH_ALL);
}

/** 고른 반·문제의 학생만 */
function picked() {
  return ui.rows.filter((r) => (!ui.cls || r.cls === ui.cls) && (!ui.scen || r.scen === ui.scen));
}

/** 반·문제 고르기 막대 */
function filters() {
  const inCls = ui.rows.filter((r) => !ui.cls || r.cls === ui.cls);
  const nScen = (code) => inCls.filter((r) => r.scen === code).length;
  const chip = (attr, val, on, label, n) => `<button type="button" class="chip t-chip" data-${attr}="${esc(val)}" aria-pressed="${on}">${label}${n != null ? ` <b>${n}</b>` : ''}</button>`;
  const nCls = (c) => (ui.demo || !ui.cls ? ui.rows.filter((r) => r.cls === c).length : c === ui.cls ? ui.rows.length : null);
  return `<div class="card t-filters">
    <div class="t-frow" role="group" aria-label="반 고르기"><span class="t-flab">반</span>
      ${chip('t-cls', '', !ui.cls, '전체 반', ui.demo || !ui.cls ? ui.rows.length : null)}
      ${ui.classes.map((c) => chip('t-cls', c, ui.cls === c, esc(c), nCls(c))).join('')}
      ${ui.classes.length ? '' : '<span class="muted">아직 진행 기록이 들어온 반이 없어요.</span>'}
    </div>
    <div class="t-frow" role="group" aria-label="문제 고르기"><span class="t-flab">문제</span>
      ${chip('t-scen', '', !ui.scen, '전체 문제', inCls.length)}
      ${SCENARIOS.map((sc) => chip('t-scen', sc.code, ui.scen === sc.code, esc(scenName(sc)), nScen(sc.code))).join('')}
    </div>
  </div>`;
}

function nameOf(r, i) { return ui.hide ? `학생 ${i + 1}` : r.name || `이름 없음 ${i + 1}`; }

function paint(sec) {
  const rows = picked().sort((a, b) => (a.cls || '').localeCompare(b.cls || '', 'ko', { numeric: true }) || (a.name || '').localeCompare(b.name || '', 'ko'));
  const a = aggregate(rows);
  const scenPick = ui.scen ? scenOf(ui.scen) : null;
  const scope = `${ui.cls ? `<b>${esc(ui.cls)}</b> 반` : `<b>전체 반</b>(${ui.classes.length}개)`}, ${scenPick ? `<b>${esc(scenName(scenPick))}</b>(${esc(scenPick.country === '대한민국' ? scenPick.place : scenPick.country)})` : '<b>전체 문제</b>'}`;
  const showCls = !ui.cls;
  const time = ui.at ? new Date(ui.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
  const missRate = pct(a.imp.jobMiss, a.imp.n);
  sec.innerHTML = `
  <div class="t-head">
    <div><h1>교사 화면</h1><p class="muted" style="margin:0">${scope}, 학생 ${a.n}명. ${ui.demo
      ? `<span class="tag">체험판</span> 예시 반 ${ui.classes.length}개의 기록이에요(${esc(DEMO_ME_CLASS)} 반 김하늘은 이 기기의 예시 학생). 실제 수업에서는 Firebase 배포 주소에서 교사 비밀번호로 열고, 진행이 저절로 새로 모여요.`
      : `${(ui.cls ? REFRESH : REFRESH_ALL) / 1000}초마다 새로 고쳐요${time ? ` (마지막 ${esc(time)})` : ''}.`}</p></div>
    <div class="row t-tools">
      <button class="btn small ghost" id="t-hide" aria-pressed="${ui.hide}">${ui.hide ? '이름 보이기' : '이름 가리기'}</button>
      ${ui.demo ? '' : '<button class="btn small ghost" id="t-reload">지금 새로 고침</button><button class="btn small ghost" id="t-out">나가기</button>'}
    </div>
  </div>
  ${ui.err ? `<p class="err" role="alert">${esc(ui.err)}</p>` : ''}
  ${filters()}
  ${a.n ? `
  <div class="t-hero card">
    <p class="t-big">${a.imp.n ? `${missRate}%` : '–'}</p>
    <div><h2>실루엣만 보고 고른 첫 직업이 빗나간 비율</h2><p class="muted" style="margin:0">${a.imp.n ? `정체를 확인한 ${a.imp.n}명 중 ${a.imp.jobMiss}명의 첫 짐작이 빗나갔어요.${a.imp.triesN ? ` 맞힐 때까지 평균 ${(a.imp.tries / a.imp.triesN).toFixed(1)}번 골랐어요.` : ''}` : '아직 정체를 확인한 학생이 없어요.'} 겉모습만으로 그 사람을 다 알 수 있었나요?</p></div>
  </div>
  <div class="t-grid">
    <div class="card"><h3>진행 단계</h3>${bars(FLOW_LABEL.map((l, k) => ({ label: `${k + 1}. ${l}`, n: a.steps[k] })))}</div>
    <div class="card"><h3>문제 장면을 고른 시간대</h3>${bars(SLOTS.map((l, k) => ({ label: l, n: a.slots[k] })))}<p class="muted t-note">한 시간대에 몰렸다면, 그때 무슨 일이 있었는지 함께 이야기해 보세요.</p></div>
    <div class="card"><h3>개인 아이디어와 스케치</h3>${bars([
      { label: '아이디어 1가지', n: a.ideas.one }, { label: '아직 없음', n: a.ideas.none }, { label: '스케치 함', n: a.ideas.sk },
    ])}<dl class="t-dl" style="margin-top:10px"><dt>적정기술 조건 2가지 이상 만족</dt><dd>${a.ideas.cond2}명</dd>
      <dt>고른 도구</dt><dd>${Object.entries(TOOLS).map(([k, t]) => `${esc(t.name)} ${a.ideas[k]}명`).join(', ')}</dd></dl>
      <p class="muted t-note">문제 장면을 고른 학생만 세요. 스케치(종이 사진 포함)까지 해야 보고서가 완성돼요.</p></div>
    <div class="card"><h3>모둠 아이디어 (창의성 기준)</h3>${a.grp.n ? `${bars([
      { label: '2가지 이상', n: a.grp.two }, { label: '1개', n: a.grp.one }, { label: '0개', n: a.grp.none },
    ])}<dl class="t-dl" style="margin-top:10px"><dt>하나를 골라 이유를 적음</dt><dd>${a.grp.pick} / ${a.grp.n}</dd>
      <dt>구체화 마침(재료·작동 방법·모둠 스케치)</dt><dd>${a.grp.spec} / ${a.grp.n}</dd></dl>` : '<p class="empty">아직 모둠 활동을 시작한 기기가 없어요.</p>'}
      <p class="muted t-note">모둠 분석 화면의 모둠 활동을 쓴 기기(모둠 대표)만 세요. 모둠원 아이디어를 합치거나 바꿔 만든 수예요.</p></div>
    <div class="card"><h3>해결책 경고가 자주 뜬 학생</h3>${a.warned.length ? `<ol class="t-warn">${a.warned.slice(0, 8).map((r) => `<li><span>${esc(nameOf(r, rows.indexOf(r)))}</span><b>${r.solWarn}번</b></li>`).join('')}</ol><p class="muted t-note">문제 정의에 ‘장치·앱·만들’ 같은 말을 쓴 횟수예요. 문제 찾기 아래쪽 아이디어 칸에 쓰도록 안내해 주세요.</p>` : '<p class="empty">아직 없어요.</p>'}</div>
    <div class="card"><h3>처음 떠오른 아이디어</h3>${bars([
      { label: '적어 둠', n: a.park.has }, { label: '없었음', n: a.park.none },
      ...Object.entries(VERDICTS).map(([k, l]) => ({ label: `다시 보기: ${l}`, n: a.park[k] })),
    ])}</div>
    <div class="card"><h3>몸으로 느끼기와 AI 인터뷰</h3>
      <dl class="t-dl"><dt>몸으로 느끼기를 마친 학생</dt><dd>${a.felt} / ${a.n}명</dd>
      <dt>인물에게 한 질문</dt><dd>${a.asks}개</dd>
      <dt>그중 열린 질문</dt><dd>${a.asks ? `${pct(a.asksOpen, a.asks)}%` : '–'}</dd></dl>
    </div>
  </div>
  <div class="card" style="margin-top:18px">
    <h3>학생별 진행</h3>
    <div class="scroll"><table class="stack t-table"><thead><tr>${showCls ? '<th>반</th>' : ''}<th>학생</th><th>문제</th><th>만난 사람</th><th>단계</th><th>단서</th><th>개인 아이디어</th><th>완성도</th><th>모둠 활동</th><th>해결책 경고</th><th>정체 확인</th><th>떠오른 아이디어</th><th>갤러리</th><th>문제 정의</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr>
      ${showCls ? `<td>${esc(r.cls || '–')}</td>` : ''}
      <td>${esc(nameOf(r, i))}</td>
      <td>${r.scen ? `${circled(scenOf(r.scen)?.no || 0)}` : '–'}</td>
      <td>${esc(r.job || '–')}</td>
      <td>${r.step + 1}. ${esc(FLOW_LABEL[r.step])}</td>
      <td>${r.clues}/12</td>
      <td>${r.ideas ? `${r.ideas}개` : '–'}${r.sk ? ' <span class="tag ok">스케치</span>' : r.ideas ? ' <small class="muted">스케치 전</small>' : ''}</td>
      <td>${r.pct}%</td>
      <td>${r.grp ? `${r.grp.n}가지${r.grp.pick ? ' · 선정' : ''}${r.grp.spec ? ` · 구체화 ${r.grp.spec}/3` : ''}` : ''}</td>
      <td>${r.solWarn || ''}</td>
      <td>${r.imp ? (r.imp.tries ? `${r.imp.tries}번째` : r.imp.job ? '맞힘' : '빗나감') : '–'}</td>
      <td>${r.park ? (r.park.verdict ? VERDICTS[r.park.verdict] : r.park.has ? '적어 둠' : '없음') : '–'}</td>
      <td>${r.posted ? '올림' : ''}</td>
      <td class="t-pov">${esc(r.pov) || '–'}</td>
    </tr>`).join('')}</tbody></table></div>
  </div>
  ${ui.demo ? '' : `<div class="card t-danger">
    <h3>수업이 끝나면</h3>
    ${ui.cls ? `<p class="muted">${esc(ui.cls)} 반 수업 코드로 모인 진행 기록, 갤러리 문장, 이모티콘·피드백을 서버에서 모두 지워요(다른 반은 그대로). 지운 기록은 되돌릴 수 없어요.</p>
    <button class="btn ghost" id="t-clear">${ui.armed ? '정말 지울까요? 한 번 더 누르세요' : `${esc(ui.cls)} 반 데이터 모두 지우기`}</button>`
    : '<p class="muted" style="margin-bottom:0">위에서 반을 하나 고르면 그 반의 데이터를 지울 수 있어요.</p>'}
  </div>`}` : `<div class="card">${ui.rows.length
    ? '<p style="margin:0">고른 반·문제에 해당하는 학생이 없어요. 위에서 다른 반이나 문제를 골라 보세요.</p>'
    : ui.cls
      ? `<p style="margin-top:0">아직 이 수업 코드로 들어온 학생이 없어요.</p><p class="muted" style="margin-bottom:0">학생들에게 처음 화면의 <b>수업 코드</b> 칸에 <b>${esc(ui.cls)}</b>를 넣으라고 안내해 주세요. 학생이 단계를 진행하면 여기에 자동으로 모여요.</p>`
      : '<p style="margin-top:0">아직 진행 기록이 들어온 반이 없어요.</p><p class="muted" style="margin-bottom:0">학생들이 처음 화면의 <b>수업 코드</b> 칸에 반 코드(예: 3-2)를 넣고 단계를 진행하면, 반마다 여기에 모여요.</p>'}</div>`}`;

  $('#t-hide', sec)?.addEventListener('click', () => { ui.hide = !ui.hide; paint(sec); });
  sec.querySelectorAll('[data-t-cls]').forEach((b) => b.addEventListener('click', () => {
    const c = /** @type {HTMLElement} */ (b).dataset.tCls || '';
    if (c === ui.cls) return;
    const wasAll = !ui.cls;
    ui.cls = c; ui.armed = false;
    // 모든 반을 불러 둔 상태에서 반 하나를 고르면 바로 보여 주고, 그 반만 다시 불러온다
    if (!ui.demo && !(wasAll && c)) ui.rows = [];
    paint(sec);
    focusChip(sec, 't-cls', c);
    load(sec);
  }));
  sec.querySelectorAll('[data-t-scen]').forEach((b) => b.addEventListener('click', () => {
    ui.scen = /** @type {HTMLElement} */ (b).dataset.tScen || '';
    paint(sec);
    focusChip(sec, 't-scen', ui.scen);
  }));
  $('#t-reload', sec)?.addEventListener('click', () => load(sec));
  $('#t-out', sec)?.addEventListener('click', () => { teacherKey.set(''); clearInterval(timer); ui.rows = []; ui.classes = []; login(sec); });
  $('#t-clear', sec)?.addEventListener('click', async () => {
    if (!ui.armed) { ui.armed = true; paint(sec); setTimeout(() => { if (ui.armed) { ui.armed = false; if (sec.isConnected) paint(sec); } }, 4000); return; }
    ui.armed = false;
    const res = await api.teacher(ui.cls, teacherKey.get(), 'clear');
    if (res.error) return toast(res.message);
    toast(`${ui.cls} 반 기록 ${res.removed}개를 지웠어요.`);
    ui.classes = ui.classes.filter((c) => c !== ui.cls);
    ui.cls = '';
    ui.rows = [];
    load(sec);
  });
}

/** 다시 그린 뒤에도 고른 칩에 포커스를 둔다(키보드로 이어서 고르게) */
function focusChip(sec, attr, val) {
  /** @type {HTMLElement|null} */ (sec.querySelector(`[data-${attr}="${CSS.escape(val)}"]`))?.focus();
}
