// @ts-check
/** 4단계: 감정 곡선(고객 여정 지도) — 내 추측 vs 실제 속마음, 가장 힘든 순간 찾기 */
import { analyzeJourney, MOODS } from '../core/story.js';
import { renderScene } from '../render/scene.js';
import { esc, $ } from './dom.js';
import { josa } from '../core/josa.js';

/**
 * 반응형 꺾은선 그래프(ResizeObserver로 실제 픽셀 크기에 다시 그림)
 * @param {HTMLElement} box .fig 요소
 * @param {{labels:string[], sub?:string[], series:Array<{name:string, values:(number|null)[], color:string, dash?:boolean, width?:number}>, mark?:number[]}} cfg
 */
export function lineChart(box, cfg) {
  const svg = /** @type {SVGSVGElement} */ (box.querySelector('svg'));
  const draw = () => {
    const Wd = box.clientWidth, Ht = box.clientHeight;
    if (!Wd || !Ht) return;
    const narrow = Wd < 520;
    const pl = narrow ? 34 : 104, pr = narrow ? 26 : 40, pt = 18, pb = narrow ? 44 : 52;
    const iw = Wd - pl - pr, ih = Ht - pt - pb;
    const n = cfg.labels.length;
    const X = (k) => pl + (n === 1 ? iw / 2 : (k * iw) / (n - 1));
    const Y = (v) => pt + ((2 - v) / 4) * ih;
    const grid = MOODS.map((m) => `<line x1="${pl}" x2="${Wd - pr}" y1="${Y(m.v)}" y2="${Y(m.v)}" stroke="currentColor" stroke-opacity="${m.v === 0 ? .22 : .1}" ${m.v === 0 ? '' : 'stroke-dasharray="3 5"'}/>
      <text x="${pl - 8}" y="${Y(m.v) + 4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".7">${narrow ? (m.v > 0 ? '+' : '') + m.v : m.label}</text>`).join('');
    const xl = cfg.labels.map((l, k) => `<text x="${X(k)}" y="${Ht - pb + 20}" text-anchor="middle" font-size="12.5" fill="currentColor">${esc(l)}</text>${cfg.sub && !narrow ? `<text x="${X(k)}" y="${Ht - pb + 36}" text-anchor="middle" font-size="11.5" fill="currentColor" opacity=".6">${esc(cfg.sub[k])}</text>` : ''}`).join('');
    const marks = (cfg.mark || []).map((k) => `<rect x="${X(k) - 22}" y="${pt}" width="44" height="${ih}" rx="10" fill="#d9475e" opacity=".1"/>`).join('');
    const lines = cfg.series.map((s) => {
      const pts = s.values.map((v, k) => (v == null ? null : [X(k), Y(v)])).filter(Boolean);
      if (!pts.length) return '';
      const d = pts.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 3}" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="7 6"' : ''}/>
        ${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${(s.width || 3) + 2.5}" style="fill:${s.dash ? 'var(--card)' : s.color}" stroke="${s.color}" stroke-width="2.5"/>`).join('')}`;
    }).join('');
    svg.setAttribute('viewBox', `0 0 ${Wd} ${Ht}`);
    svg.innerHTML = `${marks}${grid}${xl}${lines}`;
  };
  const ro = new ResizeObserver(draw);
  ro.observe(box);
  draw();
  return ro;
}

export function render(root, ctx) {
  const scen = ctx.scen();
  const p = ctx.persona();
  const pages = ctx.pages();
  const ss = ctx.sess();
  const r = analyzeJourney(pages, ss.guesses);
  const low = r.lowIdx.map((k) => pages[k]);
  const gapPg = r.gapIdx.map((k) => pages[k]);
  const thumbs = pages.map((pg, k) => ({ pg, k, svg: renderScene(pg, scen, p).svg }));
  const chosen = ss.problem;

  root.innerHTML = `
  <section class="band" style="--acc:${scen.palette.accent}">
    <div class="ctx"><span class="dot"></span><b>${esc(p.title)}의 하루 감정 곡선</b><button class="link" data-go="story">스토리북 다시 보기</button></div>
    <div class="card">
      <h2>하루 동안 마음은 어떻게 움직였을까요?</h2>
      <p class="muted">점선은 내가 짐작한 기분, 실선은 ${esc(p.title)}의 속마음을 듣고 확인한 기분이에요. 붉은 띠는 가장 힘든 순간이에요.</p>
      <div class="legend"><span><i style="border-color:#e08a12;border-top-style:dashed"></i>내 추측</span><span><i style="border-color:var(--ink)"></i>실제 속마음</span></div>
      <div class="fig" id="jfig"><svg role="img" aria-label="시간대별 감정 곡선"></svg></div>
      <div class="findings">
        <div class="finding"><small>가장 힘든 순간</small><b>${low.map((pg) => `${esc(pg.slot)} ${esc(pg.t)}`).join(', ')}</b>${low.map((pg) => esc(pg.title)).join(' / ')}</div>
        <div class="finding"><small>내 추측과 가장 달랐던 장면</small><b>${gapPg.length ? gapPg.map((pg) => `${esc(pg.slot)} (차이 ${r.maxGap})`).join(', ') : '없어요'}</b>${gapPg.length ? '왜 생각과 달랐는지 그 장면의 단서를 다시 보세요.' : '모든 장면을 정확히 짐작했어요.'}</div>
        <div class="finding"><small>정확히 맞힌 장면</small><b>${r.exact} / ${pages.length}</b>하루 평균 기분 ${r.avg > 0 ? '+' : ''}${r.avg.toFixed(1)}</div>
      </div>
      <details><summary class="muted">표로 보기</summary>
        <div class="scroll"><table class="stack"><thead><tr><th>장면</th><th>시각</th><th>내 추측</th><th>실제</th><th>차이</th></tr></thead>
        <tbody>${pages.map((pg, k) => `<tr><td>${pg.no}장 ${esc(pg.slot)}: ${esc(pg.title)}</td><td>${esc(pg.t)}</td><td>${ss.guesses[k] ?? '–'}</td><td>${pg.mood}</td><td>${r.gaps[k] ?? '–'}</td></tr>`).join('')}</tbody></table></div>
      </details>
    </div>

    <h2 style="margin-top:28px">문제를 찾을 장면 하나를 골라요</h2>
    <p class="muted">가장 힘든 순간이 꼭 정답은 아니에요. 단서가 많고, 내가 해결하고 싶은 장면을 고르세요.</p>
    <div class="thumbs">
      ${thumbs.map(({ pg, k, svg }) => `<button class="thumb" data-k="${k}" aria-pressed="${chosen === k}">
        ${r.lowIdx.includes(k) ? '<span class="badge">가장 힘든 순간</span>' : ''}${svg}
        <span><small>${pg.no}장 ${esc(pg.slot)} ${esc(pg.t)}</small>${esc(pg.title)}</span></button>`).join('')}
    </div>
    <div class="row" style="margin-top:18px">
      <button class="btn primary big" id="to-define" ${chosen == null ? 'disabled' : ''}>이 장면에서 문제 찾기</button>
      ${chosen == null ? '<span class="muted">장면을 먼저 골라 주세요.</span>' : `<span class="muted">${pages[chosen].no}장 ${esc(josa(pages[chosen].title, '을'))} 골랐어요.</span>`}
    </div>
  </section>`;

  lineChart($('#jfig', root), {
    labels: pages.map((pg) => pg.slot), sub: pages.map((pg) => pg.t), mark: r.lowIdx,
    series: [
      { name: '내 추측', values: ss.guesses, color: '#e08a12', dash: true, width: 3 },
      { name: '실제', values: r.actual, color: 'currentColor', width: 3.5 },
    ],
  });
  root.querySelectorAll('.thumb').forEach((b) => b.addEventListener('click', () => ctx.patchSess({ problem: +(/** @type {HTMLElement} */ (b).dataset.k) })));
  $('#to-define', root).addEventListener('click', () => ctx.go('define'));
}
