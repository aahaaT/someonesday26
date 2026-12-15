// @ts-check
/** 2단계: 실루엣 룰렛 — rAF 애니메이션 + 결정적 결과(시드) + 틱 효과음 */
import { generateCast, spinTarget, markSeen, GROUP_LABEL } from '../core/persona.js';
import { freshSeed, encodeSeed } from '../core/rng.js';
import { figure } from '../render/figure.js';
import { portraitSVG } from '../render/scene.js';
import { esc, $, announce, reducedMotion } from './dom.js';
import { sfx } from './sfx.js';

const NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟'];
/** 룰렛 한 칸의 각도(문제마다 사람 수가 다르다) */
const segOf = (cast) => 360 / cast.length;
/** 직업 맞히기 진행(다시 그려도 이어지게): 틀려서 사라진 직업들 */
let draft = { code: '', wrong: /** @type {string[]} */ ([]) };
let rotation = 0;
let spinning = false;

function polar(r, deg) {
  const a = (deg * Math.PI) / 180;
  return [+(r * Math.cos(a)).toFixed(2), +(r * Math.sin(a)).toFixed(2)];
}

function wheelSVG(cast, landed, scen) {
  const R = 184;
  const fills = ['#ffe2a0', '#ffd27a'];
  // 칸 수가 홀수면 첫 칸과 마지막 칸이 같은 색으로 붙지 않게 마지막 칸만 세 번째 색
  const fillOf = (i) => (cast.length % 2 && i === cast.length - 1 ? '#ffc861' : fills[i % 2]);
  const SEG = segOf(cast);
  const wedges = cast.map((p, i) => {
    const c = -90 + i * SEG;
    const [x0, y0] = polar(R, c - SEG / 2), [x1, y1] = polar(R, c + SEG / 2);
    const fig = figure({ group: p.group, g: p.g, hat: p.hat, item: p.item === 'pack' ? 'pack' : 'none', coat: p.coat, pose: 'stand', x: 0, y: 0, s: 0.62 });
    return `<g class="wedge${landed != null && landed !== i ? ' dim' : ''}" aria-label="알 수 없는 사람 ${i + 1}">
      <path d="M0,0 L${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1} Z" fill="${fillOf(i)}" stroke="#221d45" stroke-width="3"/>
      <g transform="rotate(${c + 90}) translate(0,-80)" fill="#221d45" style="color:#221d45">${fig}</g>
    </g>`;
  }).join('');
  const bulbs = Array.from({ length: 24 }, (_, i) => { const [x, y] = polar(194, i * 15); return `<circle class="bulb" cx="${x}" cy="${y}" r="4.5"/>`; }).join('');
  return `<svg class="wheel" viewBox="-205 -205 410 410" role="img" aria-label="${esc(scen.place)} 사람 ${NUM[cast.length]} 명의 실루엣 룰렛">
    <circle r="200" fill="#221d45"/>
    <g id="wheel-rot" transform="rotate(${rotation})">${wedges}</g>
    <g>${bulbs}</g>
  </svg>`;
}

/**
 * 룰렛이 멈춘 뒤: 실루엣만 보고 직업 맞히기(= 첫인상 + 정체 확인)
 * 틀린 직업 버튼은 사라지고, 맞히면 나머지가 사라지며 정체가 드러난다. 몇 번째에 맞혔는지 센다.
 */
function guessCard(p, cast, scen) {
  const sky = scen.palette.sky;
  if (draft.code !== p.code) draft = { code: p.code, wrong: [] };
  const jobs = [...cast].sort((a, b) => a.jobName.localeCompare(b.jobName, 'ko'));
  return `<div class="person imp">
    <div class="person-art" style="background:linear-gradient(${sky[0]},${sky[1]})">${portraitSVG(p)}</div>
    <div>
      <p class="muted" style="margin:0">룰렛이 멈췄어요. 아직 누구인지 몰라요.</p>
      <h2>정체 확인하기</h2>
      <p style="margin-top:0">실루엣만 보고 이 사람이 무슨 일을 할지 골라 보세요. 틀리면 그 직업은 사라지고, 맞히면 정체가 드러나요.</p>
      <div class="chips guess" role="group" aria-label="이 사람의 직업 고르기">${jobs.map((c) => `<button type="button" class="chip" data-guess="${esc(c.jobId)}" ${draft.wrong.includes(c.jobId) ? 'hidden' : ''}>${esc(c.jobName)}</button>`).join('')}</div>
      <p class="guess-n" id="guess-n" aria-live="polite">${draft.wrong.length ? `${draft.wrong.length}번 빗나갔어요. 다시 골라 보세요.` : '첫 짐작이 내 첫인상으로 남아요.'}</p>
    </div>
  </div>`;
}

function impRow(p, imp) {
  if (!imp) return '';
  if (!imp.tries) return `<dt>첫인상</dt><dd>직업 <b class="${imp.jobOk ? 'ok' : 'miss'}">${imp.jobOk ? '맞힘' : '빗나감'}</b></dd>`; // 예전 기록
  return `<dt>정체 확인</dt><dd><b class="${imp.tries === 1 ? 'ok' : 'miss'}">${imp.tries}번째에 맞혔어요</b>${imp.tries > 1 ? `<br><span class="muted">첫 짐작: ${esc(imp.firstName || '')}</span>` : ''}</dd>`;
}

function personCard(p, scen, imp) {
  const sky = scen.palette.sky;
  return `<div class="person">
    <div class="person-art" style="background:linear-gradient(${sky[0]},${sky[1]})">${portraitSVG(p)}</div>
    <div>
      <p class="muted" style="margin:0">룰렛이 멈췄어요. 실루엣의 주인공은…</p>
      <h2>${esc(p.title)}</h2>
      <dl>
        <dt>나이</dt><dd>${p.age}살 (${GROUP_LABEL[p.group]})</dd>
        <dt>하는 일</dt><dd>${esc(p.jobName)}</dd>
        <dt>취미</dt><dd>${esc(p.hobbyName)}</dd>
        <dt>인물 코드</dt><dd><code>${esc(p.code)}</code></dd>
        ${impRow(p, imp)}
      </dl>
      <div class="row">
        <button class="btn primary big" id="open-day">${esc(p.name)}의 하루 열기</button>
        <button class="btn ghost" id="spin-again">다시 돌리기</button>
      </div>
    </div>
  </div>`;
}

export function render(root, ctx) {
  const S = ctx.S();
  const scen = ctx.scen();
  const cast = generateCast(scen, S.seed);
  const landed = S.landed;
  const met = Object.keys(S.sessions).filter((c) => c.startsWith(scen.code + '-'));
  root.innerHTML = `
  <section class="band" style="--acc:${scen.palette.accent}">
    <div class="ctx"><span class="dot"></span><b>예제 ${scen.no}. ${esc(scen.title)}</b><button class="link" data-go="start">문제 바꾸기</button></div>
    <div class="rl-grid">
      <div class="wheel-wrap stage" id="wheel-wrap">
        <div class="pointer" aria-hidden="true"></div>
        ${wheelSVG(cast, landed, scen)}
        <button class="hub" id="spin">${landed == null ? '돌리기' : '다시'}</button>
      </div>
      <div class="rl-side">
        ${landed == null ? `
          <h2>${esc(scen.place)}에 사는 ${NUM[cast.length]} 사람</h2>
          <p>지금은 실루엣만 보여요. 누가 어떤 일을 하고, 몇 살이고, 무엇을 좋아하는지는 아직 몰라요. 룰렛을 돌려 하루를 함께 보낼 사람을 정하세요.</p>
          <p class="muted">겉모습만 보고 그 사람을 다 안다고 할 수 있을까요? 하루를 따라가 보면 알게 될 거예요.</p>
          <button class="btn lantern big" id="spin2">룰렛 돌리기</button>`
        : S.imps[cast[landed].code] ? personCard(cast[landed], scen, S.imps[cast[landed].code]) : guessCard(cast[landed], cast, scen)}
        <div class="seedline">
          <span>탐험 코드 <code>${scen.code}-${encodeSeed(S.seed)}</code></span>
          <span>나온 사람 ${((S.seen || {})[scen.id] || []).length} / ${cast.length}</span>
          <button class="link" id="reseed">새로운 ${NUM[cast.length]} 사람 불러오기</button>
        </div>
        ${met.length ? `<div><h4>이미 만난 사람</h4><div class="met">${met.map((c) => {
          const p = ctx.personaByCode(c);
          return p ? `<button class="chip" data-resume="${esc(c)}">${esc(p.title)}, ${esc(p.jobName)}</button>` : '';
        }).join('')}</div></div>` : ''}
      </div>
    </div>
  </section>`;

  const doSpin = () => spin(root, ctx, cast);
  $('#spin', root).addEventListener('click', doSpin);
  $('#spin2', root)?.addEventListener('click', doSpin);
  $('#spin-again', root)?.addEventListener('click', doSpin);
  $('#open-day', root)?.addEventListener('click', () => ctx.openPersona(cast[landed].code));
  // 직업 맞히기: 틀리면 그 버튼이 사라지고, 맞히면 나머지가 사라진다
  root.querySelectorAll('[data-guess]').forEach((b) => b.addEventListener('click', () => {
    const p = cast[landed];
    const btn = /** @type {HTMLButtonElement} */ (b);
    const id = btn.dataset.guess || '';
    if (ctx.S().imps[p.code] || draft.wrong.includes(id) || btn.classList.contains('right')) return;
    const n = $('#guess-n', root);
    if (id !== p.jobId) {
      draft.wrong.push(id);
      sfx.pick();
      btn.classList.add('gone');
      btn.disabled = true;
      setTimeout(() => { btn.hidden = true; }, reducedMotion() ? 0 : 320);
      if (n) n.textContent = `${draft.wrong.length}번 빗나갔어요. 다시 골라 보세요.`;
      announce(`${btn.textContent}이 아니에요.`);
      return;
    }
    const tries = draft.wrong.length + 1;
    btn.classList.add('right');
    root.querySelectorAll('[data-guess]').forEach((x) => { if (x !== btn) { x.classList.add('gone'); /** @type {HTMLButtonElement} */ (x).disabled = true; } });
    if (n) n.textContent = `${tries}번째에 맞혔어요!`;
    sfx.land();
    const first = draft.wrong[0] || p.jobId;
    const imp = { job: first, firstName: cast.find((c) => c.jobId === first)?.jobName || '', tries, wrong: draft.wrong.slice(), jobOk: tries === 1, at: Date.now() };
    announce(`${tries}번째에 맞혔어요. 정체 공개: ${p.title}, ${p.age}살 ${p.jobName}.`);
    setTimeout(() => ctx.set({ imps: { ...ctx.S().imps, [p.code]: imp } }), reducedMotion() ? 0 : 750);
  }));
  $('#reseed', root).addEventListener('click', () => { if (!spinning) ctx.set({ seed: freshSeed(), spinNo: 0, landed: null }); });
  root.querySelectorAll('[data-resume]').forEach((b) => b.addEventListener('click', () => ctx.openPersona(/** @type {HTMLElement} */ (b).dataset.resume)));
}

function spin(root, ctx, cast) {
  if (spinning) return;
  const S = ctx.S();
  const seen = (S.seen || {})[S.scenId] || [];
  const target = spinTarget(S.seed, S.spinNo, cast, seen); // 아직 안 나온 직업의 사람에게 먼저 멈춤
  const SEG = segOf(cast);
  const g = /** @type {SVGGElement} */ (root.querySelector('#wheel-rot'));
  const wrap = $('#wheel-wrap', root);
  root.querySelectorAll('.wedge').forEach((w) => w.classList.remove('dim'));
  // 목표 칸이 위(포인터)로 오도록: 회전각 ≡ -target*SEG (mod 360)
  const jitter = ((S.spinNo * 37) % 21) - 10;
  const base = ((-target * SEG - rotation) % 360 + 360) % 360;
  const from = rotation;
  const to = rotation + 360 * 5 + base + jitter;
  const dur = reducedMotion() ? 500 : 4200;
  const t0 = performance.now();
  let lastSeg = Math.floor((from + SEG / 2) / SEG);
  spinning = true;
  wrap.classList.add('spinning');
  root.querySelectorAll('#spin,#spin2,#spin-again').forEach((b) => { /** @type {HTMLButtonElement} */ (b).disabled = true; });
  announce('룰렛이 돌아가요.');
  const ease = (t) => 1 - (1 - t) ** 4;
  const frame = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    rotation = from + (to - from) * ease(t);
    g.setAttribute('transform', `rotate(${rotation.toFixed(2)})`);
    const seg = Math.floor((rotation + SEG / 2) / SEG);
    if (seg !== lastSeg) { lastSeg = seg; sfx.tick(); }
    if (t < 1) requestAnimationFrame(frame);
    else {
      rotation = to % 360;
      spinning = false;
      sfx.land();
      const p = cast[target];
      announce(S.imps[p.code] ? `${p.title}, ${p.age}살 ${p.jobName}을 다시 만났어요.` : '룰렛이 멈췄어요. 직업을 골라 정체를 확인해 보세요.');
      ctx.set({ landed: target, spinNo: S.spinNo + 1, seen: { ...(S.seen || {}), [S.scenId]: markSeen(seen, p.jobId, cast.length) } });
    }
  };
  requestAnimationFrame(frame);
}
