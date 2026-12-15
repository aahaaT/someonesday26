// @ts-check
/**
 * 인물에게 직접 묻기 (스토리북 마지막 인터뷰 장면)
 *  - 배포 주소 + 수업 코드: /api/ask (API 키는 서버 비밀값에만 있음)
 *  - Claude 미리보기: sample 기능으로 같은 프롬프트를 보냄
 *  - 그 밖: 상자를 보여 주지 않음
 * 대답에는 늘 'AI가 만든 대답' 표시를 붙인다.
 */
import { buildAskPrompt, isOpenQuestion, openHint, cleanQuestion, cleanAnswer, ASK_LIMITS } from '../core/ask.js';
import { getScenario } from '../../data/index.js';
import { health, api } from '../net/api.js';
import { josa } from '../core/josa.js';
import { esc, $, toast, announce } from './dom.js';

/** @type {Promise<'server'|'need-class'|'claude'|'off'|'none'>|null} */
let modeP = null;
let sampleFn = null;

const withTimeout = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);

/** @param {string} classCode */
function aiMode(classCode) {
  if (!modeP) {
    modeP = (async () => {
      const h = await health();
      if (h) return h.ai ? 'server' : 'off';
      const c = /** @type {any} */ (globalThis).claude;
      if (c && typeof c.use === 'function') {
        sampleFn = await withTimeout(c.use('sample'), 6000);
        if (sampleFn) return 'claude';
      }
      return 'none';
    })();
  }
  return modeP.then((m) => (m === 'server' && !classCode ? 'need-class' : m));
}

function listHTML(asks) {
  return asks.map((x) => `<li>
    <p class="ask-q"><b>나</b> ${esc(x.q)} <span class="tag ${x.open ? 'ok' : ''}">${x.open ? '열린 질문' : '닫힌 질문'}</span></p>
    <div class="ask-a"><small>AI가 만든 대답이에요. 이야기 속 인물의 말이라 사실인지 확인이 필요해요.</small><p>${esc(x.a)}</p></div>
  </li>`).join('');
}

/** 인터뷰 장면의 오른쪽 페이지 아래에 붙일 자리 */
export const askSlot = () => '<div id="ask-slot"></div>';

export async function mountAsk(root, ctx) {
  const slot = $('#ask-slot', root);
  if (!slot) return;
  const S = ctx.S();
  const mode = await aiMode(S.classCode);
  if (!slot.isConnected) return;
  if (mode === 'none' || mode === 'off') return;
  const p = ctx.persona();
  const asks = ctx.sess().asks || [];
  const left = ASK_LIMITS.perPersona - asks.length;
  slot.innerHTML = `<div class="ask card">
    <h4>한 가지 더 물어보기 <span class="tag ai">AI</span></h4>
    <p class="muted">인터뷰를 이어 가 보세요. “언제, 왜, 어떻게”를 넣은 열린 질문을 하면 더 많은 이야기를 들을 수 있어요. 이 사람에게는 ${ASK_LIMITS.perPersona}번까지 물을 수 있어요.</p>
    ${asks.length ? `<ul class="asks">${listHTML(asks)}</ul>` : ''}
    ${mode === 'need-class' ? '<p class="ask-hint">처음 화면에서 선생님이 알려 준 수업 코드를 넣으면 질문할 수 있어요.</p>'
      : left > 0 ? `<form id="ask-form" class="ask-form" autocomplete="off">
        <label class="sr" for="ask-q">${esc(p.title)}에게 할 질문</label>
        <input type="text" id="ask-q" maxlength="${ASK_LIMITS.question}" placeholder="예: 그날 가장 힘들었던 순간은 언제였어요?">
        <button class="btn primary" id="ask-send">묻기</button>
      </form>
      <p class="ask-hint" id="ask-hint" aria-live="polite"></p>`
      : '<p class="ask-hint">질문을 모두 했어요. 들은 이야기는 보고서에 함께 남아요.</p>'}
  </div>`;
  const form = $('#ask-form', slot);
  if (!form) return;
  const input = /** @type {HTMLInputElement} */ ($('#ask-q', slot));
  const hint = $('#ask-hint', slot);
  const send = /** @type {HTMLButtonElement} */ ($('#ask-send', slot));
  let warnedFor = '';
  input.addEventListener('input', () => {
    if (warnedFor && input.value.trim() !== warnedFor) { warnedFor = ''; send.textContent = '묻기'; }
    hint.textContent = input.value.trim().length > 3 ? openHint(input.value) : '';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = cleanQuestion(input.value);
    if (q.length < 2) { toast('질문을 적어 주세요.'); return; }
    const open = isOpenQuestion(q);
    if (!open && warnedFor !== q) { warnedFor = q; hint.textContent = openHint(q); send.textContent = '그래도 묻기'; return; }
    send.disabled = true; input.disabled = true;
    hint.textContent = `${josa(p.title, '이')} 생각하는 중이에요…`;
    let answer = '', err = '';
    if (mode === 'server') {
      const res = await api.ask(ctx.S().classCode, p.code, q);
      if (res.error) err = res.message; else answer = res.answer;
    } else if (mode === 'claude' && sampleFn) {
      try {
        const scen = getScenario(p.scenId);
        const pr = buildAskPrompt(scen, p, ctx.pages(), q);
        const r = await sampleFn(`${pr.system}\n\n[학생의 질문]\n${pr.user}`, { modelTier: 'quick', cache: false });
        answer = cleanAnswer(r.text);
      } catch (x) { err = /** @type {any} */ (x)?.code === 'rate_limited' ? '질문이 너무 많아요. 잠시 뒤 다시 해 보세요.' : 'AI가 지금 대답하지 못했어요.'; }
    }
    if (err || !answer) { hint.textContent = err || 'AI가 대답하지 못했어요.'; send.disabled = false; input.disabled = false; return; }
    announce(`${p.title}의 대답: ${answer}`);
    ctx.patchSess({ asks: [...(ctx.sess().asks || []), { q, a: answer, open, at: Date.now() }] });
  });
}
