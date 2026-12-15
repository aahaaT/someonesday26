// @ts-check
/**
 * 낱말 풀이 화면 — 어려운 말에 점선 밑줄을 긋고, 누르면(탭·클릭·Enter) 풀이를 띄운다.
 *  - 한 화면(구역)에서 낱말마다 처음 나온 곳에만 단다(같은 말에 밑줄이 줄줄이 생기지 않게).
 *  - 단추·입력 칸·출처·학생이 쓴 글(.no-gloss) 안에는 달지 않는다.
 *  - 화면이 다시 그려지면 MutationObserver가 새로 들어온 글에만 다시 단다.
 */
import { GLOSSARY } from '../../data/glossary.js';
import { makeGlossary } from '../core/gloss.js';
import { esc, announce, ICON } from './dom.js';
import { canSpeak, speak, stopSpeak } from './sfx.js';

const G = makeGlossary(GLOSSARY);
/** 풀이를 다는 구역: 학습 화면(#app[data-gloss])과 몸으로 느껴 보기 창 */
const ZONE = '#app[data-gloss], .feel-ov .feel-in';
/** 이 안의 글에는 달지 않는다 */
const SKIP = 'button, a, label, input, textarea, select, option, summary, svg, script, style, code, kbd, .src, [contenteditable], [role=button], [role=radio], [role=application], [aria-hidden=true], .gloss, .gloss-pop, .no-gloss';

let pop = /** @type {HTMLElement|null} */ (null);
let openBtn = /** @type {HTMLElement|null} */ (null);
let uid = 0;
let keepUntil = 0; // 풀이 창 안을 누르는 동안에는 포커스가 빠져도 닫지 않는다(Safari는 단추를 눌러도 포커스를 주지 않음)

/** 구역 안의 글에 풀이 단추를 단다(이미 단 낱말은 건너뜀) */
function glossify(zone, node = zone) {
  const done = new Set([...zone.querySelectorAll('.gloss[data-term]')].map((b) => /** @type {HTMLElement} */ (b).dataset.term));
  /** @param {Node} t */
  const ok = (t) => !!t.parentElement && (t.nodeValue || '').trim().length >= 2 && !t.parentElement.closest(SKIP);
  /** @type {Text[]} */
  const texts = [];
  if (node.nodeType === Node.TEXT_NODE) { if (ok(node)) texts.push(/** @type {Text} */ (node)); }
  else {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (ok(t) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    for (let t = walker.nextNode(); t; t = walker.nextNode()) texts.push(/** @type {Text} */ (t));
  }
  for (const t of texts) {
    const found = G.find(t.nodeValue || '').filter((h) => !done.has(h.term));
    if (!found.length) continue;
    // 플렉스·그리드 상자의 글을 쪼개면 조각마다 따로 놓여 줄이 흐트러진다(예: 번호 붙은 제목) → 건너뛴다
    const disp = getComputedStyle(/** @type {Element} */ (t.parentElement)).display;
    if (/flex|grid/.test(disp)) continue;
    const hits = found.filter((h) => !done.has(h.term) && (done.add(h.term), true));
    const frag = document.createDocumentFragment();
    const s = t.nodeValue || '';
    let at = 0;
    for (const h of hits) {
      if (h.index > at) frag.append(s.slice(at, h.index));
      // <button>은 줄바꿈에서 한 덩어리로 다뤄져 '생활용수/로'처럼 조사가 떨어진다 → 글 속 span에 단추 역할을 준다
      const b = document.createElement('span');
      b.setAttribute('role', 'button');
      b.tabIndex = 0;
      b.className = 'gloss';
      b.dataset.term = h.term;
      b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-label', `${h.form}, 낱말 풀이 보기`);
      b.textContent = h.form;
      frag.append(b);
      at = h.index + h.form.length;
    }
    if (at < s.length) frag.append(s.slice(at));
    t.replaceWith(frag);
  }
}

function close(focusBack = false) {
  if (!pop) return;
  pop.remove();
  pop = null;
  stopSpeak();
  if (openBtn) {
    openBtn.setAttribute('aria-expanded', 'false');
    openBtn.removeAttribute('aria-describedby');
    if (focusBack && openBtn.isConnected) openBtn.focus();
  }
  openBtn = null;
}

function place() {
  if (!pop || !openBtn) return;
  if (!openBtn.isConnected) { close(); return; }
  const r = openBtn.getBoundingClientRect();
  const pw = pop.offsetWidth, ph = pop.offsetHeight, m = 10;
  const left = Math.max(m, Math.min(window.innerWidth - pw - m, r.left + r.width / 2 - pw / 2));
  const below = r.bottom + 8;
  const top = below + ph + m > window.innerHeight && r.top - ph - 8 > m ? r.top - ph - 8 : below;
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function open(btn) {
  const e = G.lookup(btn.dataset.term || '');
  if (!e) return;
  close();
  openBtn = btn;
  pop = document.createElement('div');
  pop.className = 'gloss-pop';
  pop.id = `gloss-pop-${++uid}`;
  pop.setAttribute('role', 'note');
  pop.innerHTML = `<b>${esc(e.term)}</b><span>${esc(e.def)}</span>${canSpeak() ? `<button type="button" class="gloss-say">${ICON.speak}<span>읽어 주기</span></button>` : ''}`;
  document.body.append(pop);
  pop.addEventListener('pointerdown', () => { keepUntil = Date.now() + 600; });
  btn.setAttribute('aria-expanded', 'true');
  btn.setAttribute('aria-describedby', pop.id);
  place();
  pop.querySelector('.gloss-say')?.addEventListener('click', () => speak(`${e.term}. ${e.def}`));
  announce(`${e.term}: ${e.def}`);
}

/** 앱을 시작할 때 한 번 부른다 */
export function startGloss() {
  const pending = new Set();
  let raf = 0;
  const flush = () => {
    raf = 0;
    obs.disconnect();
    for (const n of pending) {
      if (!n.isConnected) continue;
      const el = n.nodeType === Node.ELEMENT_NODE ? /** @type {Element} */ (n) : n.parentElement;
      if (!el) continue;
      const zone = el.closest(ZONE);
      if (zone) glossify(zone, n);
      else if (n.nodeType === Node.ELEMENT_NODE) el.querySelectorAll(ZONE).forEach((z) => glossify(z));
    }
    pending.clear();
    if (openBtn && !openBtn.isConnected) close();
    obs.observe(document.body, { childList: true, subtree: true });
  };
  const obs = new MutationObserver((recs) => {
    for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === Node.ELEMENT_NODE || n.nodeType === Node.TEXT_NODE) pending.add(n);
    if (pending.size && !raf) raf = requestAnimationFrame(flush);
  });
  obs.observe(document.body, { childList: true, subtree: true });
  document.querySelectorAll(ZONE).forEach((z) => glossify(z));

  document.addEventListener('click', (ev) => {
    const t = /** @type {HTMLElement} */ (ev.target);
    const b = /** @type {HTMLElement|null} */ (t.closest?.('.gloss'));
    if (b) { ev.preventDefault(); if (b === openBtn) close(); else open(b); return; }
    if (pop && !pop.contains(t)) close();
  });
  // 글 속 단추라 Enter·Space도 직접 받는다
  document.addEventListener('keydown', (ev) => {
    const b = /** @type {HTMLElement} */ (ev.target);
    if (!b.classList?.contains('gloss') || (ev.key !== 'Enter' && ev.key !== ' ')) return;
    ev.preventDefault();
    if (b === openBtn) close(); else open(b);
  });
  // Esc는 풀이만 닫는다(몸으로 느껴 보기 창까지 닫히지 않게 먼저 가로챈다)
  window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && pop) { ev.stopPropagation(); ev.preventDefault(); close(true); } }, true);
  // 키보드로 다른 곳에 가면 닫는다
  document.addEventListener('focusout', () => {
    if (!pop) return;
    setTimeout(() => {
      if (!pop || keepUntil > Date.now()) return;
      const a = document.activeElement;
      if (a === openBtn || (a && pop.contains(a)) || a === document.body) return;
      close();
    }, 0);
  });
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
}
