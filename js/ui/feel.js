// @ts-check
/**
 * 몸으로 느끼는 장면 — 문제마다 그 사람이 겪는 제약 하나를 학생이 직접 겪어 본다.
 * 숫자는 시나리오 데이터의 facts(출처 있음)에서만 가져온다. 이야기 속 장면은 '이야기 속 장면'이라고 밝힌다.
 *
 *  UG 빗물      : 7일 달력 스크롤 → 물통이 일주일 전에 바닥 → 100가구 중 72/83가구
 *  MN 스마트팜  : 온도계 스크롤 → 서울 1월(약 -2°C)을 지나 울란바토르 1월(약 -21°C)까지, 옆에 온도별 옷차림 룩북
 *  SW 자원순환  : 하루 생활폐기물 3,052톤 = 305칸(10톤에 한 칸), 땅에 묻은 양·버려진 폐비닐을 직접 칠해 보고 비교
 *  SE 건물에너지: 서울 온실가스 100칸 중 건물이 몇 칸일지 직접 칠해 보고 실제 69칸(68.8%)과 비교
 *  IN 에너지    : 랜턴 불빛(손가락·마우스) 주변만 보이는 문제집과 연습장, 배터리가 닳으면 꺼짐 → 채점과 정답
 *  LS 화덕      : 연기가 차오르는 문제집, 문질러 부채질해야 읽힘
 *  LA 건조      : 2분 동안 해가 나면 내놓고 구름이 끼면 들여놓기(꾹 누르기), 말린 정도 %
 */
import { esc, reducedMotion, announce } from './dom.js';

/** @typedef {{ end:(html:string, result?:any)=>void }} FeelApi */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** 자동 테스트에서만 시간을 빠르게(localStorage 'someones-day:fast'). 화면에 보이는 숫자는 그대로. */
const SPEED = (() => { try { return localStorage.getItem('someones-day:fast') ? 10 : 1; } catch { return 1; } })();

function factLine(scen, id) {
  const f = scen.facts.find((x) => x.id === id);
  if (!f) return '';
  return `<li>${esc(f.text)} <a href="${esc(f.src.url)}" target="_blank" rel="noopener">출처: ${esc(f.src.title)}</a></li>`;
}

/** 스크롤 진행도(0~1): 스크롤 상자 안에서 track 요소를 얼마나 지나갔는가 */
function trackProgress(box, track) {
  const b = box.getBoundingClientRect(), t = track.getBoundingClientRect();
  return clamp((b.top + box.clientHeight * 0.5 - t.top) / Math.max(1, t.height), 0, 1);
}

// ───────────────────────── 우간다: 7일 달력과 물통
const UG_DAYS = [
  '비가 그친 다음 날이에요. 지붕에서 모은 빗물로 통이 가득해요. 마시고, 밥하고, 씻어요.',
  '아이들이 학교 가기 전에 세수하고, 물병을 채워 가요.',
  '빨래를 했어요. 통의 물이 눈에 띄게 줄었어요.',
  '닭도 물을 마셔요. 오늘도 비는 오지 않았어요.',
  '아껴 써도 물이 금방 줄어요. 씻는 건 내일로 미뤘어요.',
  '통 바닥이 보여요. 샘까지 물을 길으러 가야 할지 고민해요.',
  '통이 비었어요. 다시 비가 오기만을 기다려요.',
];

function mountUG(el, scen, api) {
  const houses = Array.from({ length: 100 }, (_, i) => `<i data-i="${i}"></i>`).join('');
  el.innerHTML = `
  <div class="fx-split">
    <div class="fx-sticky">
      <svg class="fx-tank" viewBox="0 0 160 200" role="img" aria-label="물통">
        <defs><clipPath id="ug-clip"><rect x="20" y="20" width="120" height="160" rx="16"/></clipPath></defs>
        <rect x="20" y="20" width="120" height="160" rx="16" fill="none" stroke="currentColor" stroke-width="5"/>
        <rect id="ug-water" x="20" y="20" width="120" height="160" fill="#4a9be0" clip-path="url(#ug-clip)"/>
        <path d="M60 12h40" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>
      </svg>
      <p class="fx-read" id="ug-read" aria-live="polite">1일째</p>
      <p class="fx-cap">그림 속 물통은 이야기 속 한 집이에요.</p>
    </div>
    <div class="fx-track" id="ug-track">
      <p class="fx-lead">천천히 아래로 스크롤하며 하루씩 지나가 보세요. 물통을 잘 보세요.</p>
      ${UG_DAYS.map((t, i) => `<section class="fx-day"><h3>${i + 1}일째</h3><p>${esc(t)}</p></section>`).join('')}
    </div>
  </div>
  <section class="fx-end" id="ug-end">
    <h3>일주일도 못 가는 빗물</h3>
    <p>우간다에서 빗물을 모으는 집 대부분은, 모아 둔 물이 일주일도 가지 않아요. 아래 100채의 집 가운데 물이 일주일을 못 가는 집을 칠해 볼게요.</p>
    <div class="seg" role="group" aria-label="계절 고르기"><button data-ug="72" aria-pressed="true">우기</button><button data-ug="83" aria-pressed="false">건기</button></div>
    <div class="fx-houses" id="ug-houses" aria-live="polite">${houses}</div>
    <p class="fx-big" id="ug-num"></p>
  </section>`;
  const water = /** @type {SVGRectElement} */ (el.querySelector('#ug-water'));
  const read = el.querySelector('#ug-read');
  const track = /** @type {HTMLElement} */ (el.querySelector('#ug-track'));
  const box = /** @type {HTMLElement} */ (el.closest('.feel-body'));
  let ended = false;
  const onScroll = () => {
    const p = trackProgress(box, track);
    const level = clamp(1 - p / 0.86, 0, 1); // 7일째가 오기 전에 바닥
    const h = 160 * level;
    water.setAttribute('y', String(20 + 160 - h));
    water.setAttribute('height', String(h));
    const day = clamp(Math.floor(p * 7) + 1, 1, 7);
    if (read) read.textContent = level <= 0 ? `${day}일째, 물통이 비었어요` : `${day}일째`;
    if (!ended && box.scrollTop + box.clientHeight >= box.scrollHeight - 40) { ended = true; api.end('', { reachedEnd: true }); }
  };
  const paint = (n) => {
    el.querySelectorAll('#ug-houses i').forEach((h, i) => h.classList.toggle('dry', i < n));
    const num = el.querySelector('#ug-num');
    if (num) num.textContent = `100가구 중 ${n}가구(회색)는 모아 둔 빗물이 일주일도 못 가요`;
    el.querySelectorAll('[data-ug]').forEach((b) => b.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (b).dataset.ug === String(n))));
  };
  paint(72);
  el.querySelectorAll('[data-ug]').forEach((b) => b.addEventListener('click', () => paint(+(/** @type {HTMLElement} */ (b).dataset.ug || 72))));
  box.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  return () => box.removeEventListener('scroll', onScroll);
}

// ───────────────────────── 몽골: 온도계 스크롤 + 온도별 옷차림 룩북
const MN = { seoul: -2, ub: -21, px: 130 };
/** 온도별 옷차림(예시) — 내려갈수록 한 겹씩 늘어난다 */
const LOOKS = [
  { t: 0, wear: '코트, 얇은 목도리', o: { coat: 1, scarf: 1 } },
  { t: -5, wear: '패딩, 목도리, 장갑', o: { puffer: 'short', scarf: 1, gloves: 1 } },
  { t: -10, wear: '롱패딩, 털모자, 마스크, 장갑', o: { puffer: 'long', beanie: 1, mask: 1, scarf: 1, gloves: 1 } },
  { t: -15, wear: '두꺼운 롱패딩, 귀마개, 방한화, 내복 두 겹', o: { puffer: 'long', thick: 1, beanie: 1, earmuff: 1, mask: 1, scarf: 1, gloves: 1, boots: 1 } },
  { t: -21, wear: '양털 안감을 댄 겨울 델(몽골 전통 겉옷), 털모자, 펠트를 댄 장화', o: { deel: 1, fur: 1, gloves: 1, boots: 'felt' }, ub: true },
];

/** 룩북 인물 그림(납작한 일러스트) */
function lookSVG(o) {
  const skin = '#f0c8a0', hair = '#2b2340';
  const outer = o.deel ? '#2f5aa8' : o.puffer ? '#2f4f7f' : o.coat ? '#9a6b48' : '#c9d3e6';
  const hem = o.deel ? 206 : o.puffer === 'long' ? 190 : o.coat ? 162 : o.puffer ? 140 : 138;
  const w = o.thick ? 4 : 0;
  const p = [];
  // 다리·신발
  if (!o.deel) p.push(`<rect x="47" y="130" width="11" height="76" rx="4" fill="#38476a"/><rect x="62" y="130" width="11" height="76" rx="4" fill="#38476a"/>`);
  p.push(o.boots
    ? `<rect x="43" y="182" width="16" height="30" rx="5" fill="${o.boots === 'felt' ? '#c9a46a' : '#4a3426'}"/><rect x="61" y="182" width="16" height="30" rx="5" fill="${o.boots === 'felt' ? '#c9a46a' : '#4a3426'}"/>${o.boots === 'felt' ? '<path d="M43 196h16M61 196h16" stroke="#9a3b2e" stroke-width="3"/>' : ''}`
    : `<ellipse cx="52" cy="210" rx="10" ry="5" fill="#2b2340"/><ellipse cx="68" cy="210" rx="10" ry="5" fill="#2b2340"/>`);
  // 팔(소매)과 몸
  p.push(`<rect x="${24 - w}" y="70" width="${14 + w}" height="72" rx="7" fill="${outer}"/><rect x="82" y="70" width="${14 + w}" height="72" rx="7" fill="${outer}"/>`);
  p.push(`<path d="M${36 - w} 66 Q60 58 ${84 + w} 66 L${88 + w} ${hem} L${32 - w} ${hem} Z" fill="${outer}"/>`);
  if (o.puffer) for (let yy = 84; yy < hem - 4; yy += 14) p.push(`<path d="M${34 - w} ${yy} H${86 + w}" stroke="rgba(255,255,255,.28)" stroke-width="2"/>`);
  if (o.coat) p.push('<path d="M60 64 L60 160 M52 66 L60 92 L68 66" stroke="rgba(0,0,0,.25)" stroke-width="2" fill="none"/>');
  if (o.deel) p.push('<path d="M50 64 Q70 74 84 92" stroke="#e2b04a" stroke-width="5" fill="none"/><rect x="32" y="114" width="56" height="9" fill="#e2a43a"/><path d="M32 204 H88" stroke="#e2b04a" stroke-width="5"/>');
  // 손·장갑
  p.push(`<circle cx="${31 - w / 2}" cy="146" r="7" fill="${o.gloves ? '#b23a48' : skin}"/><circle cx="${89 + w / 2}" cy="146" r="7" fill="${o.gloves ? '#b23a48' : skin}"/>`);
  // 목도리
  if (o.scarf) p.push('<rect x="44" y="58" width="32" height="12" rx="5" fill="#d9443a"/><rect x="64" y="66" width="9" height="30" rx="3" fill="#d9443a"/>');
  // 머리
  p.push(`<circle cx="60" cy="40" r="17" fill="${skin}"/><path d="M43 38 Q45 21 60 21 Q75 21 77 38 Q70 29 60 29 Q50 29 43 38Z" fill="${hair}"/>`);
  if (o.beanie) p.push('<path d="M42 36 Q43 16 60 16 Q77 16 78 36 Z" fill="#e0a63a"/><rect x="41" y="32" width="38" height="7" rx="3" fill="#c98c22"/><circle cx="60" cy="13" r="5" fill="#e0a63a"/>');
  if (o.fur) p.push('<path d="M44 30 Q46 10 60 6 Q74 10 76 30 Z" fill="#b8342c"/><circle cx="60" cy="6" r="4" fill="#e2b04a"/><rect x="38" y="28" width="44" height="12" rx="6" fill="#8a6a45"/>');
  if (o.earmuff) p.push('<path d="M44 40 Q60 14 76 40" stroke="#5a4a8a" stroke-width="3" fill="none"/><circle cx="43" cy="42" r="6" fill="#e86a8a"/><circle cx="77" cy="42" r="6" fill="#e86a8a"/>');
  if (o.mask) p.push('<rect x="51" y="43" width="18" height="10" rx="4" fill="#f4f4f8" stroke="#c8c8d6"/>');
  return `<svg viewBox="0 0 120 220" aria-hidden="true">${p.join('')}</svg>`;
}

function mountMN(el, scen, api) {
  const ticks = Array.from({ length: -MN.ub + 1 }, (_, i) => -i)
    .map((t) => `<div class="fx-tick${t % 5 === 0 ? ' major' : ''}" style="top:${-t * MN.px}px"><span>${t % 5 === 0 ? `${t}°C` : ''}</span></div>`).join('');
  const mark = (t, label, cls) => `<div class="fx-mark ${cls}" style="top:${-t * MN.px}px"><b>${esc(label)}</b></div>`;
  const looks = LOOKS.map((l, i) => `<figure class="fx-look${l.ub ? ' ub' : ''}" data-look="${i}" style="top:${-l.t * MN.px}px">${lookSVG(l.o)}<figcaption><b>${l.t}°C${l.ub ? ' · 울란바토르 1월' : ''}</b>${esc(l.wear)}</figcaption></figure>`).join('');
  el.innerHTML = `
  <div class="fx-split mn">
    <div class="fx-sticky">
      <svg class="fx-thermo" viewBox="0 0 80 240" role="img" aria-label="온도계">
        <rect x="30" y="14" width="20" height="180" rx="10" fill="none" stroke="currentColor" stroke-width="4"/>
        <circle cx="40" cy="208" r="20" fill="#d9443a" stroke="currentColor" stroke-width="4"/>
        <rect id="mn-merc" x="35" y="40" width="10" height="168" fill="#d9443a"/>
      </svg>
      <p class="fx-temp" id="mn-temp" aria-live="polite">0°C</p>
      <svg class="fx-leaf" viewBox="0 0 80 60" aria-hidden="true"><path d="M40 56 C10 40 10 10 40 4 C70 10 70 40 40 56Z" fill="#4e9a4a"/><path id="mn-frost" d="M40 56 C10 40 10 10 40 4 C70 10 70 40 40 56Z" fill="#dff3ff" opacity="0"/></svg>
      <p class="fx-cap">잎채소는 얼면 상해요.</p>
      <p class="fx-cap fx-wear" id="mn-wear"></p>
    </div>
    <div>
      <p class="fx-lead">온도계를 따라 아래로 스크롤해 보세요. 1°C 내려갈 때마다 같은 길이를 지나요. 옆의 옷차림도 함께 바뀌어요(옷차림은 예시예요).</p>
      <div class="fx-scale" id="mn-track" style="height:${-MN.ub * MN.px + 40}px">
        ${looks}
        ${ticks}
        ${mark(0, '0°C, 물이 어는 온도', 'zero')}
        ${mark(MN.seoul, '서울 1월 평균 약 -2°C', 'seoul')}
        ${mark(MN.ub, '울란바토르 1월 평균 약 -21°C', 'ub')}
      </div>
    </div>
  </div>
  <section class="fx-end">
    <h3>서울 겨울의 열 배를 더 내려왔어요</h3>
    <p>0°C에서 서울의 1월 평균까지는 금방 내려왔지만, 울란바토르의 1월 평균까지는 그보다 약 10배를 더 스크롤했어요. 사람은 옷을 몇 겹씩 껴입고 전통 겉옷 델까지 꺼내 입지만, 채소는 옷을 입을 수 없어요. 이 추위가 겨울 내내 이어지는 곳에서 채소를 키운다고 생각해 보세요.</p>
  </section>`;
  const box = /** @type {HTMLElement} */ (el.closest('.feel-body'));
  const track = /** @type {HTMLElement} */ (el.querySelector('#mn-track'));
  const merc = el.querySelector('#mn-merc'), temp = el.querySelector('#mn-temp'), frost = el.querySelector('#mn-frost'), wear = el.querySelector('#mn-wear');
  const figs = [...el.querySelectorAll('.fx-look')];
  let ended = false, curLook = -1;
  const onScroll = () => {
    const p = trackProgress(box, track);
    const t = Math.round(MN.ub * p);
    const h = 168 * (1 - p * 0.85);
    merc?.setAttribute('y', String(208 - h));
    merc?.setAttribute('height', String(h));
    if (temp) temp.textContent = `${t}°C`;
    frost?.setAttribute('opacity', String(clamp(-t / 6, 0, 0.9)));
    el.style.setProperty('--cold', String(p));
    // 지금 온도에 맞는 옷차림(그 온도까지 내려온 가장 가까운 룩)
    let li = 0;
    LOOKS.forEach((l, i) => { if (t <= l.t + 2) li = i; });
    if (li !== curLook) {
      curLook = li;
      figs.forEach((f, i) => f.classList.toggle('on', i === li));
      if (wear) wear.textContent = `옷차림: ${LOOKS[li].wear}`;
    }
    if (!ended && p >= 0.99) { ended = true; api.end('', { reachedEnd: true }); }
  };
  box.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  return () => box.removeEventListener('scroll', onScroll);
}

// ───────────────────────── 칸 칠하기(서울 에너지·자원순환이 함께 씀)
/**
 * 색을 고르고 칸 위를 지나가면 칠해지는 격자. 마우스는 지나가기만 해도, 손가락·펜은 끌면 칠해진다.
 * 키보드: 화살표로 칸을 옮기고 Space로 칠한다.
 * 색만으로 구분하지 않게, 색마다 무늬(pat: 'dots' 점, 'lines' 빗금)를 함께 칠하고,
 * 실제 칸은 테두리 모양(점 무늬 → 실선, 빗금 → 점선)으로도 구분한다.
 * @param {HTMLElement} host
 * @param {{ n:number, cols:number, cell?:number, label:string, colors:{k:string, label:string, color:string, pat:string}[], onChange?:(c:Record<string, number>)=>void }} o
 */
function paintGrid(host, o) {
  host.innerHTML = `
  <div class="pg-tools" role="group" aria-label="칠할 색 고르기">
    ${o.colors.map((c, i) => `<button type="button" class="pg-color" data-c="${c.k}" data-p="${c.pat}" aria-pressed="${i === 0}" style="--c:${c.color}"><i aria-hidden="true"></i>${esc(c.label)}<small>(${PAT_NAME[c.pat] || ''})</small> <b data-n="${c.k}">0</b>칸</button>`).join('')}
    <button type="button" class="pg-color erase" data-c="" aria-pressed="false"><i aria-hidden="true"></i>지우개</button>
  </div>
  <div class="pg-grid" style="--cols:${o.cols};--cell:${o.cell || 40}px" tabindex="0" role="application" aria-label="${esc(o.label)}. 화살표로 칸을 옮기고 Space로 칠해요.">${Array.from({ length: o.n }, (_, i) => `<i data-i="${i}"></i>`).join('')}</div>`;
  const grid = /** @type {HTMLElement} */ (host.querySelector('.pg-grid'));
  const cells = /** @type {HTMLElement[]} */ ([...grid.children]);
  const val = new Array(o.n).fill('');
  const colorOf = Object.fromEntries(o.colors.map((c) => [c.k, c.color]));
  const patOf = Object.fromEntries(o.colors.map((c) => [c.k, c.pat]));
  let cur = o.colors[0].k, down = false, locked = false, cursor = -1;
  /** @type {[number, number]|null} */
  let last = null;
  const counts = () => Object.fromEntries(o.colors.map((c) => [c.k, val.filter((v) => v === c.k).length]));
  const refresh = () => {
    const c = counts();
    for (const k of Object.keys(c)) { const b = host.querySelector(`[data-n="${k}"]`); if (b) b.textContent = String(c[k]); }
    o.onChange?.(c);
  };
  const paint = (i) => {
    if (locked || i < 0 || i >= o.n || val[i] === cur) return;
    val[i] = cur;
    if (cur) { cells[i].style.setProperty('--c', colorOf[cur]); cells[i].dataset.p = patOf[cur]; }
    else { cells[i].style.removeProperty('--c'); delete cells[i].dataset.p; }
    cells[i].classList.toggle('on', !!cur);
    refresh();
  };
  const cellAt = (x, y) => {
    const t = /** @type {HTMLElement|null} */ (document.elementFromPoint(x, y));
    return t && t.parentElement === grid ? +(t.dataset.i || -1) : -1;
  };
  // 빠르게 움직여도 칸을 건너뛰지 않게 지난 위치와 이어서 칠한다
  const stroke = (x, y) => {
    if (last) {
      const d = Math.hypot(x - last[0], y - last[1]);
      const step = Math.max(3, cells[0].getBoundingClientRect().width / 2);
      for (let k = step; k < d; k += step) paint(cellAt(last[0] + ((x - last[0]) * k) / d, last[1] + ((y - last[1]) * k) / d));
    }
    paint(cellAt(x, y));
    last = [x, y];
  };
  grid.addEventListener('pointerdown', (e) => { if (locked) return; down = true; last = null; grid.setPointerCapture(e.pointerId); stroke(e.clientX, e.clientY); });
  grid.addEventListener('pointermove', (e) => { if (down || e.pointerType === 'mouse') stroke(e.clientX, e.clientY); });
  const up = () => { down = false; last = null; };
  grid.addEventListener('pointerup', up);
  grid.addEventListener('pointercancel', up);
  grid.addEventListener('pointerleave', () => { if (!down) last = null; });
  const mark = () => cells.forEach((c, i) => c.classList.toggle('cur', i === cursor));
  grid.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -o.cols, ArrowDown: o.cols }[e.key];
    if (d) { e.preventDefault(); cursor = clamp((cursor < 0 ? 0 : cursor) + d, 0, o.n - 1); mark(); return; }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (cursor < 0) cursor = 0; paint(cursor); mark(); }
  });
  grid.addEventListener('focus', () => { if (cursor < 0) cursor = 0; mark(); });
  grid.addEventListener('blur', () => cells.forEach((c) => c.classList.remove('cur')));
  host.querySelectorAll('.pg-color').forEach((b) => b.addEventListener('click', () => {
    cur = /** @type {HTMLElement} */ (b).dataset.c || '';
    host.querySelectorAll('.pg-color').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  return {
    counts,
    /** 다 칠한 뒤: 더 칠하지 못하게 하고, 실제 칸을 테두리로 보여 준다 */
    reveal(ans) {
      locked = true;
      grid.classList.add('locked');
      cells.forEach((c, i) => { c.classList.remove('cur'); const k = ans(i); if (k) { c.classList.add('ans'); c.style.setProperty('--a', colorOf[k]); c.dataset.a = patOf[k]; } });
      // 테두리 모양 범례(색을 구분하기 어려워도 읽히게)
      grid.insertAdjacentHTML('afterend', `<ul class="pg-key" aria-label="실제 칸 표시">${o.colors.map((c) => `<li><i data-a="${c.pat}" style="--a:${c.color}" aria-hidden="true"></i>실제 ${esc(c.label)}: ${c.pat === 'lines' ? '점선' : '실선'} 테두리</li>`).join('')}</ul>`);
    },
  };
}

const PAT_NAME = { dots: '점 무늬', lines: '빗금' };

/** 내 예상과 실제를 나란히 보여 주는 막대(내 예상은 칠한 무늬 그대로, 실제는 테두리 막대) */
function compareBars(rows, n) {
  return `<div class="pg-cmp">${rows.map((r) => `<div class="pg-cmp-row"><b>${esc(r.label)}</b>
    <span class="pg-bar"><i data-p="${r.pat}" style="width:${(r.guess / n) * 100}%;--c:${r.color}"></i></span><span>내 예상 ${r.guess}칸</span>
    <span class="pg-bar real"><i data-a="${r.pat}" style="width:${(r.real / n) * 100}%;--a:${r.color}"></i></span><span>실제 ${r.real}칸</span></div>`).join('')}</div>`;
}
const near = (g, r) => (Math.abs(g - r) <= Math.max(3, r * 0.08) ? '거의 맞혔어요!' : g < r ? `실제는 내 예상보다 ${r - g}칸 더 많아요.` : `실제는 내 예상보다 ${g - r}칸 적어요.`);

// ───────────────────────── 서울 자원순환: 하루 3,052톤을 305칸으로 칠해 보기
const SW = { total: 3052, per: 10, landfill: 850, vinyl: 406, cols: 20 };

function mountSW(el, scen, api) {
  const n = Math.round(SW.total / SW.per);
  const real = { land: Math.round(SW.landfill / SW.per), vinyl: Math.round(SW.vinyl / SW.per) };
  const colors = [{ k: 'land', label: '땅에 묻은 양', color: '#9a6236', pat: 'dots' }, { k: 'vinyl', label: '재활용할 수 있었던 폐비닐', color: '#2f9e6e', pat: 'lines' }];
  el.innerHTML = `
  <p class="fx-lead">서울에서 하루에 나오는 생활폐기물은 약 3,052톤이에요. 칸 하나를 10톤으로 하면 아래 <b>${n}칸</b>이 단 하루치예요. 이 가운데 ① 땅에 묻은 양과 ② 재활용할 수 있었는데 종량제봉투에 섞여 버려진 폐비닐은 각각 몇 칸일까요? 색을 고르고 칸 위를 지나가며 칠해 보세요.</p>
  <p class="muted pg-note">마우스는 칸 위를 지나가기만 해도, 손가락은 끌면 칠해져요. 잘못 칠한 칸은 지우개로 지워요. 색마다 무늬가 달라서 색이 비슷해 보여도 구분돼요. 두 양은 따로 잰 값이에요.</p>
  <div id="sw-pg"></div>
  <div class="row"><button class="btn primary big" id="sw-check" disabled>실제와 비교하기</button><span class="muted" id="sw-msg">한 칸 이상 칠하면 비교할 수 있어요.</span></div>
  <div id="sw-res"></div>`;
  const check = /** @type {HTMLButtonElement} */ (el.querySelector('#sw-check'));
  const pg = paintGrid(/** @type {HTMLElement} */ (el.querySelector('#sw-pg')), { n, cols: SW.cols, cell: 28, label: `하루 생활폐기물 ${n}칸`, colors, onChange: (c) => { check.disabled = c.land + c.vinyl === 0; } });
  check.addEventListener('click', () => {
    const c = pg.counts();
    check.disabled = true;
    pg.reveal((i) => (i < real.land ? 'land' : i < real.land + real.vinyl ? 'vinyl' : ''));
    const res = el.querySelector('#sw-res');
    if (res) res.innerHTML = compareBars(colors.map((x) => ({ ...x, guess: c[x.k], real: real[x.k] })), n);
    announce(`땅에 묻은 양 실제 ${real.land}칸, 폐비닐 실제 ${real.vinyl}칸`);
    api.end(`<p>땅에 묻은 양: 내 예상 <b>${c.land}칸</b>, 실제 <b>${real.land}칸</b>(850톤). ${near(c.land, real.land)}<br>버려진 폐비닐: 내 예상 <b>${c.vinyl}칸</b>, 실제 <b>${real.vinyl}칸</b>(406톤). ${near(c.vinyl, real.vinyl)}</p>
      <p>테두리가 실제 칸이에요(땅에 묻은 양은 실선, 폐비닐은 점선). 2026년부터 수도권에서는 생활폐기물을 그대로 땅에 묻을 수 없어요. 매일 나오던 이 ${real.land}칸은 이제 어디로 가야 할까요?</p>`, { land: c.land, vinyl: c.vinyl, real });
  });
}

// ───────────────────────── 서울 건물·에너지: 온실가스 100칸 칠해 보기
const SE = { n: 100, cols: 10, building: 68.8 };

function mountSE(el, scen, api) {
  const real = Math.round(SE.building);
  const colors = [{ k: 'bld', label: '건물', color: '#e2772c', pat: 'dots' }, { k: 'etc', label: '그 밖(수송 등)', color: '#6f93c9', pat: 'lines' }];
  el.innerHTML = `
  <p class="fx-lead">서울에서 나오는 온실가스 전체를 100칸으로 나눴어요. 이 가운데 <b>건물</b>(집·학교·학원·가게·사무실)에서 나오는 건 몇 칸일까요? 색을 고르고 칸 위를 지나가며 칠해 보세요.</p>
  <p class="muted pg-note">마우스는 칸 위를 지나가기만 해도, 손가락은 끌면 칠해져요. 잘못 칠한 칸은 지우개로 지워요. 색마다 무늬가 달라서 색이 비슷해 보여도 구분돼요.</p>
  <div id="se-pg"></div>
  <div class="row"><button class="btn primary big" id="se-check" disabled>실제와 비교하기</button><span class="muted">건물 색으로 한 칸 이상 칠하면 비교할 수 있어요.</span></div>
  <div id="se-res"></div>`;
  const check = /** @type {HTMLButtonElement} */ (el.querySelector('#se-check'));
  const pg = paintGrid(/** @type {HTMLElement} */ (el.querySelector('#se-pg')), { n: SE.n, cols: SE.cols, label: '서울 온실가스 100칸', colors, onChange: (c) => { check.disabled = c.bld === 0; } });
  check.addEventListener('click', () => {
    const c = pg.counts();
    check.disabled = true;
    pg.reveal((i) => (i < real ? 'bld' : 'etc'));
    const res = el.querySelector('#se-res');
    if (res) res.innerHTML = compareBars([{ ...colors[0], guess: c.bld, real }], SE.n);
    announce(`건물은 실제 ${real}칸이에요.`);
    api.end(`<p>내가 칠한 건물 칸은 <b>${c.bld}칸</b>, 실제로는 <b>${real}칸</b>(68.8%, 그림은 반올림)이에요. ${near(c.bld, real)}</p>
      <p>테두리가 실제 칸이에요(건물은 실선, 그 밖은 점선). 서울 온실가스의 3분의 2가 넘는 양이 집, 학교, 학원, 가게처럼 우리가 매일 머무는 건물에서 나와요.</p>`, { guess: c.bld, real });
  });
}

// ───────────────────────── 인도: 랜턴 불빛으로 문제집 풀기(오른쪽 연습장에 풀이, 끝나면 채점)
/** @type {[string, string[], number][]} */
const IN_QS = [
  ['2x + 6 = 14일 때 x의 값은?', ['3', '4', '5', '10'], 1],
  ['한 변이 5cm인 정사각형의 넓이는?', ['10cm²', '20cm²', '25cm²', '30cm²'], 2],
  ['(-3) × 4의 값은?', ['-12', '-7', '7', '12'], 0],
  ['3² + 4²의 값은?', ['7', '14', '25', '49'], 2],
];
const IN_SECS = 50;

function mountIN(el, scen, api) {
  el.innerHTML = `
  <p class="fx-lead">이야기 속 장면이에요. 마을 9학년 학생이 되어, 태양광 랜턴 하나로 내일 시험 문제집을 풀어 보세요. 손(마우스·손가락)이 있는 곳만 밝아요. 왼쪽에서 답을 고르고, 계산은 <b>오른쪽 연습장</b>에 적어요. 다 풀면 채점해요.</p>
  <div class="fx-battery" aria-label="랜턴 배터리"><i id="in-bat"></i><span id="in-bat-t">배터리 100%</span></div>
  <div class="fx-dark" id="in-stage" tabindex="0" aria-label="어두운 방의 문제집과 연습장(화살표로 불빛을 옮겨요)">
    <div class="fx-sheet in-sheet">
      <div class="in-qs">
        <h3>9학년 수학 문제집, 내일 시험 범위</h3>
        ${IN_QS.map(([q, opts], qi) => `<fieldset data-q="${qi}"><legend>${qi + 1}. ${esc(q)} <span class="in-mark" aria-live="polite"></span></legend>${opts.map((o, oi) => `<label><input type="radio" name="in-q${qi}" value="${oi}"> ${esc(o)}</label>`).join('')}</fieldset>`).join('')}
      </div>
      <div class="in-pad">
        <div class="in-pad-h"><b>연습장</b><button type="button" class="link" id="in-clear">지우기</button></div>
        <canvas id="in-pad" aria-label="연습장: 손가락이나 마우스로 풀이를 적어요"></canvas>
      </div>
    </div>
    <div class="fx-shade full" id="in-shade" aria-hidden="true"></div>
    <div class="fx-off" id="in-off" hidden><p>랜턴이 꺼졌어요.<br>다시 충전하려면 내일 해가 뜰 때까지 기다려야 해요.</p></div>
  </div>
  <div class="row"><button class="btn lantern big" id="in-go">랜턴 켜기</button><button class="btn primary" id="in-grade" disabled>다 풀었어요, 채점하기</button><span class="muted" id="in-msg">랜턴은 낮에 햇빛으로 충전해 두었어요.</span></div>`;
  const stage = /** @type {HTMLElement} */ (el.querySelector('#in-stage'));
  const shade = /** @type {HTMLElement} */ (el.querySelector('#in-shade'));
  const bat = /** @type {HTMLElement} */ (el.querySelector('#in-bat'));
  const batT = el.querySelector('#in-bat-t');
  const msg = el.querySelector('#in-msg');
  const gradeBtn = /** @type {HTMLButtonElement} */ (el.querySelector('#in-grade'));
  const DUR = (IN_SECS * 1000) / SPEED;
  let x = 0.3, y = 0.3, t0 = 0, raf = 0, on = false, done = false, offTimer = 0;
  const batteryNow = () => clamp(1 - (performance.now() - t0) / DUR, 0, 1);
  const setLight = (b) => {
    const r = b <= 0 ? 0 : 50 + 80 * b;
    stage.style.setProperty('--x', `${x * 100}%`);
    stage.style.setProperty('--y', `${y * 100}%`);
    stage.style.setProperty('--r', `${r}px`);
  };

  // 연습장(손글씨)
  const pad = /** @type {HTMLCanvasElement} */ (el.querySelector('#in-pad'));
  const g = /** @type {CanvasRenderingContext2D} */ (pad.getContext('2d'));
  const fit = () => {
    const r = pad.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const keep = pad.width ? g.getImageData(0, 0, pad.width, pad.height) : null;
    pad.width = Math.max(1, Math.round(r.width * dpr)); pad.height = Math.max(1, Math.round(r.height * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 2.4; g.strokeStyle = '#1d2a5c';
    if (keep) g.putImageData(keep, 0, 0);
  };
  requestAnimationFrame(fit);
  let pen = false, strokes = 0;
  const pp = (e) => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  pad.addEventListener('pointerdown', (e) => {
    if (!on || done) return;
    pen = true; strokes++;
    pad.setPointerCapture(e.pointerId);
    const [px, py] = pp(e); g.beginPath(); g.moveTo(px, py); g.lineTo(px + 0.1, py + 0.1); g.stroke();
  });
  pad.addEventListener('pointermove', (e) => { if (!pen) return; const [px, py] = pp(e); g.lineTo(px, py); g.stroke(); });
  const penUp = () => { pen = false; };
  pad.addEventListener('pointerup', penUp);
  pad.addEventListener('pointercancel', penUp);
  el.querySelector('#in-clear')?.addEventListener('click', () => g.clearRect(0, 0, pad.width, pad.height));

  const picked = (qi) => /** @type {HTMLInputElement|null} */ (el.querySelector(`input[name="in-q${qi}"]:checked`));
  const finish = (byBattery) => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    gradeBtn.disabled = true;
    const rows = IN_QS.map(([q, opts, a], qi) => {
      const v = picked(qi);
      const mine = v ? +v.value : -1;
      return { q, mine: mine < 0 ? '안 풂' : opts[mine], right: opts[a], ok: mine === a, done: mine >= 0, qi, a };
    });
    const answered = rows.filter((r) => r.done).length;
    const correct = rows.filter((r) => r.ok).length;
    // 채점: 아침 햇빛 아래에서 맞힌 문제·정답을 보여 준다
    const grade = () => {
      stage.classList.remove('off');
      stage.classList.add('graded');
      el.querySelector('#in-off')?.setAttribute('hidden', '');
      for (const r of rows) {
        const fs = el.querySelector(`fieldset[data-q="${r.qi}"]`);
        fs?.classList.add(r.ok ? 'ok' : 'no');
        const m = fs?.querySelector('.in-mark');
        if (m) m.textContent = r.ok ? '○ 맞았어요' : `✕ 정답: ${r.right}`;
        fs?.querySelectorAll('input').forEach((inp) => { inp.disabled = true; inp.closest('label')?.classList.toggle('right', +inp.value === r.a); });
      }
      if (msg) msg.textContent = byBattery ? '다음 날 아침, 햇빛 아래에서 채점해 봤어요.' : '채점했어요.';
      announce(`${IN_QS.length}문제 중 ${correct}문제를 맞혔어요.`);
      api.end(`<p>${byBattery ? '랜턴이 꺼지기 전까지' : `랜턴 배터리가 ${Math.ceil(batteryNow() * 100)}% 남았을 때 채점했어요.`} ${IN_QS.length}문제 중 <b>${answered}문제</b>를 풀고, <b>${correct}문제</b>를 맞혔어요.</p>
        <ol class="in-res">${rows.map((r) => `<li class="${r.ok ? 'ok' : 'no'}">${esc(r.q)} <span>내 답 ${esc(r.mine)} · 정답 ${esc(r.right)} ${r.ok ? '○' : '✕'}</span></li>`).join('')}</ol>
        <p>연습장에 ${strokes ? `${strokes}번 적으며` : '아무것도 적지 못하고'} 풀었어요. 전기가 없는 마을의 학생에게는 해가 진 뒤의 공부 시간이 랜턴 배터리만큼이에요. 불빛이 손을 따라다니면 문제와 연습장을 한꺼번에 볼 수도 없어요.</p>`, { answered, correct, strokes });
    };
    if (byBattery) {
      el.querySelector('#in-off')?.removeAttribute('hidden');
      stage.classList.add('off');
      announce('랜턴이 꺼졌어요.');
      offTimer = window.setTimeout(grade, 1800 / SPEED);
    } else grade();
  };
  const frame = () => {
    const b = batteryNow();
    bat.style.width = `${b * 100}%`;
    if (batT) batT.textContent = `배터리 ${Math.ceil(b * 100)}%`;
    setLight(b);
    if (b <= 0) return finish(true);
    raf = requestAnimationFrame(frame);
  };
  const move = (cx, cy) => {
    const r = stage.getBoundingClientRect();
    x = clamp((cx - r.left) / r.width, 0, 1);
    y = clamp((cy - r.top) / r.height, 0, 1);
    if (on && !done) setLight(batteryNow());
  };
  stage.addEventListener('pointermove', (e) => move(e.clientX, e.clientY));
  stage.addEventListener('pointerdown', (e) => move(e.clientX, e.clientY));
  stage.addEventListener('focusin', (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (t === stage) return;
    const r = t.getBoundingClientRect();
    move(r.left + r.width / 2, r.top + r.height / 2);
  });
  stage.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[e.key];
    if (!d || /** @type {HTMLElement} */ (e.target).tagName === 'INPUT') return;
    e.preventDefault();
    x = clamp(x + d[0], 0, 1); y = clamp(y + d[1], 0, 1);
    if (on && !done) setLight(batteryNow());
  });
  el.querySelector('#in-go')?.addEventListener('click', (e) => {
    if (on) return;
    on = true;
    /** @type {HTMLButtonElement} */ (e.currentTarget).disabled = true;
    gradeBtn.disabled = false;
    shade.classList.remove('full');
    fit();
    if (msg) msg.textContent = '불빛을 움직여 문제를 읽고, 연습장에 계산하고, 답을 골라 보세요.';
    t0 = performance.now();
    raf = requestAnimationFrame(frame);
    stage.focus();
  });
  gradeBtn.addEventListener('click', () => finish(false));
  return () => { cancelAnimationFrame(raf); clearTimeout(offTimer); };
}

// ───────────────────────── 라오스 화덕: 연기 속 문제집
function mountLS(el, scen, api) {
  el.innerHTML = `
  <p class="fx-lead">이야기 속 장면이에요. 기숙사 부엌 당번인데 내일이 기말고사예요. 화덕에 불을 붙이자 연기가 차올라요. 문질러서(마우스로 끌거나 손가락으로 쓸어서) 부채질해야 글자가 보여요.</p>
  <div class="fx-smoke-wrap" id="ls-wrap">
    <div class="fx-sheet">
      <h3>과학 시험 범위 정리</h3>
      <ol>
        <li>불이 타려면 탈 물질, 산소, 발화점 이상의 온도가 필요하다.</li>
        <li>산소가 부족하면 불완전 연소가 일어나 그을음과 연기가 많이 난다.</li>
        <li>연기 속 작은 입자는 눈과 목, 폐를 아프게 할 수 있다.</li>
        <li>환기가 잘되면 실내 공기 속 연기가 줄어든다.</li>
      </ol>
    </div>
    <canvas id="ls-smoke" aria-hidden="true"></canvas>
  </div>
  <div class="row"><button class="btn ghost" id="ls-fan">부채질하기(키보드)</button><span class="muted" id="ls-t" aria-live="polite">연기가 다시 차올라요. 20초 동안 버텨 보세요.</span></div>`;
  const wrap = /** @type {HTMLElement} */ (el.querySelector('#ls-wrap'));
  const cv = /** @type {HTMLCanvasElement} */ (el.querySelector('#ls-smoke'));
  const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  let fans = 0, timer = 0, tick = 0, left = 20, done = false;
  const size = () => {
    cv.width = wrap.clientWidth; cv.height = wrap.clientHeight;
    g.fillStyle = 'rgba(96,96,104,0.96)'; g.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${140 + (i % 40)},${140 + (i % 40)},${150 + (i % 30)},0.25)`;
      g.beginPath(); g.arc((i * 97) % cv.width, (i * 53) % cv.height, 30 + (i % 5) * 12, 0, Math.PI * 2); g.fill();
    }
  };
  size();
  const erase = (cx, cy, r = 36) => {
    g.save(); g.globalCompositeOperation = 'destination-out';
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    grd.addColorStop(0, 'rgba(0,0,0,0.9)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.restore();
  };
  let down = false, lastX = 0, lastY = 0;
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => { down = true; [lastX, lastY] = pt(e); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointerup', () => { down = false; });
  cv.addEventListener('pointermove', (e) => {
    if (!down && e.pointerType === 'mouse' && e.buttons === 0) { const [x, y] = pt(e); erase(x, y, 22); return; }
    if (!down) return;
    const [x, y] = pt(e);
    const d = Math.hypot(x - lastX, y - lastY);
    for (let k = 0; k <= d; k += 10) erase(lastX + ((x - lastX) * k) / Math.max(d, 1), lastY + ((y - lastY) * k) / Math.max(d, 1));
    fans += d / 400; lastX = x; lastY = y;
  });
  el.querySelector('#ls-fan')?.addEventListener('click', () => {
    const y = Math.random() * cv.height;
    for (let x = 0; x < cv.width; x += 24) erase(x, y, 40);
    fans += 1;
  });
  // 연기는 계속 다시 차오른다
  tick = window.setInterval(() => {
    g.fillStyle = 'rgba(96,96,104,0.07)';
    g.fillRect(0, 0, cv.width, cv.height);
  }, 120 / SPEED);
  timer = window.setInterval(() => {
    left -= 1;
    const t = el.querySelector('#ls-t');
    if (t) t.textContent = left > 0 ? `${left}초 남았어요. 계속 부채질해야 글자가 보여요.` : '당번 끝!';
    if (left <= 0 && !done) {
      done = true;
      clearInterval(timer);
      api.end(`<p>20초 동안 부채질을 <b>${Math.round(fans)}번</b> 했어요. 부엌 당번 학생은 밥을 짓는 내내 이 연기 속에 있어요. 손은 부채질에 쓰고, 눈은 따갑고, 문제집은 잘 보이지 않아요.</p>`, { fans: Math.round(fans) });
    }
  }, 1000 / SPEED);
  return () => { clearInterval(tick); clearInterval(timer); };
}

// ───────────────────────── 라오스 건조: 2분 동안 해와 소나기 사이에서 채반 말리기
// '선생님 몰래 과자 먹기'처럼 꾹 누르고 있으면 채반이 햇볕에 나가고, 손을 떼면 처마 밑으로 들어온다.
// 해가 날 때 내놓고 구름이 끼면(곧 소나기) 들여놓는 완벽한 타이밍이면 100%.
const LA = { secs: 120, first: [4, 6], sun: [3.5, 12], warn: [0.9, 1.5], rain: [2.5, 7], grace: 0.5, wet: 1.5, racks: 6 };

/** 날씨 시간표: 해 → 구름(곧 소나기) → 소나기 → 해 … (판마다 다르다) */
function laSchedule() {
  const r = (a, b) => a + Math.random() * (b - a);
  /** @type {{k:'sun'|'cloud'|'rain', t0:number, t1:number}[]} */
  const seg = [];
  let t = 0, first = true;
  while (t < LA.secs) {
    for (const [k, len] of /** @type {const} */ ([['sun', first ? LA.first : LA.sun], ['cloud', LA.warn], ['rain', LA.rain]])) {
      const d = Math.min(r(len[0], len[1]), LA.secs - t);
      if (d <= 0) break;
      seg.push({ k, t0: t, t1: t + d });
      t += d;
    }
    first = false;
  }
  return seg;
}

function mountLA(el, scen, api) {
  let raf = 0;
  /** @type {(e:KeyboardEvent)=>void} */
  let onKey = () => {};
  const stop = () => { cancelAnimationFrame(raf); document.removeEventListener('keydown', onKey, true); document.removeEventListener('keyup', onKey, true); };
  const draw = () => {
    stop();
    const spots = Array.from({ length: LA.racks }, (_, i) => `<i style="--ox:${6 + (i % 3) * 21}%;--oy:${50 + Math.floor(i / 3) * 22}%;--ix:${74 + (i % 2) * 11}%;--iy:${40 + Math.floor(i / 2) * 17}%"></i>`).join('');
    el.innerHTML = `
    <p class="fx-lead">이야기 속 장면이에요. 우기의 루앙프라방, 마당에 모링가 잎 채반 ${LA.racks}개가 있어요. 해가 났다가도 불현듯 구름이 끼고 소나기가 쏟아져요. <b>꾹 누르고 있으면</b> 채반을 햇볕에 내놓고, <b>손을 떼면</b> 처마 밑으로 들여놓아요. 2분 동안 잎을 얼마나 말릴 수 있을까요?</p>
    <div class="la-hud"><span>남은 시간 <b id="la-time">2:00</b></span><span class="la-meter" aria-hidden="true"><i id="la-bar"></i></span><span>말린 정도 <b id="la-pct">0%</b></span></div>
    <div class="la-game" id="la-yard" data-sky="sun" data-out="0" aria-label="마당: 누르고 있으면 채반을 내놓아요">
      <div class="la-sky" aria-hidden="true"><span class="la-sun"></span><span class="la-cloud"></span></div>
      <div class="la-eave" aria-hidden="true"><b>처마 밑</b></div>
      <div class="la-racks" aria-hidden="true">${spots}</div>
      <div class="fx-rain" aria-hidden="true"></div>
      <p class="la-say" id="la-say" aria-live="assertive">시작하기를 누르면 2분이 흘러요</p>
    </div>
    <div class="row"><button class="btn lantern big la-hold" id="la-hold" aria-pressed="false">시작하기</button><span class="muted" id="la-msg">키보드는 Space를 꾹 누르고 있어요.</span></div>`;
    play();
  };
  function play() {
    const yard = /** @type {HTMLElement} */ (el.querySelector('#la-yard'));
    const hold = /** @type {HTMLButtonElement} */ (el.querySelector('#la-hold'));
    const say = /** @type {HTMLElement} */ (el.querySelector('#la-say'));
    const bar = /** @type {HTMLElement} */ (el.querySelector('#la-bar'));
    const pctEl = el.querySelector('#la-pct'), timeEl = el.querySelector('#la-time'), msg = el.querySelector('#la-msg');
    const seg = laSchedule();
    const suns = seg.filter((s) => s.k === 'sun');
    const best = Math.max(1, suns.reduce((a, s) => a + s.t1 - s.t0, 0) - LA.grace * suns.length);
    let started = false, done = false, out = false, t0 = 0, prev = 0, sky = 'sun';
    let sunOut = 0, rainOut = 0, sunIn = 0, moves = 0;
    const pct = () => clamp((sunOut - LA.wet * rainOut) / best, 0, 1);
    const phaseAt = (g) => (seg.find((s) => g >= s.t0 && g < s.t1) || seg[seg.length - 1]).k;
    const setOut = (v) => {
      if (!started || done || out === v) return;
      out = v; moves++;
      yard.dataset.out = v ? '1' : '0';
      hold.setAttribute('aria-pressed', String(v));
      hold.textContent = v ? '말리는 중… 손을 떼면 들여놓아요' : '꾹 누르면 내놓기';
    };
    const finish = () => {
      done = true;
      stop();
      yard.dataset.out = '0';
      hold.disabled = true;
      const p = Math.round(pct() * 100);
      const verdict = p >= 90 ? '거의 완벽한 타이밍이에요!' : p >= 70 ? '꽤 잘 맞췄어요.' : p >= 40 ? '날씨를 따라가기가 쉽지 않죠?' : '잎이 거의 마르지 않았어요.';
      say.textContent = `끝! 말린 정도 ${p}%`;
      announce(`2분이 끝났어요. 말린 정도 ${p}%`);
      api.end(`<p>2분 동안 잎을 <b>${p}%</b> 말렸어요. ${verdict}</p>
        <ul class="la-stats"><li>해가 났는데 처마 밑에 둔 시간 <b>${Math.round(sunIn)}초</b></li><li>소나기를 맞힌 시간 <b>${rainOut.toFixed(1)}초</b></li><li>채반을 내놓고 들여놓은 횟수 <b>${moves}번</b></li></ul>
        <p>모링가 농부는 우기 내내, 해가 떠 있는 동안 이 일을 되풀이해요. 밭에 일하러 가거나 장에 가거나 학교에 가 있는 동안에는 누가 채반을 옮길까요?</p>
        <div class="row"><button class="btn ghost" id="la-again">다시 해 보기</button></div>`, { pct: p, wet: +rainOut.toFixed(1), moves });
      el.closest('.feel-ov')?.querySelector('#la-again')?.addEventListener('click', () => { el.closest('.feel-ov')?.querySelector('.fx-end-card')?.remove(); draw(); });
    };
    const frame = (now) => {
      const g = ((now - t0) / 1000) * SPEED;
      const dt = Math.max(0, g - prev);
      prev = g;
      const k = phaseAt(g);
      if (k === 'sun') { if (out) sunOut += dt; else sunIn += dt; }
      if (k === 'rain' && out) rainOut += dt;
      if (k !== sky) { sky = k; yard.dataset.sky = k; }
      const wetting = k === 'rain' && out;
      yard.classList.toggle('wetting', wetting);
      say.className = `la-say${wetting ? ' warn' : k === 'sun' && !out ? ' hint' : ''}`;
      say.textContent = wetting ? '잎이 젖어요! 손을 떼요!' : k === 'rain' ? '소나기! 처마 밑이라 괜찮아요' : k === 'cloud' ? '구름이 몰려와요!' : out ? '햇볕에 잘 마르고 있어요' : '해가 났어요! 꾹 눌러 내놓아요';
      const p = pct();
      bar.style.width = `${p * 100}%`;
      if (pctEl) pctEl.textContent = `${Math.round(p * 100)}%`;
      yard.style.setProperty('--dry', p.toFixed(3));
      const left = Math.max(0, LA.secs - g);
      if (timeEl) timeEl.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      if (g >= LA.secs) return finish();
      raf = requestAnimationFrame(frame);
    };
    const begin = () => {
      started = true;
      t0 = performance.now();
      hold.textContent = '꾹 누르면 내놓기';
      if (msg) msg.textContent = '누르고 있는 동안만 채반이 밖에 있어요. 키보드는 Space.';
      raf = requestAnimationFrame(frame);
    };
    // 누르기: 버튼이나 마당 어디든. 처음 한 번은 '시작'.
    const press = (e) => {
      if (done) return;
      if (!started) { begin(); return; }
      if (e?.pointerId != null) /** @type {HTMLElement} */ (e.currentTarget).setPointerCapture(e.pointerId);
      setOut(true);
    };
    const release = () => setOut(false);
    for (const t of [hold, yard]) {
      t.addEventListener('pointerdown', (e) => { e.preventDefault(); press(e); });
      t.addEventListener('pointerup', release);
      t.addEventListener('pointercancel', release);
      t.addEventListener('lostpointercapture', release);
      t.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    hold.addEventListener('click', (e) => { if (e.detail === 0 && !started) begin(); }); // 키보드 Enter로 시작
    onKey = (e) => {
      if (e.key !== ' ' || done) return;
      e.preventDefault();
      if (e.type === 'keydown') { if (!e.repeat) press(null); } else release();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', release, { once: true });
  }
  draw();
  return stop;
}

/** 문제 코드 → 체감 장면 */
export const FEELS = {
  UG: { title: '모아 둔 빗물로 일주일 버티기', intro: '7일 달력을 스크롤해 내려가며, 모아 둔 빗물이 며칠이나 가는지 물통으로 지켜봐요.', facts: ['rain-week'], mount: mountUG, scroll: true },
  MN: { title: '울란바토르의 1월까지 내려가 보기', intro: '온도계를 스크롤로 내려가며 서울의 겨울을 지나 울란바토르의 1월까지 가 봐요. 온도마다 옷차림도 한 겹씩 늘어나요.', facts: ['seoul-jan', 'ub-jan'], mount: mountMN, scroll: true },
  SW: { title: '서울의 하루 쓰레기 칠해 보기', intro: '하루 생활폐기물 3,052톤을 10톤에 한 칸으로 바꿨어요. 땅에 묻은 양과 버려진 폐비닐이 몇 칸일지 직접 칠해 보고 실제와 비교해요.', facts: ['waste-day', 'vinyl', 'landfill-ban'], mount: mountSW, scroll: false },
  SE: { title: '서울 온실가스 100칸 칠해 보기', intro: '서울 온실가스를 100칸으로 나눴어요. 건물에서 나오는 건 몇 칸일지 직접 칠해 보고 실제와 비교해요.', facts: ['building-share'], mount: mountSE, scroll: false },
  IN: { title: '랜턴 하나로 문제집 풀기', intro: '화면이 어두워지고 손이 있는 곳만 랜턴으로 보여요. 왼쪽 문제를 풀고 오른쪽 연습장에 계산한 뒤 채점해요. 랜턴이 꺼지면 글자도 사라져요.', facts: ['diara', 'flood-2024'], mount: mountIN, scroll: false },
  LS: { title: '연기 속에서 문제집 읽기', intro: '부엌에 연기가 차올라 글자가 흐려져요. 문질러 부채질해야 읽을 수 있어요.', facts: ['cooks-2b', 'women-children'], mount: mountLS, scroll: false },
  LA: { title: '해가 나면 내놓고, 구름 끼면 들여놓고', intro: '2분 동안 날씨가 불쑥불쑥 바뀌어요. 꾹 누르고 있으면 채반을 햇볕에 내놓고, 손을 떼면 처마 밑으로 들여놓아요. 타이밍이 완벽하면 잎을 100% 말릴 수 있어요.', facts: ['rainy-season', 'humid'], mount: mountLA, scroll: false },
};

let openOv = null;

/**
 * 체감 장면 열기
 * @param {any} scen
 * @param {(r:{done:boolean, result:any, go:boolean})=>void} onClose
 */
export function openFeel(scen, onClose) {
  const f = FEELS[scen.code];
  if (!f || openOv) return;
  const prev = /** @type {HTMLElement|null} */ (document.activeElement);
  const ov = document.createElement('div');
  ov.className = 'feel-ov';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-labelledby', 'feel-title');
  ov.style.setProperty('--acc', scen.palette.accent);
  ov.innerHTML = `<div class="feel-bar"><h2 id="feel-title" tabindex="-1">${esc(f.title)}</h2><button class="btn small ghost" data-feel-x>닫기</button></div><div class="feel-body"${f.scroll ? ' tabindex="0" aria-label="장면, 화살표 키로 내려가요"' : ''}><div class="feel-in"></div></div>`;
  document.body.append(ov);
  document.body.classList.add('feel-lock');
  openOv = ov;
  const body = /** @type {HTMLElement} */ (ov.querySelector('.feel-in'));
  let result = null, finished = false;
  /** @type {FeelApi} */
  const api = {
    end(html, r) {
      finished = true;
      result = r ?? result;
      ov.querySelector('.fx-end-card')?.remove();
      const card = document.createElement('section');
      card.className = 'fx-end-card card';
      card.innerHTML = `${html}<h4>이 장면의 근거</h4><ul class="facts">${f.facts.map((id) => factLine(scen, id)).join('')}</ul>
        <div class="row"><button class="btn primary big" data-feel-go>다음: 떠오른 아이디어 적기</button><button class="btn ghost" data-feel-x>닫기</button></div>`;
      body.append(card);
      card.querySelectorAll('[data-feel-x]').forEach((b) => b.addEventListener('click', () => close(false)));
      card.querySelector('[data-feel-go]')?.addEventListener('click', () => close(true));
      if (!f.scroll) card.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
    },
  };
  const cleanup = f.mount(body, scen, api);
  const onKey = (e) => { if (e.key === 'Escape') close(false); };
  document.addEventListener('keydown', onKey);
  ov.querySelector('.feel-bar [data-feel-x]')?.addEventListener('click', () => close(false));
  /** @type {HTMLElement} */ (ov.querySelector('#feel-title')).focus();
  function close(go) {
    cleanup?.();
    document.removeEventListener('keydown', onKey);
    ov.remove();
    openOv = null;
    document.body.classList.remove('feel-lock');
    prev?.focus?.();
    onClose({ done: finished, result, go });
  }
}
