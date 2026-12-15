// @ts-check
/**
 * 모둠 분석 — 모둠원의 결과를 모아 공통의 필요를 찾고, 모둠 활동(POV 합의 → 아이디어 재구성 → 선정·구체화)으로 이어 간다
 *  - 모둠원 넣기: 공유 코드 '학번 이름'이나 학번(서버·Claude 공유 저장소), 우리 반에 올라온 보고서 목록에서 고르기, 긴 코드(저장소 없이)
 *  - 필요와 이유에 자주 나온 낱말: 조사·어미를 떼고 낱말 원형으로, '쓴 모둠원 수'로 센다
 *  - 모둠원별 문제 정의: 필요 문장의 핵심 구절을 크게, POV 문장 안에서도 표시
 * S.teamCodes 한 줄 = 모둠원 한 명: 'SD1.…'(긴 코드) | '#예시 문제id' | 그 밖(짧은 코드·학번)
 */
import { decodeShare, encodeShare, povParts } from '../core/define.js';
import { teamWords, needCore } from '../core/words.js';
import { isLongCode, normCode, stampLabel } from '../core/share.js';
import { cleanIdeas, ideaSource, TOOLS, FORCE_TARGET, sampleIdea } from '../core/ideas.js';
import { personaFromCode, generateCast } from '../core/persona.js';
import { composeDay, SLOTS, analyzeJourney } from '../core/story.js';
import { SCENARIOS, getScenario } from '../../data/index.js';
import { backend, find, list as listShares } from '../net/shares.js';
import { esc, $, toast } from './dom.js';
import { lineChart } from './journey.js';
import { teamWorkHTML, mountTeamWork } from './teamwork.js';

const COLORS = ['currentColor', '#d9475e', '#137a76', '#e08a12', '#5b6bd6', '#8a5a3a', '#3d9a4a', '#b04aa0'];
const SAMPLE = '#예시 ';
const MAX_MEMBERS = 8;

/** 이번 화면 방문 동안의 서버 상태 */
const net = { server: false, b: /** @type {any} */ (null), list: /** @type {any[]|null} */ (null), listAt: 0, pending: new Set(), missing: new Set(), fetched: new Set() };

const lines = (text) => String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);

/** 그 문제 이야기 전체(명사 목록을 넓혀 낱말을 더 정확히 뽑는다) */
const corpusMemo = new Map();
function corpusOf(scen) {
  if (!corpusMemo.has(scen.id)) {
    const out = [];
    const walk = (o) => { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
    walk(scen);
    corpusMemo.set(scen.id, out);
  }
  return corpusMemo.get(scen.id);
}

/** 시연용 예시 4명(앱 데이터에서 바로 만들어 낡지 않는다). 개인 단계처럼 아이디어는 1가지씩 */
function sampleShares(scenId) {
  const scen = getScenario(scenId) || SCENARIOS[0];
  const cast = generateCast(scen, 20261215);
  const names = ['예시 학생 A', '예시 학생 B', '예시 학생 C', '예시 학생 D'];
  const tools = ['scamper', 'force', 'scamper', 'force'];
  return [0, 1, 2, 3].map((ci, n) => {
    const p = cast[ci];
    const pages = composeDay(scen, p);
    const r = analyzeJourney(pages, []);
    const job = scen.jobs.find((j) => j.id === p.jobId);
    const k = r.lowIdx[0];
    const guesses = pages.map((pg, i) => Math.max(-2, Math.min(2, pg.mood + ((i + n) % 3 === 0 ? 1 : 0))));
    const wish = sampleIdea(job.interview.wish);
    return { v: 1, s: scen.id, c: p.code, n: names[n], g: guesses, p: k, k: pages[k].clues.map((c) => c.id),
      u: `${p.age}살 ${p.jobName} ${p.name}`, nd: job.interview.need, i: job.interview.why,
      tl: tools[n], id: wish ? [{ t: wish.slice(0, 80), g: tools[n] === 'scamper' ? 'C' : `${FORCE_TARGET[scen.code] || '대상'} + 우산`, c: ['local'] }] : [], f: 6, t: 0 };
  });
}

export { sampleIdea }; // 예전 경로(테스트)와 맞추려고 다시 내보낸다

/**
 * 줄 → 모둠원
 * @returns {{rows:any[], members:any[]}}
 */
function parse(text, cache) {
  const rows = [], members = [];
  const seen = new Set();
  for (const line of lines(text)) {
    if (line.startsWith(SAMPLE)) {
      sampleShares(line.slice(SAMPLE.length).trim()).forEach((o) => { members.push({ line, label: o.n, ok: true, sample: true }); push(o); });
      continue;
    }
    if (isLongCode(line)) {
      const o = decodeShare(line);
      if (o && String(o.n || '').startsWith('예시 학생')) continue; // 예전에 저장된 예시 코드는 버림(앱이 바뀌면 사람과 문장이 어긋남)
      members.push({ line, label: o ? o.n || '이름 없음' : '읽을 수 없는 코드', ok: !!o && push(o), long: true });
      continue;
    }
    const key = normCode(line);
    const hit = cache[key];
    const label = hit ? `${[hit.sid, hit.name].filter(Boolean).join(' ') || hit.code}` : line;
    members.push({ line, label, ok: !!hit && push(hit.share), wait: !hit && net.pending.has(key), miss: !hit && net.missing.has(key), when: hit ? hit.at : 0 });
  }
  return { rows, members };

  function push(o) {
    const scen = o && getScenario(o.s);
    const p = scen && personaFromCode(o.c, getScenario);
    if (!scen || !p) return false;
    const id = `${o.c}|${o.n}`;
    if (seen.has(id)) return true;
    seen.add(id);
    rows.push({ o, scen, p, pages: composeDay(scen, p) });
    return true;
  }
}

/** 모둠원 보고서(공유 내용) 목록 — 갤러리의 '이 기기 모드'도 이것으로 친구 문장을 보여 준다 */
export function memberShares(text, cache = {}) {
  return parse(text, cache).rows.map((r) => r.o);
}

export function render(root, ctx, focus = '') {
  const S = ctx.S();
  const { rows, members } = parse(S.teamCodes, S.teamCache || {});
  const scenSet = [...new Set(rows.map((r) => r.scen.id))];
  root.innerHTML = `
  <section class="band">
    <h1 style="font-size:clamp(28px,4vw,40px)">모둠 분석</h1>
    <p class="lead muted" style="max-width:66ch">모둠원들이 만난 사람은 저마다 달라요. 결과를 모아 감정 곡선과 필요를 겹쳐 보면, 여러 사람에게 공통으로 나타나는 필요가 보여요. 그것이 모둠이 해결할 문제가 됩니다.</p>
    <div class="card">
      <h3 style="margin-top:0">모둠원 결과 모으기</h3>
      <div class="t-add">
        <input type="text" id="t-input" placeholder="공유 코드(학번 이름) 또는 학번 (예: 30215 김하늘, 30215)" aria-label="공유 코드 또는 학번" autocomplete="off">
        <button class="btn primary" id="t-add">넣기</button>
      </div>
      <p class="muted t-help" id="t-help">공유 코드는 모둠원의 '학번 이름'이에요(보고서를 열면 저절로 올라가요). 공유 저장소가 없는 곳에서는 긴 코드(SD1.…)를 붙여 넣으세요.</p>
      <div class="t-members" aria-label="넣은 모둠원">${members.length ? members.map((m, i) => `
        <span class="t-mem ${m.ok ? '' : m.wait ? 'wait' : 'bad'}">${m.sample ? '<small>예시</small>' : ''}${esc(m.label)}${m.wait ? ' <small>찾는 중…</small>' : m.miss ? ' <small>못 찾음</small>' : !m.ok ? ' <small>읽을 수 없음</small>' : ''}
          ${m.sample && members[i - 1]?.line === m.line ? '' : `<button class="link" data-rm="${esc(m.line)}" aria-label="${esc(m.label)} 빼기">빼기</button>`}</span>`).join('') : '<span class="muted">아직 넣은 모둠원이 없어요.</span>'}</div>
      <div class="row" style="margin-top:10px">
        ${ctx.persona() ? '<button class="btn ghost" id="add-mine">내 결과 넣기</button>' : ''}
        <button class="btn ghost" id="sample">예시 데이터로 채우기</button>
        <button class="link" id="clear">모두 빼기</button>
      </div>
      <div id="t-class"></div>
    </div>
    ${rows.length ? results(rows, scenSet) + teamWorkHTML(rows, S) : '<p class="muted" style="margin-top:16px">모둠원을 넣으면 결과가 바로 나와요. 시연할 때는 예시 데이터로 채울 수 있어요. 결과 아래에서 모둠 POV 합의, 아이디어 재구성, 선정·구체화를 이어서 해요.</p>'}
  </section>`;

  const setLines = (ls) => ctx.set({ teamCodes: ls.join('\n') });
  const cur = () => lines(ctx.S().teamCodes);
  const add = (raw) => {
    const text = String(raw || '').trim();
    if (!text) return;
    const longs = text.split(/\s+/).filter(isLongCode);
    const adds = longs.length ? longs : [text];
    const have = cur();
    const fresh = adds.filter((a) => !have.some((h) => normCode(h) === normCode(a)));
    if (!fresh.length) return toast('이미 들어 있어요.');
    if (have.filter((l) => !l.startsWith(SAMPLE)).length + fresh.length > MAX_MEMBERS) return toast(`모둠원은 ${MAX_MEMBERS}명까지 넣을 수 있어요.`);
    if (!longs.length && !net.server) return toast('이 주소에서는 학번으로 찾을 수 없어요. 긴 코드(SD1.…)를 붙여 넣으세요.');
    setLines([...have, ...fresh]); // 예시는 '빼기'로 직접 뺄 때까지 남겨 둔다(내 결과와 견주어 보기)
  };
  const input = /** @type {HTMLInputElement} */ ($('#t-input', root));
  $('#t-add', root).addEventListener('click', () => add(input.value));
  input.addEventListener('keydown', (e) => { if (/** @type {KeyboardEvent} */ (e).key === 'Enter') { e.preventDefault(); add(input.value); } });
  root.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => {
    const line = /** @type {HTMLElement} */ (b).dataset.rm;
    setLines(cur().filter((l) => l !== line));
  }));
  $('#add-mine', root)?.addEventListener('click', () => {
    const p = ctx.persona();
    const rec = ctx.S().shares?.[p.code];
    add(net.server && rec ? `${rec.code} ${p.code}` : encodeShare(ctx.shareObject())); // 내 이 보고서를 정확히
  });
  $('#sample', root).addEventListener('click', () => ctx.set({ teamCodes: SAMPLE + (S.scenId || 'laos-dryer') }));
  $('#clear', root).addEventListener('click', () => ctx.set({ teamCodes: '' }));

  if (rows.length) {
    lineChart($('#tfig', root), {
      labels: SLOTS,
      series: rows.map((r, n) => ({ name: r.p.title, values: r.pages.map((pg) => pg.mood), color: COLORS[n % COLORS.length], width: 2.5 })),
    });
    // 모둠 활동: 화면만 다시 그린다(맨 위로 튀지 않게, 쓰던 칸으로 초점을 돌려준다)
    mountTeamWork(root, ctx, rows, (f = '') => {
      const y = window.scrollY;
      render(root, ctx, f);
      window.scrollTo({ top: y });
    });
    if (focus) /** @type {HTMLElement|null} */ ($(focus, root))?.focus({ preventScroll: true });
  }
  connect(root, ctx);
}

/** 공유 저장소(서버·Claude)가 있으면: '학번 이름' 찾기 + 우리 반 목록 */
function connect(root, ctx) {
  backend(ctx.S().classCode).then(async (b) => {
    net.server = !!b && b.kind !== 'needClass';
    net.b = b;
    if (!root.isConnected) return;
    const help = $('#t-help', root);
    if (b?.kind === 'needClass' && help) help.textContent = '처음 화면에서 수업 코드를 넣으면 공유 코드(학번 이름)나 학번으로 모둠원을 불러올 수 있어요.';
    if (!net.server || !b) return;
    // 아직 못 찾은 코드 찾기(이번 방문에서 한 번씩)
    const S = ctx.S();
    const want = lines(S.teamCodes).filter((l) => !l.startsWith(SAMPLE) && !isLongCode(l)).map(normCode)
      .filter((k) => !net.pending.has(k) && !net.missing.has(k) && !net.fetched.has(k)); // 페이지를 열 때마다 한 번씩 새로(고친 보고서 반영)
    if (want.length) {
      want.forEach((k) => net.pending.add(k));
      const got = await Promise.all(want.map((k) => find(b, k).then((r) => [k, r])));
      const cache = { ...(ctx.S().teamCache || {}) };
      for (const [k, r] of got) {
        net.pending.delete(k);
        net.fetched.add(k);
        if (r.item) cache[k] = r.item; else net.missing.add(k);
      }
      ctx.set({ teamCache: cache });
      return; // 다시 그리면서 목록도 그린다
    }
    // 우리 반에 올라온 보고서(30초마다 새로)
    if (!net.list || Date.now() - net.listAt > 30000) {
      const r = await listShares(b);
      net.list = r.items || [];
      net.listAt = Date.now();
    }
    const box = $('#t-class', root);
    if (!box || !root.isConnected) return;
    const mine = ctx.S().scenId;
    const have = new Set(lines(ctx.S().teamCodes).map(normCode));
    const list = [...net.list].sort((a, b) => Number(b.s === mine) - Number(a.s === mine));
    box.innerHTML = list.length ? `<details class="t-class" ${have.size ? '' : 'open'}><summary>우리 반에 올라온 보고서 ${list.length}개에서 고르기</summary>
      <div class="t-pick">${list.map((it) => {
        const p = personaFromCode(it.pc, getScenario);
        const pick = `${it.code} ${it.pc}`; // 같은 학생의 여러 보고서 중 이것을 정확히
        const on = have.has(normCode(pick));
        return `<button type="button" class="t-pick-btn ${it.s === mine ? '' : 'other'}" data-pick="${esc(pick)}" aria-pressed="${on}"><b>${esc([it.sid, it.name].filter(Boolean).join(' ') || it.code)}</b><small>${p ? esc(p.title) : ''} · ${esc(stampLabel(it.at))}</small></button>`;
      }).join('')}</div><p class="muted" style="font-size:13px;margin:6px 0 0">같은 문제를 고른 친구가 먼저 보여요. 다시 누르면 빠져요.</p></details>` : '';
    box.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const code = /** @type {HTMLElement} */ (b).dataset.pick || '';
      const ls = lines(ctx.S().teamCodes).filter((l) => !l.startsWith(SAMPLE));
      const i = ls.findIndex((l) => normCode(l) === normCode(code));
      if (i >= 0) ls.splice(i, 1);
      else if (ls.length >= MAX_MEMBERS) { toast(`모둠원은 ${MAX_MEMBERS}명까지 넣을 수 있어요.`); return; } else ls.push(code);
      ctx.set({ teamCodes: ls.join('\n') });
    }));
  });
}

function results(rows, scenSet) {
  const slotCount = SLOTS.map((s, k) => ({ label: s, n: rows.filter((r) => r.o.p === k).length }));
  const scen = rows[0].scen;
  const words = teamWords(rows.map((r) => [r.o.nd || '', r.o.i || '']), { corpus: corpusOf(scen), top: 14 });
  const maxS = Math.max(1, ...slotCount.map((s) => s.n));
  const nSample = rows.filter((r) => String(r.o.n).startsWith('예시')).length;
  const isSample = nSample === rows.length ? 'all' : nSample ? 'some' : '';
  const colorOf = (n) => (COLORS[n % COLORS.length] === 'currentColor' ? 'var(--ink)' : COLORS[n % COLORS.length]);
  return `
  ${isSample === 'all' ? '<p class="muted" style="margin-top:14px">지금 보이는 결과는 시연용 예시 데이터예요.</p>' : isSample ? '<p class="muted" style="margin-top:14px">시연용 예시 4명이 함께 들어 있어요. 모둠 활동 때는 예시를 빼고 모둠원 결과만 넣으세요.</p>' : ''}
  ${scenSet.length > 1 ? '<p class="compare far">서로 다른 공학적 문제의 결과가 섞여 있어요. 같은 문제끼리 비교하면 더 정확해요.</p>' : ''}
  <div class="card" style="margin-top:16px">
    <h3>모둠원별 문제 정의</h3>
    <p class="muted" style="margin-top:0">노란 표시는 필요에서 가장 중요한 부분이에요. 모둠원들의 핵심 필요를 나란히 비교해 보세요.</p>
    <div class="tm-cards">${rows.map((r, n) => memberCard(r, colorOf(n))).join('')}</div>
  </div>
  <div class="team-grid" style="margin-top:18px">
    <div class="card">
      <h3>필요와 이유에 자주 나온 낱말</h3>
      ${words.length ? `<div class="words">${words.map((w) => `<span class="${w.members >= 2 ? 'common' : ''}" style="font-size:${15 + Math.min(w.members, 4) * 3}px" title="${w.members}명이 ${w.count}번 썼어요">${esc(w.w)} <small>${w.members}명</small></span>`).join('')}</div>
        <p class="muted" style="font-size:13.5px;margin:10px 0 0">숫자는 그 낱말을 쓴 모둠원 수예요. 두 명 이상이 쓴 낱말은 진하게 보여요.</p>` : '<p class="empty">아직 필요와 이유를 쓴 모둠원이 없어요.</p>'}
    </div>
    <div class="card">
      <h3>문제 장면이 나온 시간대</h3>
      <div class="bars">${slotCount.map((s) => `<div class="bar"><span>${s.label}</span><span class="track"><i style="width:${(s.n / maxS) * 100}%"></i></span><b>${s.n}</b></div>`).join('')}</div>
    </div>
  </div>
  <div class="card" style="margin-top:18px">
    <h3>모둠이 만난 사람들의 하루 감정</h3>
    <div class="legend">${rows.map((r, n) => `<span><i style="border-color:${colorOf(n)}"></i>${esc(r.p.title)}</span>`).join('')}</div>
    <div class="fig" id="tfig" style="min-height:260px"><svg role="img" aria-label="모둠원이 만난 사람들의 감정 곡선"></svg></div>
  </div>
  `;
}

/** 모둠원 카드: 핵심 필요를 크게, POV 안에서도 표시 */
function memberCard(r, color) {
  const { o, p, pages } = r;
  const pg = o.p != null ? pages[o.p] : null;
  const parts = povParts({ user: o.u || '', need: o.nd || '', insight: o.i || '' });
  const { pre, core } = needCore(o.nd || '');
  const ideas = cleanIdeas(o.id);
  const pov = parts ? `${esc(parts.subj)} ${parts.need ? `${pre ? `${esc(pre)} ` : ''}<mark>${esc(core)}</mark>${esc(parts.needJosa)}` : '______이'} 필요하다. 왜냐하면 ${esc(parts.why)}` : '';
  return `<article class="tm-card" style="--c:${color}">
    <header><span class="tm-dot" aria-hidden="true"></span><b>${esc(o.n || '이름 없음')}</b><span class="muted">${esc(p.title)}, ${esc(p.jobName)}</span></header>
    ${pg ? `<p class="tm-scene">${pg.no}장 ${esc(pg.slot)} · ${esc(pg.title)}</p>` : ''}
    ${core ? `<p class="tm-core"><mark>${esc(core)}</mark></p>` : '<p class="tm-core empty">필요를 아직 쓰지 않았어요.</p>'}
    ${pov ? `<p class="tm-pov">${pov}</p>` : ''}
    ${ideas.length ? `<div class="tm-ideas"><small>${esc(TOOLS[o.tl]?.name || '아이디어')}</small><ul>${ideas.map((x) => `<li>${esc(x.t)}${x.g ? ` <small>${esc(ideaSource(x.g))}</small>` : ''}</li>`).join('')}</ul></div>` : ''}
  </article>`;
}
