// @ts-check
/** 3단계: 하루 스토리북 — 장면 속 단서 찾기 + 기분 추측 → 속마음 확인 */
import { renderScene } from '../render/scene.js';
import { MOODS } from '../core/story.js';
import { josa } from '../core/josa.js';
import { esc, $, faceSVG, ICON, announce, reducedMotion } from './dom.js';
import { sfx, speak, stopSpeak, canSpeak, speaking } from './sfx.js';
import { askSlot, mountAsk } from './ask.js';

let lastNote = null; // { pageNo, clueId }

const NS = 'http://www.w3.org/2000/svg';
let glowSeq = 0;
/**
 * 단서 찾기: 단서가 있는 물건(소품·인물)에 마우스를 올리면 그 물건이 빛나고, 누르면 단서를 찾는다.
 * 늘 빛나지는 않는다. 손가락은 누르는 순간 빛난다. 키보드는 Tab으로 물건을 옮겨 다니고 Enter.
 * 찾은 물건에는 작은 표시가 남는다.
 * @param {Element|null} box 장면 그림을 담은 .scene-box
 * @param {any} pg 장면
 * @param {Record<string, [number, number]>} anchors renderScene이 준 물건 위치
 * @param {Record<string, boolean>} found 찾은 단서
 * @param {(c:any)=>void} onPick
 */
export function mountClues(box, pg, anchors, found, onPick) {
  const svg = box?.querySelector('svg.scene');
  if (!svg) return;
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', '장면 그림. 단서가 숨어 있는 물건을 찾아 눌러 보세요.');
  // 빛나는 효과(SVG 필터: 모든 브라우저에서 SVG 요소에 쓸 수 있음)
  const fid = `glow${++glowSeq}`;
  const defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(NS, 'defs'), svg.firstChild);
  defs.insertAdjacentHTML('beforeend', `<filter id="${fid}" x="-50%" y="-50%" width="200%" height="200%"><feMorphology in="SourceAlpha" operator="dilate" radius="2.5" result="d"/><feGaussianBlur in="d" stdDeviation="3.5" result="b"/><feFlood flood-color="#ffd23f"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`);
  /** @type {SVGSVGElement} */ (svg).style.setProperty('--glow', `url(#${fid})`);
  const used = new Set();
  const marks = [];
  // 누르는 판은 그림 맨 위에 투명하게 따로 깐다(사람 그림 뒤에 가려진 물건도 누를 수 있게). 빛은 물건에 준다.
  const hits = document.createElementNS(NS, 'g');
  hits.setAttribute('class', 'clue-hits');
  const root = /** @type {SVGSVGElement} */ (svg);
  const toRoot = (el) => { const a = root.getScreenCTM(), b = el.getScreenCTM(); return a && b ? a.inverse().multiply(b) : null; };
  for (const c of pg.clues) {
    let el = /** @type {SVGGraphicsElement|null} */ (c.on === 'person' ? svg.querySelector('.fig.main') : [...svg.querySelectorAll(`[data-prop="${c.on}"]`)].find((g) => !used.has(g)) || null);
    if (el && used.has(el)) el = null;
    const [ax, ay] = anchors[c.on] || [200, 150];
    if (!el) { // 하늘처럼 물건이 아닌 곳: 그 자리가 은은하게 밝아진다
      el = /** @type {SVGGraphicsElement} */ (document.createElementNS(NS, 'g'));
      el.innerHTML = `<circle class="clue-spot" cx="${ax}" cy="${ay}" r="30"/>`;
      svg.append(el);
    }
    used.add(el);
    const target = el;
    const bb = el.getBBox(), m = toRoot(el), pad = 8;
    let x0 = bb.x, y0 = bb.y, x1 = bb.x + bb.width, y1 = bb.y + bb.height;
    if (m) {
      const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
      x0 = Math.min(...pts.map((p) => p.x)); x1 = Math.max(...pts.map((p) => p.x));
      y0 = Math.min(...pts.map((p) => p.y)); y1 = Math.max(...pts.map((p) => p.y));
    }
    const isFound = !!found[c.id];
    target.classList.add('clue-obj');
    target.classList.toggle('found', isFound);
    const hit = document.createElementNS(NS, 'rect');
    for (const [k, v] of [['x', x0 - pad], ['y', y0 - pad], ['width', x1 - x0 + pad * 2], ['height', y1 - y0 + pad * 2], ['rx', 10]]) hit.setAttribute(String(k), String(v));
    hit.setAttribute('class', 'clue-hit');
    hit.setAttribute('tabindex', '0');
    hit.setAttribute('role', 'button');
    hit.setAttribute('aria-label', isFound ? `찾은 단서: ${c.label}` : '단서가 숨어 있는 물건');
    hit.dataset.clue = c.id;
    const on = () => target.classList.add('glow'), off = () => target.classList.remove('glow');
    hit.addEventListener('pointerenter', on);
    hit.addEventListener('pointerleave', off);
    hit.addEventListener('pointerdown', on); // 손가락: 누르는 순간 빛난다
    hit.addEventListener('focus', on);
    hit.addEventListener('blur', off);
    const pick = (e) => { e.preventDefault(); onPick(c); };
    hit.addEventListener('click', pick);
    hit.addEventListener('keydown', (e) => { const k = /** @type {KeyboardEvent} */ (e).key; if (k === 'Enter' || k === ' ') pick(e); });
    hits.append(hit);
    if (isFound) marks.push(`<g class="clue-mark" transform="translate(${ax},${ay})" aria-hidden="true"><circle r="9" fill="#221d45" stroke="#ffd23f" stroke-width="2.5"/><path d="M-4 0 l3 3 l5-6" stroke="#ffd23f" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`);
  }
  svg.append(hits);
  if (marks.length) svg.insertAdjacentHTML('beforeend', marks.join(''));
}

function compareMsg(guess, mood, name) {
  const d = Math.abs(guess - mood);
  if (d === 0) return { cls: 'good', msg: `정확해요! ${name}도 같은 마음이었어요.` };
  if (d === 1) return { cls: '', msg: '비슷하게 짐작했어요. 말 속에서 더 정확한 마음을 찾아보세요.' };
  return { cls: 'far', msg: '생각과 꽤 달랐어요. 왜 그렇게 느꼈을지 그림 속 단서를 다시 살펴보세요.' };
}

function notebookHTML(pages, found) {
  const all = pages.flatMap((p) => p.clues.map((c) => ({ ...c, slot: p.slot, no: p.no })));
  const got = all.filter((c) => found[c.id]);
  return `<aside class="notebook card">
    <h3>관찰 노트 <small>${got.length} / ${all.length}</small></h3>
    <div class="meter"><i style="width:${(got.length / all.length) * 100}%"></i></div>
    ${got.length ? `<ul class="clue-list">${got.map((c) => `<li><small>${c.no}장 ${esc(c.slot)}</small><b>${esc(c.label)}</b><br>${esc(c.obs)}</li>`).join('')}</ul>`
      : '<p class="empty">그림 속 물건 위로 마우스를 움직여 보세요(손가락은 눌러 보세요). 단서가 숨은 물건은 빛나요. 찾은 단서가 여기에 모여요. 단서는 나중에 문제를 정의할 때 근거가 돼요.</p>'}
  </aside>`;
}

export function render(root, ctx) {
  const scen = ctx.scen();
  const p = ctx.persona();
  const pages = ctx.pages();
  const ss = ctx.sess();
  const i = Math.min(ss.page, pages.length - 1);
  const pg = pages[i];
  const { svg, anchors } = renderScene(pg, scen, p);
  const guess = ss.guesses[i];
  const revealed = ss.revealed[i];
  const note = lastNote && lastNote.pageNo === pg.no ? pg.clues.find((c) => c.id === lastNote.clueId) : null;
  const foundHere = pg.clues.filter((c) => ss.found[c.id]).length;
  const cmp = revealed && guess != null ? compareMsg(guess, pg.mood, p.title) : null;
  const last = i === pages.length - 1;

  root.innerHTML = `
  <section class="band" style="--acc:${scen.palette.accent}">
    <div class="ctx"><span class="dot"></span><b>${esc(p.title)}</b><span>${p.age}살, ${esc(p.jobName)}, 취미는 ${esc(p.hobbyName)}</span><button class="link" data-go="roulette">다른 사람 만나기</button></div>
    <div class="book-layout">
      <article class="book" id="book" aria-label="${esc(p.title)}의 하루, ${pg.no}장">
        <div class="page left">
          <div class="scene-box" id="scene-box">${svg}</div>
          <div class="note${note ? ' fresh' : ''}" id="note" aria-live="polite">${note ? `<b>${esc(note.label)}</b>${esc(note.obs)}`
            : `<span class="muted">이 장면에 숨은 단서 ${pg.clues.length}개 중 ${foundHere}개를 찾았어요. 그림 속 물건에 마우스를 올려 보세요. 단서가 있는 물건은 빛나요.</span>`}</div>
        </div>
        <div class="page right">
          <div class="page-head">
            <div class="time"><span class="clock">${esc(pg.t)}</span><span class="slot">${pg.no}장 ${esc(pg.slot)}</span></div>
            ${canSpeak() ? `<button class="btn small ghost" id="speak" aria-pressed="${speaking()}">${ICON.speak}<span>읽어 주기</span></button>` : ''}
          </div>
          <h2 class="ptitle">${esc(pg.title)}</h2>
          <p class="ptext">${esc(pg.text)}</p>
          <div class="feel">
            <p class="q">${pg.interview ? '이 말을 하는' : '이 순간'} ${esc(josa(p.title, '은'))} 어떤 기분일까요?</p>
            <div class="faces" role="group" aria-label="기분 고르기">
              ${MOODS.map((m) => `<button class="face" data-v="${m.v}" aria-pressed="${guess === m.v}">${faceSVG(m.v)}<span>${m.label}</span></button>`).join('')}
            </div>
          </div>
          <div class="reveal">${revealed ? `<div class="bubble"><small>${esc(p.title)}의 속마음</small>“${esc(pg.say)}”</div><p class="compare ${cmp?.cls || ''}">${esc(cmp?.msg || '')}</p>`
            : '<p class="muted">기분을 고르면 속마음을 들을 수 있어요.</p>'}</div>
          ${pg.interview && revealed ? askSlot() : ''}
          <div class="pnav">
            <button class="btn ghost" id="prev" ${i === 0 ? 'disabled' : ''}>이전 장</button>
            <div class="dots" aria-hidden="true">${pages.map((_, k) => `<span class="${k === i ? 'on' : ss.revealed[k] ? 'done' : ''}"></span>`).join('')}</div>
            ${last ? `<button class="btn primary" id="finish" ${revealed ? '' : 'disabled'}>감정 곡선 보기</button>`
              : `<button class="btn primary" id="next" ${revealed ? '' : 'disabled'} title="${revealed ? '' : '기분을 골라야 다음 장으로 넘어가요'}">다음 장</button>`}
          </div>
        </div>
      </article>
      ${notebookHTML(pages, ss.found)}
    </div>
  </section>`;

  if (pg.interview && revealed) mountAsk(root, ctx);
  // 단서 찾기
  mountClues($('#scene-box', root), pg, anchors, ss.found, (c) => {
    const isNew = !ss.found[c.id];
    lastNote = { pageNo: pg.no, clueId: c.id };
    if (isNew) { sfx.clue(); announce(`단서를 찾았어요: ${c.label}`); }
    ctx.patchSess({ found: { ...ss.found, [c.id]: true } });
  });
  // 기분 고르기
  root.querySelectorAll('.face').forEach((b) => b.addEventListener('click', () => {
    const v = +(/** @type {HTMLElement} */ (b).dataset.v);
    const guesses = ss.guesses.slice(); guesses[i] = v;
    const rev = ss.revealed.slice(); rev[i] = true;
    sfx.pick();
    ctx.patchSess({ guesses, revealed: rev });
    announce(`속마음: ${pg.say}`);
  }));
  $('#prev', root)?.addEventListener('click', () => turn(root, ctx, i - 1, -1));
  $('#next', root)?.addEventListener('click', () => turn(root, ctx, i + 1, 1));
  $('#finish', root)?.addEventListener('click', () => { stopSpeak(); ctx.go('journey'); });
  $('#speak', root)?.addEventListener('click', (e) => {
    const btn = /** @type {HTMLElement} */ (e.currentTarget);
    if (speaking()) { stopSpeak(); btn.setAttribute('aria-pressed', 'false'); return; }
    const text = `${pg.t}. ${pg.title}. ${pg.text}${revealed ? ` ${p.title}의 속마음. ${pg.say}` : ''}`;
    if (speak(text, () => btn.setAttribute('aria-pressed', 'false'))) btn.setAttribute('aria-pressed', 'true');
  });
}

/** 책장 넘기기(Web Animations API) */
export function turn(root, ctx, to, dir) {
  const pages = ctx.pages();
  if (to < 0 || to >= pages.length) return;
  const ss = ctx.sess();
  if (dir > 0 && !ss.revealed[to - 1]) return;
  stopSpeak();
  lastNote = null;
  const book = $('#book', root);
  sfx.flip();
  if (!book || reducedMotion() || !book.animate) { ctx.patchSess({ page: to }); return; }
  const out = book.animate([
    { transform: 'perspective(1600px) rotateY(0deg)', opacity: 1 },
    { transform: `perspective(1600px) rotateY(${dir > 0 ? -16 : 16}deg) translateX(${dir > 0 ? -2 : 2}%)`, opacity: 0 },
  ], { duration: 170, easing: 'ease-in' });
  out.onfinish = () => {
    ctx.patchSess({ page: to });
    const nb = $('#book', root);
    nb?.animate([
      { transform: `perspective(1600px) rotateY(${dir > 0 ? 16 : -16}deg) translateX(${dir > 0 ? 2 : -2}%)`, opacity: 0 },
      { transform: 'perspective(1600px) rotateY(0deg)', opacity: 1 },
    ], { duration: 220, easing: 'ease-out' });
  };
}
