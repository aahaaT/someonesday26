// @ts-check
/**
 * 5단계: 문제 찾기 — 근거 단서 → 문제 정의(POV) → 발상 도구로 아이디어 1가지 → 적정기술 조건 확인 → 아이디어 스케치(꼭)
 * 아이디어를 2가지 이상으로 넓히는 일은 모둠 분석(모둠 POV 합의 → 재구성 → 선정·구체화)에서 한다.
 * 쓰는 양을 줄이려고 공감 지도와 HMW 칸은 뺐다. HMW 질문은 필요 문장에서 저절로 만들어 아이디어의 출발점으로 보여 준다.
 * 탐구 질문은 고르지 않고 참고로만 보여 준다.
 */
import { renderScene } from '../render/scene.js';
import { povSentence, needToHmw, lintDefine, completeness } from '../core/define.js';
import { TOOLS, SCAMPER, FORCE_TARGET, CONDS, IDEA_LIMITS, IDEA_SOLO, cleanIdeas, drawCards, ideaSource } from '../core/ideas.js';
import { esc, $, announce, toast } from './dom.js';
import { mountClues } from './book.js';
import { sfx } from './sfx.js';
import { micButton, bindMics } from './voice.js';
import { sketchBlock, mountSketch, loadSketch } from './sketch.js';

/** 도구 칸의 잠깐 상태(다시 그려도 유지): 고른 SCAMPER 글자, 뽑은 카드, 고른 카드 */
const ui = { key: '', letter: 'S', cards: /** @type {string[]} */ ([]), card: '', warnedSk: false };

/** 문제 정의 칸 하나(입력 칸 + 말로 입력하기 단추) */
function povField(key, label, name, value, ph) {
  return `<div class="field"><label for="f-${key}">${label}</label><div class="with-mic"><input type="text" id="f-${key}" data-f="${key}" value="${esc(value)}" placeholder="${esc(ph)}">${micButton(`f-${key}`, name)}</div></div>`;
}

export function render(root, ctx) {
  const scen = ctx.scen();
  const p = ctx.persona();
  const pages = ctx.pages();
  let ss = ctx.sess();
  // 스케치는 그림 저장소에 있다. 점검·교사 화면이 같은 값을 보도록 세션의 표시를 맞춰 둔다(다시 그리지 않음)
  const hasSk = !!loadSketch(p.code);
  if (!!ss.define.sketch !== hasSk) { ctx.patchSess({ define: { ...ss.define, sketch: hasSk } }, false); ss = ctx.sess(); }
  const k = ss.problem ?? 0;
  const pg = pages[k];
  const d = ss.define;
  const ideas = cleanIdeas(d.ideas);
  const tool = d.tool && TOOLS[d.tool] ? d.tool : '';
  if (ui.key !== p.code) Object.assign(ui, { key: p.code, letter: 'S', cards: drawCards(), card: '', warnedSk: false });
  const target = FORCE_TARGET[scen.code] || '우리 문제의 물건';
  const { svg, anchors } = renderScene(pg, scen, p);
  const foundAll = pages.flatMap((x) => x.clues.map((c) => ({ ...c, no: x.no, slot: x.slot }))).filter((c) => ss.found[c.id]);
  const hereUnfound = pg.clues.filter((c) => !ss.found[c.id]).length;
  const suggestedQ = new Set(foundAll.filter((c) => d.clues.includes(c.id)).flatMap((c) => c.q));
  const userHint = `${p.age}살 ${p.jobName} ${p.name}`;
  const full = ideas.length >= IDEA_SOLO; // 개인은 1가지(예전에 더 낸 아이디어는 그대로 보여 준다)

  root.innerHTML = `
  <section class="band" style="--acc:${scen.palette.accent}">
    <div class="ctx"><span class="dot"></span><b>${pg.no}장 ${esc(pg.slot)}: ${esc(pg.title)}</b><button class="link" data-go="journey">다른 장면 고르기</button></div>
    <div class="def-grid">
      <div class="def-left">
        <div class="scene-box" id="scene-box">${svg}</div>
        <div class="card" style="padding:16px">
          <p style="margin:0 0 6px"><b>${esc(p.title)}의 말</b></p>
          <p class="ptext" style="font-size:16px;margin:0">“${esc(pg.say)}”</p>
        </div>
        <div class="card" style="padding:16px">
          <h4>근거로 쓸 관찰 단서 고르기</h4>
          ${hereUnfound ? `<p class="muted" style="font-size:14px">이 장면에 아직 찾지 못한 단서가 ${hereUnfound}개 있어요. 그림 속 물건에 마우스를 올려 보세요. 단서가 있는 물건은 빛나요.</p>` : ''}
          ${foundAll.length ? `<div class="checks">${foundAll.map((c) => `<label class="${c.no === pg.no ? 'sugg' : ''}"><input type="checkbox" data-clue="${c.id}" ${d.clues.includes(c.id) ? 'checked' : ''}><span><small>${c.no}장 ${esc(c.slot)}${c.no === pg.no ? ', 고른 장면' : ''}</small><b>${esc(c.label)}</b> <span class="obs">${esc(c.obs)}</span></span></label>`).join('')}</div>`
            : '<p class="empty">아직 찾은 단서가 없어요. 스토리북으로 돌아가 단서를 찾아 오세요.</p>'}
        </div>
        <details class="card refq" style="padding:14px 16px">
          <summary><b>참고: 공학적 문제의 탐구 질문</b></summary>
          <p class="muted" style="font-size:14px;margin:8px 0">아이디어를 낼 때 참고하세요. 고른 단서와 관련된 질문에는 노란 표시가 있어요.</p>
          <ol class="refq-list">${scen.questions.map((q, qi) => `<li class="${suggestedQ.has(qi) ? 'sugg' : ''}">${esc(q)}${suggestedQ.has(qi) ? ' <small>고른 단서와 관련</small>' : ''}</li>`).join('')}</ol>
        </details>
      </div>

      <form class="def-right" id="defform" autocomplete="off">
        <div class="step-block card">
          <h3><i>1</i>문제 정의 문장(POV) 만들기</h3>
          <p class="muted">해결책(만들 물건)은 아직 쓰지 않아요. 사용자, 필요, 그 이유만 써요.</p>
          <div class="pov">
            ${povField('user', '누가 (사용자)', '사용자', d.user, `예: ${userHint}`)}
            ${povField('need', '무엇이 필요한가 (필요)', '필요', d.need, '예: 비가 갑자기 와도 수확물이 젖지 않는 것')}
            ${povField('insight', '왜냐하면 (관찰에서 찾은 이유)', '이유', d.insight, '예: 집을 비운 사이 소나기가 오면 아무도 채반을 옮길 수 없기')}
          </div>
          ${micButton('f-user', '') ? '<p class="muted mic-hint">마이크 단추를 누르고 말하면 글로 적혀요. 다 말하면 저절로 멈춰요.</p>' : ''}
          <div class="preview no-gloss" id="pov-out"></div>
        </div>

        <div class="step-block card">
          <h3><i>2</i>발상 도구로 아이디어 1가지 내기</h3>
          <p class="muted" style="margin-top:0">혼자서는 가장 마음에 드는 아이디어 1가지를 내고 그림으로 그려요. 모둠 분석에서 모둠원의 아이디어를 합치고 바꿔 2가지 이상으로 넓혀요.</p>
          <p class="idea-q no-gloss" id="idea-q"></p>
          <div class="tool-pick" role="radiogroup" aria-label="아이디어 발상 도구">
            ${Object.entries(TOOLS).map(([key, t]) => `<button type="button" role="radio" class="tool-btn" data-tool="${key}" aria-checked="${tool === key}"><b>${t.name}</b><small>${t.short}</small></button>`).join('')}
          </div>
          ${tool === 'scamper' ? `
            <div class="scamper" role="radiogroup" aria-label="SCAMPER 질문">
              ${SCAMPER.map((s) => `<button type="button" role="radio" class="sc-btn" data-letter="${s.key}" aria-checked="${ui.letter === s.key}"><b>${s.key}</b>${esc(s.name)}</button>`).join('')}
            </div>
            <p class="tool-prompt"><b>${ui.letter} ${esc(SCAMPER.find((s) => s.key === ui.letter)?.name || '')}</b> ${esc(SCAMPER.find((s) => s.key === ui.letter)?.q || '')}</p>`
          : tool === 'force' ? `
            <p class="muted" style="margin:0 0 8px">대상 <b>${esc(target)}</b>에 관계없어 보이는 물건을 억지로 이어 붙여 보세요. 엉뚱할수록 좋아요.</p>
            <div class="force">
              <span class="force-target">${esc(target)}</span><span aria-hidden="true">+</span>
              ${ui.cards.map((c) => `<button type="button" class="force-card" data-card="${esc(c)}" aria-pressed="${ui.card === c}">${esc(c)}</button>`).join('')}
              <button type="button" class="link" id="redraw">다른 카드 뽑기</button>
            </div>
            <p class="tool-prompt">${ui.card ? `<b>${esc(target)} + ${esc(ui.card)}</b> 이 둘을 합치면 어떤 물건이 될까요?` : '카드 하나를 고르세요.'}</p>`
          : '<p class="muted" style="margin:6px 0 0">도구를 하나 고르면 생각을 돕는 질문이 나와요.</p>'}
          ${tool ? `<div class="idea-add">
            <input type="text" id="idea-text" maxlength="${IDEA_LIMITS.text}" placeholder="${full ? '아이디어 1가지를 냈어요. 바꾸려면 아래에서 지우고 다시 넣어요' : '예: 비가 오면 지붕이 저절로 내려오는 채반'}" ${full ? 'disabled' : ''} aria-label="아이디어">
            ${full ? '' : micButton('idea-text', '아이디어')}
            <button type="button" class="btn primary" id="idea-add" ${full ? 'disabled' : ''}>아이디어 넣기</button>
          </div>` : ''}
          ${ideas.length ? `<ol class="ideas no-gloss">${ideas.map((x, i) => `
            <li>
              <div class="idea-top"><span class="idea-txt">${esc(x.t)}</span>${x.g ? `<small class="idea-src">${esc(ideaSource(x.g))}</small>` : ''}<button type="button" class="link idea-del" data-del="${i}" aria-label="${i + 1}번 아이디어 지우기">지우기</button></div>
              <div class="conds" role="group" aria-label="${i + 1}번 아이디어가 만족하는 적정기술 조건">${CONDS.map((c) => `<button type="button" class="cond" data-idea="${i}" data-cond="${c.key}" aria-pressed="${x.c.includes(c.key)}">${esc(c.name)}</button>`).join('')}</div>
            </li>`).join('')}</ol>
            <p class="muted" style="font-size:13.5px;margin:6px 0 0">아이디어가 만족하는 적정기술 조건을 눌러 표시하세요.${ideas.length > IDEA_SOLO ? ' 예전에 낸 아이디어가 여러 개 있어요. 가장 마음에 드는 1가지만 남기고, 나머지는 모둠 활동에서 꺼내 보세요.' : ''}</p>` : ''}
        </div>

        ${sketchBlock({ code: p.code, ideas, need: true, help: '내 아이디어의 생김새와 쓰는 모습을 그림으로 나타내요. 여기에 직접 그리거나, 종이에 그린 그림을 사진으로 올려도 돼요. 스케치까지 해야 보고서가 완성되고, 모둠 활동에서 모둠원에게 보여 줄 수 있어요. 갤러리에는 내 문장 옆에 작게 함께 보여요(이름 없이). 종이 사진에는 이름이나 얼굴이 찍히지 않게 해 주세요.' })}

        <div class="step-block card" aria-live="polite">
          <h3>자기 점검 <span class="muted" id="pct" style="font:600 15px var(--sans);margin-left:auto"></span></h3>
          <div class="meter"><i id="pct-bar"></i></div>
          <ul class="lint" id="lint"></ul>
          <div class="row" style="margin-top:14px"><button type="button" class="btn primary big" id="to-report">보고서 만들기</button><span class="muted" id="to-report-note">${hasSk ? '점검 항목을 채울수록 보고서가 좋아져요.' : '보고서는 아이디어 스케치까지 해야 완성돼요. 종이에 그린 그림 사진도 돼요.'}</span></div>
        </div>
      </form>
    </div>
  </section>`;

  // 해결책 경고가 새로 뜰 때마다 센다(교사 화면: 해결책 경고가 자주 뜬 학생)
  const solWarned = (lint) => lint.some((l) => l.key === 'need' && l.level === 'warn' && l.msg.includes('해결책'));
  let wasSol = solWarned(lintDefine(d));
  const live = () => {
    const cur = ctx.sess().define;
    const pov = povSentence(cur);
    const povEl = $('#pov-out', root);
    povEl.textContent = pov || '세 칸을 채우면 문제 정의 문장이 여기 완성돼요.';
    povEl.classList.toggle('empty-p', !pov);
    const hmw = needToHmw(cur.need);
    $('#idea-q', root).innerHTML = hmw ? `아이디어를 낼 질문 <b>${esc(hmw)}</b>`
      : cur.need.trim() ? `이 필요를 채울 방법을 떠올려요 <b>${esc(cur.need.trim())}</b>` : '<span class="muted">위에서 필요를 먼저 쓰면, 아이디어를 낼 질문이 여기 생겨요.</span>';
    const lint = lintDefine(cur);
    const sol = solWarned(lint);
    if (sol && !wasSol) ctx.patchSess({ define: { ...cur, solWarn: (cur.solWarn || 0) + 1 } }, false);
    wasSol = sol;
    const pct = completeness(lint);
    $('#pct', root).textContent = `${pct}%`;
    $('#pct-bar', root).style.width = `${pct}%`;
    $('#lint', root).innerHTML = lint.map((l) => `<li class="${l.level}">${esc(l.msg)}</li>`).join('');
  };
  live();

  const upd = (patch, render = false) => { ctx.patchSess({ define: { ...ctx.sess().define, ...patch } }, render); if (!render) live(); };
  root.querySelectorAll('[data-f]').forEach((el) => el.addEventListener('input', () => upd({ [/** @type {HTMLElement} */ (el).dataset.f]: /** @type {HTMLInputElement} */ (el).value })));
  root.querySelectorAll('[data-clue]').forEach((el) => el.addEventListener('change', () => {
    const clues = [...root.querySelectorAll('input[data-clue]:checked')].map((x) => /** @type {HTMLElement} */ (x).dataset.clue);
    ctx.patchSess({ define: { ...ctx.sess().define, clues } }); // 다시 그려 관련 질문 표시 갱신
  }));
  mountClues($('#scene-box', root), pg, anchors, ss.found, (c) => {
    if (!ss.found[c.id]) { sfx.clue(); announce(`단서를 찾았어요: ${c.label}`); }
    ctx.patchSess({ found: { ...ss.found, [c.id]: true } });
  });

  // 다시 그리지 않는 갱신(조건 토글)이 있으므로 아이디어 목록은 늘 현재 세션에서 읽는다
  const curIdeas = () => cleanIdeas(ctx.sess().define.ideas);
  // 발상 도구
  root.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => upd({ tool: /** @type {HTMLElement} */ (b).dataset.tool }, true)));
  root.querySelectorAll('[data-letter]').forEach((b) => b.addEventListener('click', () => { ui.letter = /** @type {HTMLElement} */ (b).dataset.letter || 'S'; ctx.patchSess({}, true); }));
  root.querySelectorAll('[data-card]').forEach((b) => b.addEventListener('click', () => { ui.card = /** @type {HTMLElement} */ (b).dataset.card || ''; ctx.patchSess({}, true); }));
  $('#redraw', root)?.addEventListener('click', () => { ui.cards = drawCards(); ui.card = ''; ctx.patchSess({}, true); });
  const addIdea = () => {
    const input = /** @type {HTMLInputElement|null} */ ($('#idea-text', root));
    const t = (input?.value || '').trim();
    if (!t) { toast('아이디어를 한 줄로 적어 주세요.'); input?.focus(); return; }
    const g = tool === 'scamper' ? ui.letter : tool === 'force' ? (ui.card ? `${target} + ${ui.card}` : '강제결합법') : '';
    const next = cleanIdeas([...curIdeas(), { t, g, c: [] }]);
    upd({ ideas: next }, true);
    announce(`아이디어 ${next.length}번을 넣었어요.`);
    /** @type {HTMLInputElement|null} */ ($('#idea-text', root))?.focus();
  };
  $('#idea-add', root)?.addEventListener('click', addIdea);
  $('#idea-text', root)?.addEventListener('keydown', (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Enter') { e.preventDefault(); addIdea(); } });
  root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
    const i = +(/** @type {HTMLElement} */ (b).dataset.del);
    upd({ ideas: curIdeas().filter((_, j) => j !== i) }, true);
  }));
  root.querySelectorAll('[data-cond]').forEach((b) => b.addEventListener('click', () => {
    const el = /** @type {HTMLElement} */ (b);
    const i = +(el.dataset.idea), key = el.dataset.cond || '';
    const next = curIdeas().map((x, j) => (j !== i ? x : { ...x, c: x.c.includes(key) ? x.c.filter((c) => c !== key) : [...x.c, key] }));
    el.setAttribute('aria-pressed', String(next[i].c.includes(key)));
    upd({ ideas: next });
  }));
  bindMics(root);
  mountSketch(root, { code: p.code, rerender: () => ctx.patchSess({}, true) });
  $('#defform', root).addEventListener('submit', (e) => e.preventDefault());
  $('#to-report', root).addEventListener('click', () => {
    if (!loadSketch(p.code) && !ui.warnedSk) { // 스케치는 꼭: 한 번은 그 칸으로 데려간다(두 번째 누르면 미완성 보고서로)
      ui.warnedSk = true;
      const msg = '보고서를 완성하려면 아이디어 스케치가 필요해요. 직접 그리거나 종이 그림 사진을 올려 주세요. 그래도 지금 보고서를 보려면 한 번 더 누르세요.';
      toast(msg); announce(msg);
      const b = $('#sk-block', root);
      b.scrollIntoView({ block: 'center', behavior: 'smooth' });
      /** @type {HTMLElement|null} */ ($('#sk-draw', b))?.focus({ preventScroll: true });
      return;
    }
    ctx.go('report');
  });
}
