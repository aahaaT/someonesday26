// @ts-check
/**
 * 모둠 분석 화면 아래의 '모둠 활동' — 모둠 대표 기기 하나로 함께 쓴다.
 *  ① 모둠 POV 합의 → ② 아이디어 재구성(모둠원 아이디어 1가지씩 + 스케치를 모아 2가지 이상) → ③ 선정·구체화(현지 재료와 부품, 작동 방법, 모둠 스케치)
 * 글을 쓰는 칸은 다시 그리지 않고 저장해서(입력 중 커서가 튀지 않게) 미리보기와 점검만 고친다.
 */
import { povSentence, completeness } from '../core/define.js';
import { CONDS, cleanIdeas } from '../core/ideas.js';
import { cleanTeamWork, newTeamWork, lintTeamWork, HOW, TW_LIMITS, partsList } from '../core/teamwork.js';
import { DEMO } from '../core/mode.js';
import { esc, $, announce, toast } from './dom.js';
import { micButton, bindMics } from './voice.js';
import { sketchBlock, mountSketch, loadSketch, sketchFigures, TEAM_SKETCH } from './sketch.js';
import { demoDoodle } from './demo.js';

/** 되돌리기 어려운 단추는 두 번 눌러야 한다(4초 안에) */
let armed = '';
let armTimer = 0;
function arm(key, msg) {
  armed = key;
  toast(msg);
  announce(msg);
  clearTimeout(armTimer);
  armTimer = window.setTimeout(() => { armed = ''; }, 4000);
}

/** 모둠원 이름(근거·출처 표시에 쓴다) */
export const memberLabel = (r) => String(r.o.n || r.p.title).slice(0, 40);

/** 모둠원 아이디어 스케치: 올린 보고서의 작은 그림 → 이 기기의 내 그림 → 체험판 예시 그림 */
function memberThumb(r, sampleIdx) {
  if (r.o.sk) return r.o.sk;
  const mine = loadSketch(r.o.c);
  if (mine) return mine.thumb || mine.draw || mine.photo || '';
  if (DEMO && sampleIdx >= 0 && r.scen.code === 'LA') return demoDoodle(sampleIdx)?.sk || '';
  return '';
}

/** 화면에 쓸 모둠 활동(저장된 것이 없으면 빈 것) */
export function teamWorkOf(S) {
  return cleanTeamWork(S.teamWork || newTeamWork());
}

const field = (id, label, name, value, ph, max = TW_LIMITS.field) => `<div class="field"><label for="${id}">${label}</label><div class="with-mic"><input type="text" id="${id}" value="${esc(value)}" placeholder="${esc(ph)}" maxlength="${max}">${micButton(id, name)}</div></div>`;

/**
 * @param {any[]} rows 모둠원(parse 결과)
 * @param {any} S
 */
export function teamWorkHTML(rows, S) {
  const w = teamWorkOf(S);
  const names = rows.map(memberLabel);
  let sampleN = -1;
  const srcCards = rows.map((r, n) => {
    if (String(r.o.n || '').startsWith('예시')) sampleN++;
    const ideas = cleanIdeas(r.o.id);
    const th = memberThumb(r, String(r.o.n || '').startsWith('예시') ? sampleN : -1);
    return `<article class="tw-src">
      ${th ? `<img src="${th}" alt="${esc(`${names[n]}의 아이디어 스케치`)}">` : '<div class="tw-nosk">스케치를 아직 안 올렸어요</div>'}
      <div><b>${esc(names[n])}</b>
      ${ideas.length ? ideas.slice(0, 2).map((x) => `<p>${esc(x.t)}</p>${x.c.length ? `<small>${x.c.map((c) => esc(CONDS.find((y) => y.key === c)?.name || '')).join(', ')}</small>` : ''}`).join('') : '<p class="muted">아이디어를 아직 내지 않았어요.</p>'}</div>
    </article>`;
  }).join('');
  const chips = (group, on) => names.map((nm) => `<button type="button" class="tw-chip" data-${group}="${esc(nm)}" aria-pressed="${on.includes(nm)}">${esc(nm)}</button>`).join('');
  const lint = lintTeamWork(w, { sketch: !!loadSketch(TEAM_SKETCH) });
  const pct = completeness(lint);
  const picked = w.pick >= 0 ? w.ideas[w.pick] : null;
  const teamSk = loadSketch(TEAM_SKETCH);
  return `
  <section class="tw" id="tw" aria-labelledby="tw-title">
    <div class="tw-head">
      <div>
        <h2 id="tw-title">모둠 활동</h2>
        <p class="muted">모둠원이 각자 낸 아이디어 1가지와 스케치를 모아, 모둠의 문제 정의를 합의하고 아이디어를 2가지 이상으로 다시 짜요. 그중 하나를 골라 구체화해요. 모둠 대표 기기 하나로 함께 쓰면 돼요.</p>
      </div>
      <div class="tw-pct" aria-live="polite"><b id="tw-pct">${pct}%</b><span class="meter"><i id="tw-bar" style="width:${pct}%"></i></span></div>
    </div>

    <div class="card step-block tw-card">
      <h3><i>1</i>모둠 POV 합의</h3>
      <ul class="tw-talk">
        <li>위 노란 표시의 핵심 필요들 중 겹치는 것은 무엇인가요? 두 명 이상이 쓴 낱말을 찾아보세요.</li>
        <li>힘든 순간이 몰린 시간대가 있나요? 그때 무슨 일이 있었나요?</li>
      </ul>
      <p class="tw-lab">근거로 삼은 모둠원의 관찰 <small class="muted">(2명 이상)</small></p>
      <div class="tw-chips" role="group" aria-label="근거로 삼은 모둠원">${chips('from', w.from)}</div>
      <details class="tw-start"><summary>모둠원 문장에서 시작하기</summary><div class="tw-chips">${rows.map((r, n) => (r.o.u || r.o.nd ? `<button type="button" class="btn small ghost" data-seed="${n}">${esc(names[n])}의 문장</button>` : '')).join('')}</div><p class="muted" style="font-size:13.5px;margin:6px 0 0">한 사람의 문장을 가져와서, 다른 모둠원의 관찰을 보태어 고쳐 써요.</p></details>
      <div class="pov tw-pov">
        ${field('tw-user', '누가 (사용자)', '사용자', w.pov.user, '예: 우기에 잎을 말려 파는 마을 사람들')}
        ${field('tw-need', '무엇이 필요한가 (필요)', '필요', w.pov.need, '예: 소나기가 와도 잎이 젖지 않고 계속 마르는 것')}
        ${field('tw-insight', '왜냐하면 (관찰에서 찾은 이유)', '이유', w.pov.insight, '예: 집을 비운 사이 소나기가 오면 아무도 채반을 옮길 수 없기')}
      </div>
      <div class="preview no-gloss" id="tw-pov-out"></div>
    </div>

    <div class="card step-block tw-card">
      <h3><i>2</i>아이디어 재구성</h3>
      <p class="muted" style="margin-top:0">모둠원의 아이디어와 스케치를 나란히 보고, 합치거나 바꿔서 모둠 아이디어를 <b>2가지 이상</b> 만들어요.</p>
      <div class="tw-srcs">${srcCards}</div>
      <dl class="tw-how">
        <div><dt>합치기(결합)</dt><dd>두 아이디어의 좋은 점을 한 물건에 담아요.</dd></div>
        <div><dt>바꾸기(변형)</dt><dd>재료, 크기, 쓰는 사람, 쓰는 때를 바꿔요.</dd></div>
        <div><dt>새로 떠올림</dt><dd>이야기하다 떠오른 새 아이디어도 좋아요.</dd></div>
      </dl>
      <div class="tw-add">
        <div class="with-mic"><input type="text" id="tw-idea" maxlength="${TW_LIMITS.idea}" placeholder="${w.ideas.length >= TW_LIMITS.ideas ? `모둠 아이디어는 ${TW_LIMITS.ideas}가지까지예요` : '예: 레일 채반에 그물 덮개를 더한 건조대'}" aria-label="모둠 아이디어" ${w.ideas.length >= TW_LIMITS.ideas ? 'disabled' : ''}>${micButton('tw-idea', '모둠 아이디어')}</div>
        <div class="tw-row"><span class="tw-lab">어떻게 만들었나요?</span><div class="tw-chips" role="radiogroup" aria-label="재구성 방법">${Object.entries(HOW).map(([k, l], i) => `<button type="button" role="radio" class="tw-chip" data-how="${k}" aria-checked="${i === 0}">${esc(l)}</button>`).join('')}</div></div>
        <div class="tw-row"><span class="tw-lab">누구의 아이디어에서 왔나요?</span><div class="tw-chips" role="group" aria-label="아이디어의 출처">${chips('src', [])}</div></div>
        <button type="button" class="btn primary" id="tw-add" ${w.ideas.length >= TW_LIMITS.ideas ? 'disabled' : ''}>모둠 아이디어 넣기</button>
      </div>
      ${w.ideas.length ? `<ol class="ideas tw-ideas no-gloss">${w.ideas.map((x, i) => `<li>
        <div class="idea-top"><span class="idea-txt">${esc(x.t)}</span><small class="idea-src">${esc(HOW[x.how])}${x.src.length ? `: ${esc(x.src.join(', '))}` : ''}</small><button type="button" class="link idea-del" data-tw-del="${i}" aria-label="모둠 아이디어 ${i + 1}번 지우기">지우기</button></div>
        <div class="conds" role="group" aria-label="모둠 아이디어 ${i + 1}번이 만족하는 적정기술 조건">${CONDS.map((c) => `<button type="button" class="cond" data-tw-idea="${i}" data-tw-cond="${c.key}" aria-pressed="${x.c.includes(c.key)}">${esc(c.name)}</button>`).join('')}</div>
      </li>`).join('')}</ol>` : ''}
      <p class="tw-count ${w.ideas.length >= 2 ? 'ok' : ''}">모둠 아이디어 <b>${w.ideas.length}가지</b> <span class="muted">(창의성 기준: 실현 가능한 아이디어 2가지 이상)</span></p>
    </div>

    <div class="card step-block tw-card">
      <h3><i>3</i>선정과 구체화</h3>
      ${w.ideas.length ? `<p class="tw-lab">구체화할 아이디어 고르기</p>
        <div class="tw-pick" role="radiogroup" aria-label="구체화할 모둠 아이디어">${w.ideas.map((x, i) => `<button type="button" role="radio" class="tw-pick-btn" data-pick="${i}" aria-checked="${w.pick === i}"><b>${i + 1}</b>${esc(x.t)}</button>`).join('')}</div>
        ${field('tw-why', '고른 이유', '고른 이유', w.why, '예: 마을에서 구하는 대나무로 만들 수 있고, 아이도 혼자 밀 수 있어서', TW_LIMITS.why)}`
        : '<p class="muted">2단계에서 모둠 아이디어를 넣으면 여기에서 하나를 골라요.</p>'}
      <div class="field"><label for="tw-parts">현지 재료와 부품 <small class="muted">(쉼표로 나눠 적어요)</small></label><div class="with-mic"><textarea id="tw-parts" rows="2" maxlength="${TW_LIMITS.parts}" placeholder="예: 대나무, 헌 자전거 바퀴, 비닐, 끈, 못">${esc(w.parts)}</textarea>${micButton('tw-parts', '재료와 부품')}</div></div>
      <div class="tw-parts" id="tw-parts-out">${partsList(w.parts).map((x) => `<span>${esc(x)}</span>`).join('')}</div>
      <p class="tw-lab">작동 방법 <small class="muted">(사용하는 순서)</small></p>
      <ol class="tw-steps">${w.steps.map((st, i) => `<li><div class="with-mic"><input type="text" id="tw-step-${i}" data-step-i="${i}" value="${esc(st)}" maxlength="${TW_LIMITS.step}" placeholder="${esc(['예: 해가 나면 채반을 레일 끝까지 밀어 내놓는다', '예: 소나기가 오면 줄을 당겨 그물 덮개를 내린다', '예: 채반을 처마 밑으로 밀어 넣는다'][i] || '다음 순서')}" aria-label="${i + 1}번째 순서">${micButton(`tw-step-${i}`, `${i + 1}번째 순서`)}</div></li>`).join('')}</ol>
      ${w.steps.length < TW_LIMITS.steps ? '<button type="button" class="link" id="tw-step-add">순서 하나 더</button>' : ''}
    </div>

    ${sketchBlock({ code: TEAM_SKETCH, ideas: [], num: '4', title: '모둠 스케치 다시 그리기', need: true,
      help: `고른 아이디어${picked ? ` ‘${picked.t}’` : ''}를 재료와 작동 순서가 보이게 다시 그려요. 부품 이름과 움직이는 방향(화살표)을 적으면 좋아요. 종이에 함께 그린 그림을 사진으로 올려도 돼요.`,
      ph: '예: 줄을 당기면 그물 덮개가 내려오고, 채반은 레일을 따라 처마 밑으로 들어가요' })}

    <div class="card step-block tw-card" aria-live="polite">
      <h3>모둠 점검</h3>
      <ul class="lint" id="tw-lint">${lint.map((l) => `<li class="${l.level}">${esc(l.msg)}</li>`).join('')}</ul>
      <div class="row no-print" style="margin-top:12px">
        <button type="button" class="btn primary" id="tw-print">모둠 결과 인쇄 또는 PDF로 저장</button>
        <button type="button" class="link" id="tw-reset">모둠 활동 비우기</button>
      </div>
    </div>

    <div class="tw-sheet print-only" aria-hidden="true">
      <h2>모둠 결과</h2>
      <p><b>모둠원</b> ${esc(names.join(', '))}</p>
      <p><b>모둠 POV</b> ${esc(povSentence(w.pov) || '(아직 합의하지 않음)')}${w.from.length ? ` <small>근거: ${esc(w.from.join(', '))}</small>` : ''}</p>
      <p><b>모둠 아이디어 ${w.ideas.length}가지</b></p>
      <ol>${w.ideas.map((x, i) => `<li>${esc(x.t)} <small>(${esc(HOW[x.how])}${x.src.length ? `: ${esc(x.src.join(', '))}` : ''})</small>${w.pick === i ? ' <b>← 선정</b>' : ''}</li>`).join('')}</ol>
      ${picked ? `<p><b>고른 이유</b> ${esc(w.why)}</p>` : ''}
      <p><b>현지 재료와 부품</b> ${esc(partsList(w.parts).join(', ') || '-')}</p>
      <p><b>작동 방법</b></p><ol>${w.steps.filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${teamSk ? sketchFigures(teamSk, []) : ''}
    </div>
  </section>`;
}

/**
 * @param {HTMLElement} root
 * @param {any} ctx
 * @param {any[]} rows
 * @param {(focus?:string) => void} rerender 화면만 다시 그린다(스크롤 유지)
 */
export function mountTeamWork(root, ctx, rows, rerender) {
  const box = $('#tw', root);
  if (!box) return;
  const cur = () => teamWorkOf(ctx.S());
  // 모둠 스케치가 있는지 표시를 맞춰 둔다(교사 화면 요약에 쓰임)
  const hasSk = !!loadSketch(TEAM_SKETCH);
  if (cur().sk !== hasSk) ctx.set({ teamWork: { ...cur(), sk: hasSk } }, { render: false });
  /** 저장(render가 참이면 다시 그림) */
  const save = (patch, render = false, focus = '') => {
    ctx.set({ teamWork: { ...cur(), ...patch, at: Date.now() } }, { render: false });
    if (render) rerender(focus); else live();
  };
  const live = () => {
    const w = cur();
    const pov = povSentence(w.pov);
    const out = $('#tw-pov-out', box);
    out.textContent = pov || '세 칸을 채우면 모둠의 문제 정의 문장이 여기 완성돼요.';
    out.classList.toggle('empty-p', !pov);
    const lint = lintTeamWork(w, { sketch: !!loadSketch(TEAM_SKETCH) });
    const pct = completeness(lint);
    $('#tw-pct', box).textContent = `${pct}%`;
    $('#tw-bar', box).style.width = `${pct}%`;
    $('#tw-lint', box).innerHTML = lint.map((l) => `<li class="${l.level}">${esc(l.msg)}</li>`).join('');
    $('#tw-parts-out', box).innerHTML = partsList(w.parts).map((x) => `<span>${esc(x)}</span>`).join('');
  };
  live();

  // ① 모둠 POV
  for (const k of ['user', 'need', 'insight']) {
    $(`#tw-${k}`, box).addEventListener('input', (e) => save({ pov: { ...cur().pov, [k]: /** @type {HTMLInputElement} */ (e.target).value.slice(0, TW_LIMITS.field) } }));
  }
  const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  box.querySelectorAll('[data-from]').forEach((b) => b.addEventListener('click', () => {
    const v = /** @type {HTMLElement} */ (b).dataset.from || '';
    const from = toggle(cur().from, v).slice(0, TW_LIMITS.from);
    b.setAttribute('aria-pressed', String(from.includes(v)));
    save({ from });
  }));
  box.querySelectorAll('[data-seed]').forEach((b) => b.addEventListener('click', () => {
    const r = rows[+(/** @type {HTMLElement} */ (b).dataset.seed || 0)];
    if (!r) return;
    const w = cur();
    const key = `seed${/** @type {HTMLElement} */ (b).dataset.seed}`;
    if ((w.pov.user || w.pov.need || w.pov.insight) && armed !== key) { arm(key, '지금 적은 모둠 POV가 이 문장으로 바뀌어요. 바꾸려면 한 번 더 누르세요.'); return; }
    armed = '';
    const name = memberLabel(r);
    save({ pov: { user: r.o.u || '', need: r.o.nd || '', insight: r.o.i || '' }, from: w.from.includes(name) ? w.from : [...w.from, name] }, true, '#tw-need');
    announce(`${name}의 문장을 가져왔어요. 다른 모둠원의 관찰을 보태어 고쳐 써요.`);
  }));

  // ② 아이디어 재구성
  let how = 'mix';
  /** @type {string[]} */
  let src = [];
  box.querySelectorAll('[data-how]').forEach((b) => b.addEventListener('click', () => {
    how = /** @type {HTMLElement} */ (b).dataset.how || 'mix';
    box.querySelectorAll('[data-how]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  }));
  box.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => {
    const v = /** @type {HTMLElement} */ (b).dataset.src || '';
    src = toggle(src, v);
    b.setAttribute('aria-pressed', String(src.includes(v)));
  }));
  const add = () => {
    const input = /** @type {HTMLInputElement} */ ($('#tw-idea', box));
    const t = input.value.trim().slice(0, TW_LIMITS.idea);
    if (!t) { toast('모둠 아이디어를 한 줄로 적어 주세요.'); input.focus(); return; }
    if (how === 'mix' && src.length < 2) { toast('합치기는 두 사람 이상의 아이디어를 합쳐요. 출처를 두 명 이상 골라 주세요. 한 사람의 아이디어를 고쳤다면 ‘바꾸기’를 골라요.'); return; }
    const ideas = [...cur().ideas, { t, how, src, c: [] }].slice(0, TW_LIMITS.ideas);
    save({ ideas }, true, '#tw-idea');
    announce(`모둠 아이디어 ${ideas.length}번을 넣었어요.`);
  };
  $('#tw-add', box).addEventListener('click', add);
  $('#tw-idea', box).addEventListener('keydown', (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Enter') { e.preventDefault(); add(); } });
  box.querySelectorAll('[data-tw-del]').forEach((b) => b.addEventListener('click', () => {
    const i = +(/** @type {HTMLElement} */ (b).dataset.twDel || 0);
    const w = cur();
    save({ ideas: w.ideas.filter((_, j) => j !== i), pick: w.pick === i ? -1 : w.pick > i ? w.pick - 1 : w.pick }, true);
  }));
  box.querySelectorAll('[data-tw-cond]').forEach((b) => b.addEventListener('click', () => {
    const el = /** @type {HTMLElement} */ (b);
    const i = +(el.dataset.twIdea || 0), key = el.dataset.twCond || '';
    const ideas = cur().ideas.map((x, j) => (j !== i ? x : { ...x, c: toggle(x.c, key) }));
    el.setAttribute('aria-pressed', String(ideas[i].c.includes(key)));
    save({ ideas });
  }));

  // ③ 선정과 구체화
  box.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => save({ pick: +(/** @type {HTMLElement} */ (b).dataset.pick || 0) }, true, '#tw-why')));
  $('#tw-why', box)?.addEventListener('input', (e) => save({ why: /** @type {HTMLInputElement} */ (e.target).value.slice(0, TW_LIMITS.why) }));
  $('#tw-parts', box).addEventListener('input', (e) => save({ parts: /** @type {HTMLTextAreaElement} */ (e.target).value.slice(0, TW_LIMITS.parts) }));
  box.querySelectorAll('[data-step-i]').forEach((el) => el.addEventListener('input', () => {
    const i = +(/** @type {HTMLElement} */ (el).dataset.stepI || 0);
    const steps = [...cur().steps];
    steps[i] = /** @type {HTMLInputElement} */ (el).value.slice(0, TW_LIMITS.step);
    save({ steps });
  }));
  $('#tw-step-add', box)?.addEventListener('click', () => {
    const steps = [...cur().steps, ''];
    save({ steps }, true, `#tw-step-${steps.length - 1}`);
  });

  bindMics(box);
  mountSketch(root, { code: TEAM_SKETCH, where: '모둠 결과', rerender: () => { ctx.set({ teamWork: { ...cur(), sk: !!loadSketch(TEAM_SKETCH) } }, { render: false }); rerender(); } });

  $('#tw-print', box).addEventListener('click', () => {
    document.body.classList.add('print-team');
    const done = () => { document.body.classList.remove('print-team'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 1500); // afterprint가 없는 브라우저
  });
  $('#tw-reset', box).addEventListener('click', () => {
    if (armed !== 'reset') { arm('reset', '모둠 POV, 모둠 아이디어, 구체화 내용을 모두 비워요(모둠 스케치는 남아요). 비우려면 한 번 더 누르세요.'); return; }
    armed = '';
    save({ ...newTeamWork(), sk: !!loadSketch(TEAM_SKETCH) }, true);
    toast('모둠 활동을 비웠어요.');
  });
}
