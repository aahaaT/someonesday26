// @ts-check
/** 7단계: 문제 정의 갤러리 — 반 친구들의 핵심 문제 정의 문장을 읽고 이모티콘으로 공감하고, '좋은 점 / 바라는 점 / 만약에…' 틀로 짧은 피드백을 남긴다 */
import { SCENARIOS, getScenario } from '../../data/index.js';
import { lintDefine, povSentence } from '../core/define.js';
import { memberShares } from './team.js';
import { personaFromCode } from '../core/persona.js';
import { REACTIONS, FEEDBACK, LIMITS, entryFromSession, entryProblems, buildCards, viewCards, upsertEntry, removeEntry, toggleReaction, setFeedback, feedbackProblem, cleanGalleryDoc, docFromShare } from '../core/gallery.js';
import * as store from './galleryStore.js';
import { normClass } from '../net/api.js';
import { $, esc, toast, circled, announce } from './dom.js';
import { DEMO } from '../core/mode.js';
import { galleryThumb, ensureThumb, setSketchGallery, loadSketch } from './sketch.js';
import { demoDoodle } from './demo.js';

const ui = {
  scen: 'all', room: 'all', sort: 'new', editing: /** @type {string|null} */ (null), armed: '', busy: false,
  fbOpen: /** @type {Set<string>} */ (new Set()), // 피드백을 펼친 카드
  fbDraft: /** @type {Record<string, Record<string, string>>} */ ({}), // 쓰다 만 피드백(10초마다 다시 그려도 남게)
  fbEdit: /** @type {Set<string>} */ (new Set()), // 이미 남긴 내 피드백을 고치는 중인 카드
  listPending: false, // 피드백을 쓰는 동안 미뤄 둔 다시 그리기
};
const view = { root: /** @type {HTMLElement|null} */ (null), ctx: /** @type {any} */ (null) };

store.onChange(() => {
  if (!view.root?.isConnected || view.ctx?.S().view !== 'gallery') return;
  paintStatus();
  paintList();
  const mine = $('#g-mine', view.root);
  if (mine && !mine.contains(document.activeElement) && !ui.editing) paintMine();
});

const scenOf = (code) => SCENARIOS.find((s) => s.code === code);

/** 이 기기 모드: 모둠 분석에 넣은 모둠원(긴 코드·예시·불러온 짧은 코드)의 문장도 함께 보여 준다 */
function guestDocs(S) {
  const out = [];
  for (const o of memberShares(S.teamCodes, S.teamCache || {})) {
    if (S.sessions[o.c]) continue; // 내 탐험(내 결과 넣기)은 내 문장으로 보인다
    const scen = getScenario(o.s);
    const p = scen && personaFromCode(o.c, getScenario);
    const doc = docFromShare(o, scen, p);
    if (!doc) continue;
    // 체험판: 예시 모둠원 몇 명은 아이디어 스케치도 붙어 있게
    const sk = DEMO && /^#예시/.test(S.teamCodes || '') && scen.code === 'LA' ? demoDoodle(out.length) : null; // 예시 그림은 ① 라오스 것
    if (sk) for (const e of Object.values(doc.entries)) Object.assign(e, sk);
    out.push({ id: `team${out.length + 1}`, data: doc });
  }
  return out;
}

/** 지금 보고 있는 내 탐험(보고서)에서 올릴 수 있는 문장 */
function candidate(ctx) {
  const p = ctx.persona();
  if (!p) return null;
  const ss = ctx.S().sessions[ctx.S().cur];
  if (!ss) return null;
  const e = entryFromSession(getScenario(p.scenId), p, ss.define, Date.now(), galleryThumb(p.code));
  return entryProblems(e).length ? null : e;
}

/** 갤러리 저장소 연결을 기다린다(최대 12초) */
function ready() {
  if (store.state().mode !== 'connecting') return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(() => { off(); res(null); }, 12000);
    const off = store.onChange(() => { if (store.state().mode !== 'connecting') { clearTimeout(t); off(); res(null); } });
  });
}

/**
 * 보고서를 만들면(보고서 화면을 처음 열면) 문제 정의 문장을 갤러리에 저절로 올린다.
 * 이름은 비워 '익명'으로 보인다(전에 직접 정한 갤러리 이름이 있으면 그 이름). 인물마다 한 번만 올리고,
 * 학생이 갤러리에서 내린 문장은 다시 올리지 않는다.
 * @returns {Promise<null|{status:string, mode?:string, anon?:boolean, nick?:string, pov?:string, scen?:string, sk?:boolean, message?:string}>}
 */
export async function autoPost(ctx) {
  const S = ctx.S(), p = ctx.persona();
  if (!p) return null;
  await ensureThumb(p.code); // 아이디어 스케치가 있으면 작은 그림을 함께
  const cand = candidate(ctx);
  if (!cand) return { status: 'incomplete' };
  if ((S.autoPosted || {})[p.code]) return { status: 'before' };
  store.start(S.classCode);
  await ready();
  if (!store.canWrite()) return { status: 'nowrite' };
  const doc = cleanGalleryDoc(store.myDoc());
  const mark = () => ctx.set({ autoPosted: { ...(ctx.S().autoPosted || {}), [p.code]: Date.now() } }, { render: false });
  const cur = doc.entries[cand.scen];
  if (cur && cur.pc === cand.pc && cur.pov === cand.pov && (cur.sk || '') === (cand.sk || '')) { mark(); return { status: 'same' }; }
  const err = await store.saveMine(upsertEntry(doc, cand, { nick: doc.nick, room: doc.room || S.room || '' }));
  if (err) return { status: 'error', message: err };
  mark();
  return { status: 'posted', mode: store.state().mode, anon: !doc.nick, nick: doc.nick, pov: cand.pov, scen: cand.scen, sk: !!cand.sk };
}

/** 보고서에서 '수정하기': 갤러리를 내 문장 고치기 화면으로 연다 */
export function editMine(ctx, scen) {
  ui.editing = scen;
  ui.armed = '';
  ctx.go('gallery');
  requestAnimationFrame(() => /** @type {HTMLElement|null} */ (document.getElementById('ge-u'))?.focus());
}

export function render(root, ctx) {
  view.root = root;
  view.ctx = ctx;
  store.start(ctx.S().classCode);
  const pNow = ctx.persona();
  if (pNow && loadSketch(pNow.code) && !galleryThumb(pNow.code) && loadSketch(pNow.code)?.gal !== false) ensureThumb(pNow.code).then((t) => { if (t && view.root === root) paintMine(); });
  root.innerHTML = `
  <section class="band gallery" id="gallery">
    <div class="g-head">
      <h1>우리 반 문제 정의 갤러리</h1>
      <p class="lead muted">친구들이 찾은 핵심 문제 정의 문장을 읽어 보세요. 보고서를 만들면 내 문장도 익명으로 올라와요. 마음이 움직인 문장에는 이모티콘을 달고, '좋은 점 / 바라는 점 / 만약에…' 틀로 짧은 피드백을 남겨 주세요. 다른 사람의 문장은 읽기만 할 수 있고, 내 문장은 받은 피드백을 보며 언제든 고치거나 내릴 수 있어요.</p>
      <p class="g-status" id="g-status" role="status"></p>
      <form class="g-class row" id="g-class" hidden><label class="field inline"><span>수업 코드</span><input type="text" id="g-class-in" maxlength="24" spellcheck="false" value="${esc(ctx.S().classCode)}"></label><button class="btn small primary">우리 반 갤러리 열기</button></form>
    </div>
    <div id="g-mine"></div>
    <div class="g-tools" id="g-tools"></div>
    <ul class="g-legend" aria-label="이모티콘의 뜻">${REACTIONS.map((r) => `<li><span aria-hidden="true">${r.emoji}</span>${esc(r.label)}</li>`).join('')}</ul>
    <div class="g-wall" id="g-list" aria-live="off"></div>
  </section>`;
  const sec = $('#gallery', root);
  sec.addEventListener('click', onClick);
  sec.addEventListener('input', onInput);
  sec.addEventListener('change', onChangeEv);
  sec.addEventListener('submit', onSubmit);
  // 피드백을 쓰는 동안 미뤄 둔 목록 갱신은 칸을 벗어날 때 한다
  sec.addEventListener('focusout', (e) => {
    const to = /** @type {Element|null} */ (/** @type {FocusEvent} */ (e).relatedTarget);
    if (ui.listPending && !to?.closest?.('.g-fb-form')) setTimeout(() => { if (!document.activeElement?.closest?.('.g-fb-form')) paintList(); }, 0);
  });
  $('#g-class', root)?.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = normClass(/** @type {HTMLInputElement} */ ($('#g-class-in', root)).value);
    if (!v) { toast('수업 코드는 영문·숫자·-로 2~24자예요.'); return; }
    ctx.set({ classCode: v }, { render: false });
    store.start(v);
  });
  paintStatus();
  paintMine();
  paintList();
}

// ── 상태 줄
function paintStatus() {
  const el = view.root && $('#g-status', view.root);
  if (!el) return;
  const st = store.state();
  const cards = currentCards();
  const people = new Set(cards.map((c) => c.uid)).size;
  let msg;
  if (st.mode === 'connecting') msg = '갤러리에 연결하는 중이에요…';
  else if (st.slow) msg = '갤러리를 불러오는 데 시간이 걸리고 있어요. 인터넷 연결을 확인해 주세요.';
  else if (st.mode === 'shared') msg = `${people}명이 문장 ${cards.length}개를 올렸어요.${st.owner ? ' 선생님(앱 소유자)으로 보고 있어서, 알맞지 않은 문장은 내릴 수 있어요.' : ''}`;
  else if (st.mode === 'server') msg = `수업 코드 ${st.cls}: ${people}명이 문장 ${cards.length}개를 올렸어요. 10초마다 새 문장을 불러와요.${st.owner ? ' 교사 비밀번호로 들어와 있어서, 알맞지 않은 문장은 내릴 수 있어요.' : ''}`;
  else msg = st.note;
  if (st.note && (st.mode === 'shared' || st.mode === 'server')) msg += ` ${st.note}`;
  el.textContent = msg;
  el.dataset.mode = st.mode;
  // 서버는 있는데 수업 코드가 없으면 그 자리에서 넣을 수 있게
  const box = view.root && $('#g-class', view.root);
  if (box) box.hidden = !st.needClass;
}

function currentCards() {
  const st = store.state();
  if (st.mode === 'local' && view.ctx) store.setGuests(guestDocs(view.ctx.S()));
  return buildCards(st.gdocs, st.rdocs, st.uid, st.myReact, st.myFb);
}

// ── 내 문장(올리기·고치기)
function paintMine() {
  const el = view.root && $('#g-mine', view.root);
  if (!el) return;
  const ctx = view.ctx, S = ctx.S(), st = store.state();
  const doc = cleanGalleryDoc(store.myDoc());
  const mineList = Object.values(doc.entries).sort((a, b) => b.up - a.up);
  const cand = candidate(ctx);
  const myCards = new Map(currentCards().filter((c) => c.mine).map((c) => [c.scen, c]));
  const nick = doc.nick; // 갤러리는 익명이 기본(이름은 학생이 직접 적을 때만)
  const room = doc.room || S.room || '';

  if (st.mode === 'connecting') { el.innerHTML = '<div class="card g-mine"><p class="muted" style="margin:0">연결되면 내 문장을 올릴 수 있어요.</p></div>'; return; }
  if (st.mode === 'readonly') { el.innerHTML = ''; return; }

  if (ui.editing) {
    const e = doc.entries[ui.editing];
    if (!e) { ui.editing = null; return paintMine(); }
    el.innerHTML = `<div class="card g-mine g-edit"><h2>내 문장 고치기</h2>
      <p class="muted">${esc(scenLabel(e.scen))}, 만난 사람: ${esc(e.who)}</p>
      ${myCards.get(e.scen)?.fb.length ? `<div class="g-fb-ref"><p><b>친구들이 남긴 피드백</b> 읽어 보고 고칠 점이 있는지 살펴보세요.</p>${fbList(/** @type {any} */ (myCards.get(e.scen)), false)}</div>` : ''}
      <div class="g-fields">
        <label class="field"><span>누구의 문제인가요? (사용자)</span><input type="text" id="ge-u" maxlength="${LIMITS.field}" value="${esc(e.u)}"></label>
        <label class="field"><span>무엇이 필요한가요? (필요)</span><input type="text" id="ge-nd" maxlength="${LIMITS.field}" value="${esc(e.nd)}"></label>
        <label class="field"><span>왜냐하면… (관찰에서 찾은 이유)</span><input type="text" id="ge-i" maxlength="${LIMITS.field}" value="${esc(e.i)}"></label>
      </div>
      <div class="preview" id="ge-prev">${esc(e.pov)}</div>
      <ul class="lint" id="ge-lint" style="margin-top:10px"></ul>
      ${skToggle(e)}
      ${whoFields(nick, room, 'ge')}
      <div class="row" style="margin-top:12px"><button class="btn primary" data-act="save-edit">고친 문장 저장</button><button class="btn ghost" data-act="cancel-edit">그만두기</button></div>
      <p class="muted g-small">고친 문장은 바로 갤러리에 보이고, 이 기기에 있는 내 보고서에도 함께 반영돼요. 친구들이 단 이모티콘은 그대로 남아요.</p>
    </div>`;
    paintEditLint();
    return;
  }

  const posted = cand ? doc.entries[cand.scen] : null;
  const postBox = cand && !posted ? `<div class="card g-mine g-post">
      <h2>내 문장 올리기</h2>
      <p class="muted">${esc(scenLabel(cand.scen))}, 만난 사람: ${esc(cand.who)}</p>
      <div class="preview">${skImg(cand)}${esc(cand.pov)}</div>
      ${cand.sk ? '<p class="muted g-small">아이디어 스케치도 문장 옆에 작게 함께 올라가요. 올린 뒤 고치기에서 뺄 수 있어요.</p>' : ''}
      ${whoFields(nick, room, 'gp')}
      <div class="row" style="margin-top:12px"><button class="btn lantern big" data-act="post">갤러리에 올리기</button></div>
    </div>` : '';
  const cards = mineList.map((e) => {
    const newPov = cand && cand.scen === e.scen && cand.pov !== e.pov;
    const newSk = cand && cand.scen === e.scen && cand.pc === e.pc && !!cand.sk && cand.sk !== e.sk;
    const newer = newPov || newSk;
    return `<article class="card g-mine g-own" style="--acc:${scenOf(e.scen)?.palette.accent || 'var(--acc)'}">
      <div class="g-own-head"><span class="g-badge">내 문장</span><small class="muted">${esc(scenLabel(e.scen))}</small></div>
      <p class="g-pov">${skImg(e)}${esc(e.pov)}</p>
      <p class="g-who">${esc(doc.nick || '익명')}${doc.room ? `, ${esc(doc.room)}반` : ''}<br>만난 사람: ${esc(e.who)}</p>
      ${fbMine(myCards.get(e.scen))}
      <div class="row"><button class="btn small primary" data-act="edit" data-scen="${esc(e.scen)}">고치기</button>${newer ? `<button class="btn small ghost" data-act="replace" data-scen="${esc(e.scen)}">${newPov ? '보고서의 새 문장으로 바꾸기' : '새 스케치로 바꾸기'}</button>` : ''}<button class="btn small ghost" data-act="withdraw" data-scen="${esc(e.scen)}">${ui.armed === `w:${e.scen}` ? '정말 내릴까요?' : '갤러리에서 내리기'}</button></div>
    </article>`;
  }).join('');
  const hint = !postBox && !cards ? `<div class="card g-mine"><h2>내 문장 올리기</h2><p class="muted" style="margin:0 0 12px">문제 찾기 단계에서 문제 정의 문장(누가, 무엇이 필요, 왜)을 다 쓰면 여기에 올릴 수 있어요.</p>${ctx.persona() ? '<button class="btn primary" data-go-g="define">문제 찾기로 가기</button>' : '<button class="btn primary" data-go-g="start">탐험 시작하기</button>'}</div>` : '';
  el.innerHTML = `<div class="g-mine-wrap">${postBox}${cards}${hint}</div>`;
}

/** 문장 옆 작은 아이디어 스케치(그림 설명이 있으면 대체 글로) */
function skImg(e) {
  if (!e.sk) return '';
  const alt = e.skn ? `아이디어 스케치: ${e.skn}` : '아이디어 스케치';
  return `<img class="g-sk" src="${esc(e.sk)}" alt="${esc(alt)}" title="${esc(alt)}" loading="lazy" decoding="async">`;
}

/** 고치기 화면: 스케치를 갤러리에 보일지 */
function skToggle(e) {
  const here = galleryThumb(e.pc) || (loadSketch(e.pc)?.thumb ? { sk: loadSketch(e.pc)?.thumb } : null);
  const img = e.sk || here?.sk;
  if (!img) return '';
  return `<label class="g-sk-toggle"><input type="checkbox" id="ge-sk" ${e.sk ? 'checked' : ''}><img class="g-sk" src="${esc(img)}" alt=""><span>아이디어 스케치도 문장 옆에 작게 보여 주기${here ? '' : '<br><small class="muted">다른 기기에서 올린 그림이라 빼기만 할 수 있어요.</small>'}</span></label>`;
}

function whoFields(nick, room, pre) {
  // 서버 모드는 수업 코드가 곧 반이라 '반' 칸을 따로 받지 않는다
  const roomField = store.state().mode === 'server' ? '' : `<label class="field"><span>반 (선택)</span><input type="text" id="${pre}-room" maxlength="${LIMITS.room}" value="${esc(room)}" placeholder="예: 3-2"></label>`;
  return `<div class="g-who-fields">
    <label class="field"><span>갤러리에 보일 이름 (비우면 익명)</span><input type="text" id="${pre}-nick" maxlength="${LIMITS.nick}" value="${esc(nick)}" placeholder="익명" autocomplete="nickname"></label>
    ${roomField}
  </div>`;
}

const scenLabel = (code) => { const s = scenOf(code); return s ? `예제 ${circled(s.no)} ${s.short}` : code; };

function editValues() {
  const r = /** @type {HTMLElement} */ (view.root);
  const v = (id) => /** @type {HTMLInputElement} */ ($(id, r))?.value.trim() || '';
  return { u: v('#ge-u'), nd: v('#ge-nd'), i: v('#ge-i'), nick: v('#ge-nick'), room: v('#ge-room') };
}

function paintEditLint() {
  const r = view.root;
  if (!r || !$('#ge-prev', r)) return;
  const { u, nd, i } = editValues();
  $('#ge-prev', r).textContent = povSentence({ user: u, need: nd, insight: i }) || '세 칸을 채우면 문장이 만들어져요.';
  const items = lintDefine({ user: u, need: nd, insight: i, clues: [] }).filter((l) => ['user', 'need', 'insight'].includes(l.key));
  $('#ge-lint', r).innerHTML = items.map((l) => `<li class="${l.level === 'warn' ? 'warn' : ''}">${esc(l.msg)}</li>`).join('');
}

// ── 갤러리 벽
function paintList() {
  const r = view.root;
  if (!r) return;
  // 친구 피드백을 쓰는 중이면 다 쓰고 나갈 때까지 미룬다(쓰던 글과 커서가 흔들리지 않게)
  if (/** @type {HTMLElement|null} */ (document.activeElement)?.closest?.('.g-fb-form') && r.contains(document.activeElement)) { ui.listPending = true; return; }
  ui.listPending = false;
  const list = $('#g-list', r), tools = $('#g-tools', r);
  if (!list || !tools) return;
  const st = store.state();
  const all = currentCards();
  const focusKey = /** @type {HTMLElement} */ (document.activeElement)?.closest?.('#g-list') ? /** @type {HTMLElement} */ (document.activeElement).dataset.focus : '';
  const scens = SCENARIOS.filter((s) => all.some((c) => c.scen === s.code));
  const rooms = [...new Set(all.map((c) => c.room).filter(Boolean))].sort();
  if (ui.scen !== 'all' && !scens.some((s) => s.code === ui.scen)) ui.scen = 'all';
  if (ui.room !== 'all' && !rooms.includes(ui.room)) ui.room = 'all';
  tools.innerHTML = all.length ? `
    <div class="g-chips" role="group" aria-label="문제별로 보기">
      <button class="chip" data-scen-f="all" aria-pressed="${ui.scen === 'all'}">전체 ${all.length}</button>
      ${scens.map((s) => `<button class="chip" data-scen-f="${s.code}" aria-pressed="${ui.scen === s.code}">${circled(s.no)} ${esc(s.short)} ${all.filter((c) => c.scen === s.code).length}</button>`).join('')}
    </div>
    <div class="g-sel">
      ${rooms.length ? `<label class="field inline"><span>반</span><select id="g-room"><option value="all">모든 반</option>${rooms.map((x) => `<option value="${esc(x)}" ${ui.room === x ? 'selected' : ''}>${esc(x)}반</option>`).join('')}</select></label>` : ''}
      <div class="seg" role="group" aria-label="정렬"><button data-sort="new" aria-pressed="${ui.sort === 'new'}">최신순</button><button data-sort="react" aria-pressed="${ui.sort === 'react'}">공감 많은 순</button></div>
    </div>` : '';
  const cards = viewCards(all, ui);
  if (!st.loaded && st.mode !== 'local') { list.innerHTML = '<p class="muted">문장을 불러오는 중이에요…</p>'; return; }
  if (!cards.length) {
    list.innerHTML = `<p class="g-empty">${all.length ? '이 조건에 맞는 문장이 없어요. 다른 문제나 반을 골라 보세요.' : st.mode === 'local' ? '아직 문장이 없어요. 내 문장을 올리거나, 모둠 분석에 친구들의 공유 코드를 넣어 보세요.' : '아직 아무도 문장을 올리지 않았어요. 첫 문장을 올려 보세요.'}</p>`;
    return;
  }
  const canReact = store.canWrite();
  const canFb = st.mode === 'shared' || st.mode === 'server' || (DEMO && st.mode === 'local'); // 이 기기 모드에서는 친구가 볼 수 없어서 피드백 칸을 열지 않는다(체험판은 해 볼 수 있게)
  list.innerHTML = cards.map((c, i) => card(c, canReact, st.owner && (st.mode === 'shared' || st.mode === 'server'), canFb, i)).join('');
  if (focusKey) /** @type {HTMLElement|null} */ (list.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`))?.focus();
}

function card(c, canReact, owner, canFb, i) {
  const s = scenOf(c.scen);
  const edited = c.up - c.at > 60000;
  const rx = REACTIONS.map((r) => {
    const n = c.counts[r.id] || 0;
    const on = c.my.includes(r.id);
    const label = `${r.label} ${n}명${on ? ', 내가 달았어요' : ''}`;
    if (c.mine || !canReact) return n ? `<span class="rx static" title="${esc(r.label)}" aria-label="${esc(label)}"><span aria-hidden="true">${r.emoji}</span><b>${n}</b></span>` : '';
    return `<button class="rx" data-rx="${r.id}" data-key="${esc(c.key)}" data-focus="${esc(c.key)}#${r.id}" aria-pressed="${on}" title="${esc(r.label)}" aria-label="${esc(label)}"><span aria-hidden="true">${r.emoji}</span>${n ? `<b>${n}</b>` : ''}</button>`;
  }).join('');
  return `<article class="g-card${c.mine ? ' is-mine' : ''}" style="--acc:${s?.palette.accent || 'var(--acc)'}">
    <p class="g-meta">${c.mine ? '<span class="g-badge">내 문장</span>' : ''}<small>${esc(scenLabel(c.scen))}</small></p>
    <p class="g-pov">${skImg(c)}${esc(c.pov)}</p>
    <p class="g-who">${esc(c.nick || '익명')}${c.room ? `, ${esc(c.room)}반` : ''}${edited ? ' <small class="muted">(고침)</small>' : ''}<br><span class="muted">만난 사람: ${esc(c.who)}</span></p>
    <div class="g-react" role="group" aria-label="이모티콘으로 공감하기">${rx || (c.mine ? '<span class="muted g-small">친구들이 단 이모티콘이 여기에 보여요.</span>' : '')}</div>
    ${fbSection(c, canReact && canFb, owner, i)}
    ${owner && !c.mine ? `<button class="link g-mod" data-act="mod" data-uid="${esc(c.uid)}" data-scen="${esc(c.scen)}" data-focus="${esc(c.key)}#mod">${ui.armed === `m:${c.key}` ? '정말 내릴까요? 한 번 더 누르세요' : '이 문장 내리기(선생님)'}</button>` : ''}
  </article>`;
}

// ── 친구 피드백(좋은 점 / 바라는 점 / 만약에…)
function fbSection(c, canWrite, owner, i) {
  const open = ui.fbOpen.has(c.key);
  const n = c.fb.length;
  const body = `${fbList(c, owner)}${!c.mine && canWrite ? fbForm(c) : ''}${!c.mine && !canWrite && !n ? '<p class="muted g-small">피드백은 우리 반 갤러리(수업 코드를 넣었을 때)에서 남길 수 있어요.</p>' : ''}`;
  return `<div class="g-fb">
    <button type="button" class="g-fb-btn" data-fb="${esc(c.key)}" aria-expanded="${open}" aria-controls="g-fb-${i}" data-focus="${esc(c.key)}#fb">친구 피드백${n ? ` <b>${n}</b>` : ''}${c.myFb ? ' <small>내가 남김</small>' : ''}</button>
    <div class="g-fb-body" id="g-fb-${i}" ${open ? '' : 'hidden'}>${body}</div>
  </div>`;
}

function fbList(c, owner) {
  if (!c.fb.length) return c.mine ? '<p class="muted g-small">아직 받은 피드백이 없어요.</p>' : '';
  return `<ul class="g-fb-list">${c.fb.map((f) => `<li class="g-fb-item${f.mine ? ' mine' : ''}">
    ${f.mine ? '<span class="g-badge">내 피드백</span>' : ''}
    <dl>${FEEDBACK.filter((x) => f[x.id]).map((x) => `<div class="fb-${x.id}"><dt>${esc(x.label)}</dt><dd>${esc(f[x.id])}</dd></div>`).join('')}</dl>
    ${owner && !f.mine ? `<button type="button" class="link g-mod" data-fb-mod="${esc(c.key)}" data-from="${esc(f.from)}" data-focus="${esc(c.key)}#fbmod-${esc(f.from)}">${ui.armed === `f:${c.key}:${f.from}` ? '정말 내릴까요? 한 번 더 누르세요' : '이 피드백 내리기(선생님)'}</button>` : ''}
  </li>`).join('')}</ul>`;
}

function fbForm(c) {
  // 이미 남겼으면 칸을 접어 두고 고치기·지우기만 보여 준다
  if (c.myFb && !ui.fbEdit.has(c.key)) return `<div class="row g-fb-acts"><button type="button" class="btn small ghost" data-fb-edit="${esc(c.key)}">내 피드백 고치기</button><button type="button" class="btn small ghost" data-fb-del="${esc(c.key)}">내 피드백 지우기</button></div>`;
  const d = ui.fbDraft[c.key] || { g: c.myFb?.g || '', w: c.myFb?.w || '', m: c.myFb?.m || '' };
  return `<form class="g-fb-form" data-fb-form="${esc(c.key)}">
    <p class="muted g-small">문장을 읽고 짧게 남겨요. 한 칸만 채워도 되고, 이름 없이 보여요.</p>
    ${FEEDBACK.map((x) => `<label class="field"><span>${esc(x.label)}</span><input type="text" data-fbf="${x.id}" maxlength="${LIMITS.fb}" value="${esc(d[x.id] || '')}" placeholder="${esc(x.ph)}" data-focus="${esc(c.key)}#fbf-${x.id}"></label>`).join('')}
    <div class="row"><button class="btn small primary" type="submit">${c.myFb ? '고친 피드백 저장' : '피드백 남기기'}</button>${c.myFb ? `<button type="button" class="btn small ghost" data-fb-cancel="${esc(c.key)}">그만두기</button>` : ''}</div>
  </form>`;
}

/** 내 문장 카드: 받은 피드백(접어 둠) */
function fbMine(c) {
  if (!c) return '';
  const n = c.fb.length;
  return `<details class="g-fb-mine"${n ? ' open' : ''}><summary>받은 친구 피드백 ${n}개</summary>${fbList(c, false)}</details>`;
}

/** 피드백 칸에서 나가며 카드의 '친구 피드백' 단추로 포커스를 옮긴다(목록이 바로 새로 그려지게) */
function leaveForm(key) {
  /** @type {HTMLElement|null} */ (view.root?.querySelector(`[data-focus="${CSS.escape(key)}#fb"]`) || null)?.focus();
}

function onSubmit(ev) {
  const form = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (ev.target).closest?.('[data-fb-form]'));
  if (!form) return;
  ev.preventDefault();
  const key = form.dataset.fbForm || '';
  const v = Object.fromEntries(FEEDBACK.map((x) => [x.id, /** @type {HTMLInputElement|null} */ (form.querySelector(`[data-fbf="${x.id}"]`))?.value || '']));
  const prob = feedbackProblem(v);
  if (prob) { toast(prob); return; }
  const st = store.state();
  const had = !!st.myFb[key];
  delete ui.fbDraft[key];
  ui.fbEdit.delete(key);
  leaveForm(key);
  store.setMyFeedback(setFeedback(st.myFb, key, v, st.uid || ''), (m) => toast(m));
  const msg = had ? '피드백을 고쳤어요.' : '피드백을 남겼어요. 친구가 문장을 다듬는 데 도움이 돼요.';
  toast(msg);
  announce(msg);
}

// ── 이벤트
async function onClick(ev) {
  const t = /** @type {HTMLElement} */ (ev.target);
  const ctx = view.ctx;
  const go = t.closest('[data-go-g]');
  if (go) return ctx.go(/** @type {HTMLElement} */ (go).dataset.goG);

  const rx = /** @type {HTMLElement|null} */ (t.closest('[data-rx]'));
  if (rx) {
    const st = store.state();
    const key = rx.dataset.key || '', rid = rx.dataset.rx || '';
    const next = toggleReaction(st.myReact, key, rid, st.uid || '');
    const on = (next[key] || []).includes(rid);
    store.setMyReact(next, (msg) => toast(msg));
    announce(on ? '이모티콘을 달았어요.' : '이모티콘을 뗐어요.');
    return;
  }
  const fbt = /** @type {HTMLElement|null} */ (t.closest('[data-fb]'));
  if (fbt) {
    const key = fbt.dataset.fb || '';
    if (ui.fbOpen.has(key)) ui.fbOpen.delete(key); else ui.fbOpen.add(key);
    return paintList();
  }
  const fed = /** @type {HTMLElement|null} */ (t.closest('[data-fb-edit]'));
  if (fed) {
    const key = fed.dataset.fbEdit || '';
    ui.fbEdit.add(key);
    paintList();
    /** @type {HTMLElement|null} */ (view.root?.querySelector(`[data-focus="${CSS.escape(key)}#fbf-g"]`) || null)?.focus();
    return;
  }
  const fca = /** @type {HTMLElement|null} */ (t.closest('[data-fb-cancel]'));
  if (fca) {
    const key = fca.dataset.fbCancel || '';
    ui.fbEdit.delete(key);
    delete ui.fbDraft[key];
    leaveForm(key);
    return paintList();
  }
  const fdel = /** @type {HTMLElement|null} */ (t.closest('[data-fb-del]'));
  if (fdel) {
    const key = fdel.dataset.fbDel || '';
    const st = store.state();
    delete ui.fbDraft[key];
    ui.fbEdit.delete(key);
    leaveForm(key);
    store.setMyFeedback(setFeedback(st.myFb, key, null, st.uid || ''), (m) => toast(m));
    toast('내 피드백을 지웠어요.');
    return;
  }
  const fmod = /** @type {HTMLElement|null} */ (t.closest('[data-fb-mod]'));
  if (fmod) {
    const key = fmod.dataset.fbMod || '', from = fmod.dataset.from || '';
    if (ui.armed !== `f:${key}:${from}`) { ui.armed = `f:${key}:${from}`; paintList(); disarmLater(); return; }
    ui.armed = '';
    ui.busy = true;
    const err = await store.moderateFeedback(from, key);
    ui.busy = false;
    toast(err || '피드백을 내렸어요.');
    return;
  }
  const f = /** @type {HTMLElement|null} */ (t.closest('[data-scen-f]'));
  if (f) { ui.scen = f.dataset.scenF || 'all'; return paintList(); }
  const so = /** @type {HTMLElement|null} */ (t.closest('[data-sort]'));
  if (so) { ui.sort = so.dataset.sort || 'new'; return paintList(); }

  const a = /** @type {HTMLElement|null} */ (t.closest('[data-act]'));
  if (!a || ui.busy) return;
  const act = a.dataset.act, code = a.dataset.scen || '';
  const doc = cleanGalleryDoc(store.myDoc());
  const S = ctx.S();

  if (act === 'post' || act === 'replace') {
    const cand = candidate(ctx);
    if (!cand) return toast('문제 정의 문장의 세 칸을 먼저 채워 주세요.');
    const nick = act === 'post' ? val('#gp-nick') : doc.nick; // 비우면 익명
    const room = store.state().mode === 'server' ? '' : act === 'post' ? val('#gp-room') : doc.room || S.room || '';
    await save(upsertEntry(doc, cand, { nick, room }), act === 'post' ? '갤러리에 올렸어요. 친구들의 문장도 읽어 보세요.' : '보고서의 새 문장으로 바꿨어요.', { nick, room });
    return;
  }
  if (act === 'edit') { ui.editing = code; ui.armed = ''; paintMine(); /** @type {HTMLElement} */ ($('#ge-u', view.root))?.focus(); return; }
  if (act === 'cancel-edit') { ui.editing = null; return paintMine(); }
  if (act === 'save-edit') {
    const e = doc.entries[ui.editing || ''];
    if (!e) return;
    const v = editValues();
    const { sk: _oldSk, skn: _oldSkn, ...rest } = e;
    const skBox = /** @type {HTMLInputElement|null} */ ($('#ge-sk', view.root));
    const showSk = skBox ? skBox.checked : !!e.sk;
    if (skBox && loadSketch(e.pc)) setSketchGallery(e.pc, showSk);
    const here = showSk ? galleryThumb(e.pc) : null;
    const sk = showSk ? (here || (e.sk ? { sk: e.sk, skn: e.skn } : null)) : null;
    const next = { ...rest, ...(sk ? { sk: sk.sk, ...(sk.skn ? { skn: sk.skn } : {}) } : {}), u: v.u.slice(0, LIMITS.field), nd: v.nd.slice(0, LIMITS.field), i: v.i.slice(0, LIMITS.field) };
    const probs = entryProblems(next);
    if (probs.length) return toast(probs[0]);
    syncSession(next);
    ui.editing = null;
    const room = store.state().mode === 'server' ? '' : v.room;
    await save(upsertEntry(doc, next, { nick: v.nick, room }), '고친 문장을 저장했어요.', { nick: v.nick, room });
    return;
  }
  if (act === 'withdraw') {
    if (ui.armed !== `w:${code}`) { ui.armed = `w:${code}`; paintMine(); disarmLater(); return; }
    ui.armed = '';
    await save(removeEntry(doc, code), '내 문장을 갤러리에서 내렸어요.');
    return;
  }
  if (act === 'mod') {
    const key = `${a.dataset.uid}|${code}`;
    if (ui.armed !== `m:${key}`) { ui.armed = `m:${key}`; paintList(); disarmLater(); return; }
    ui.armed = '';
    ui.busy = true;
    const err = await store.moderateRemove(a.dataset.uid || '', code);
    ui.busy = false;
    toast(err || '문장을 내렸어요.');
  }
}

let disarmTimer = 0;
function disarmLater() {
  clearTimeout(disarmTimer);
  disarmTimer = window.setTimeout(() => { if (ui.armed) { ui.armed = ''; paintMine(); paintList(); } }, 4000);
}

const val = (id) => (/** @type {HTMLInputElement|null} */ ($(id, /** @type {HTMLElement} */ (view.root)))?.value || '').trim();

async function save(doc, okMsg, who) {
  ui.busy = true;
  const err = await store.saveMine(doc);
  ui.busy = false;
  if (err) { toast(err); return; }
  if (who) view.ctx.set({ nick: who.nick, room: who.room }, { render: false });
  toast(okMsg);
  paintMine();
  paintList();
  paintStatus();
}

/** 갤러리에서 고친 문장을 이 기기의 같은 탐험(보고서)에도 반영 */
function syncSession(e) {
  const S = view.ctx.S();
  const ss = e.pc && S.sessions[e.pc];
  if (!ss) return;
  view.ctx.set({ sessions: { ...S.sessions, [e.pc]: { ...ss, define: { ...ss.define, user: e.u, need: e.nd, insight: e.i } } } }, { render: false });
}

function onInput(ev) {
  const t = /** @type {HTMLElement} */ (ev.target);
  if (t.id === 'ge-u' || t.id === 'ge-nd' || t.id === 'ge-i') paintEditLint();
  const form = /** @type {HTMLElement|null} */ (t.closest('[data-fb-form]'));
  if (form) ui.fbDraft[form.dataset.fbForm || ''] = Object.fromEntries(FEEDBACK.map((x) => [x.id, /** @type {HTMLInputElement|null} */ (form.querySelector(`[data-fbf="${x.id}"]`))?.value || '']));
}

function onChangeEv(ev) {
  const t = /** @type {HTMLSelectElement} */ (ev.target);
  if (t.id === 'g-room') { ui.room = t.value; paintList(); }
}
