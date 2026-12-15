// @ts-check
/**
 * 1단계 두 번째 화면: 고른 문제 살펴보기
 *  문제 상황·탐구 질문·현지 사실 → ① 몸으로 느껴 보기 → ② 떠오른 아이디어 → 룰렛
 */
import { esc, circled, $, toast } from './dom.js';
import { FEELS, openFeel } from './feel.js';
import { DEMO } from '../core/mode.js';

let ideaEditing = false;

/** ① 몸으로 느껴 보기 ② 떠오른 아이디어 */
function prep(s, S) {
  const pk = S.park[s.id];
  const felt = S.felt[s.id];
  const f = FEELS[s.code];
  const saved = pk && !ideaEditing;
  return `<div class="prep">
    <h3>사람을 만나기 전에</h3>
    ${f ? `<section class="prep-step${felt ? ' done' : ''}" id="feel-box">
      <h4><i>1</i>몸으로 느껴 보기</h4>
      <p>${esc(f.intro)}</p>
      <div class="row"><button class="btn lantern big" id="feel-open">${felt ? '다시 느껴 보기' : '몸으로 느껴 보기'}</button>${felt ? '<span class="tag ok">느껴 봤어요</span>' : ''}</div>
    </section>` : ''}
    <section class="prep-step${saved ? ' done' : ''}" id="park-box">
      <h4><i>${f ? 2 : 1}</i>떠오른 아이디어</h4>
      <p>문제를 읽고 몸으로 느껴 보니 떠오른 발명 아이디어가 있나요? 그런 생각이 드는 건 자연스러워요. 잊지 않게 적어 두고, 하루를 따라가 본 뒤 보고서에서 다시 꺼내 볼게요.</p>
      ${saved ? `<div class="parked no-gloss"><span class="tag">${pk.none ? '아직 없음' : '적어 둠'}</span><p>${pk.none ? '아직 떠오른 아이디어가 없어요.' : esc(pk.text)}</p><button class="link" id="park-edit">고치기</button></div>`
        : `<label class="field"><span>지금 떠오른 아이디어</span><textarea id="park-text" maxlength="200" placeholder="예: 비가 오면 저절로 닫히는 건조대">${esc(pk?.text || '')}</textarea></label>
      <div class="row"><button class="btn primary" id="park-save">적어 두기</button><button class="btn ghost" id="park-none">아직 떠오른 게 없어요</button></div>`}
    </section>
    <div class="row prep-go">
      <button class="btn primary big" id="go-roulette" ${pk || DEMO ? '' : 'disabled'}>이 마을 사람들 만나러 가기</button>
      <span class="muted">${pk ? `룰렛에는 이 마을에 사는 ${s.jobs.length}명이 실루엣으로만 보여요.` : '떠오른 아이디어를 먼저 적어 주세요(없으면 "아직 떠오른 게 없어요").'}</span>
    </div>
  </div>`;
}

export function render(root, ctx) {
  const S = ctx.S();
  const s = ctx.scen();
  root.innerHTML = `
  <section class="band">
    <button class="link back" data-go="start">← 다른 문제 고르기</button>
    <article class="detail card" id="detail" style="--acc:${s.palette.accent}">
      <p class="pcard-no">예제 ${circled(s.no)} · ${esc(s.country)}, ${esc(s.place)}</p>
      <h2>${esc(s.title)}</h2>
      <div class="detail-grid">
        <div>
          <h4>문제 상황</h4>
          ${s.problem.map((p) => `<blockquote>${esc(p)}</blockquote>`).join('')}
          <p class="src">출처: 수업 자료 「적정기술 공학적 문제 예제」</p>
        </div>
        <div>
          <h4>탐구 질문</h4>
          <ol>${s.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
          <h4>이 마을에 대해 알아 두면 좋은 사실</h4>
          <ul class="facts">${s.facts.map((f) => `<li>${esc(f.text)}<a href="${esc(f.src.url)}" target="_blank" rel="noopener">출처: ${esc(f.src.title)}</a></li>`).join('')}</ul>
        </div>
      </div>
      ${prep(s, S)}
    </article>
  </section>`;

  $('#go-roulette', root)?.addEventListener('click', () => ctx.go('roulette'));

  const toIdea = () => requestAnimationFrame(() => {
    document.getElementById('park-box')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    /** @type {HTMLElement|null} */ (document.getElementById('park-text'))?.focus({ preventScroll: true });
  });

  // ① 몸으로 느껴 보기 → 끝나면 ② 떠오른 아이디어로
  $('#feel-open', root)?.addEventListener('click', () => {
    openFeel(s, ({ done, result, go }) => {
      if (done) ctx.set({ felt: { ...ctx.S().felt, [s.id]: { at: Date.now(), result } } });
      if (go) toIdea();
    });
  });

  // ② 떠오른 아이디어
  $('#park-save', root)?.addEventListener('click', () => {
    const text = /** @type {HTMLTextAreaElement} */ ($('#park-text', root)).value.trim();
    if (!text) { toast('아이디어를 적거나 "아직 떠오른 게 없어요"를 눌러 주세요.'); return; }
    ideaEditing = false;
    ctx.set({ park: { ...S.park, [s.id]: { text: text.slice(0, 200), none: false, at: Date.now() } } });
    requestAnimationFrame(() => document.getElementById('park-box')?.scrollIntoView({ block: 'start' }));
    toast('떠오른 아이디어를 적어 두었어요. 보고서에서 다시 만나요.');
  });
  $('#park-none', root)?.addEventListener('click', () => {
    ideaEditing = false;
    ctx.set({ park: { ...S.park, [s.id]: { text: '', none: true, at: Date.now() } } });
    requestAnimationFrame(() => document.getElementById('park-box')?.scrollIntoView({ block: 'start' }));
  });
  $('#park-edit', root)?.addEventListener('click', () => { ideaEditing = true; ctx.set({}); toIdea(); });
}
