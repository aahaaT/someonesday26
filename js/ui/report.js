// @ts-check
/** 6단계: 공감하기 보고서 — 공유 코드·텍스트 복사·인쇄·JSON 저장 */
import { analyzeJourney } from '../core/story.js';
import { povSentence, needToHmw, lintDefine, completeness } from '../core/define.js';
import { TOOLS, CONDS, cleanIdeas, ideaSource } from '../core/ideas.js';
import { shareSlot, mountShare } from './shareBox.js';
import { autoPost, editMine } from './gallery.js';
import { renderScene, portraitSVG } from '../render/scene.js';
import { GROUP_LABEL } from '../core/persona.js';
import { COMMON_SOURCES } from '../../data/index.js';
import { esc, $, copyText, toast, download, circled } from './dom.js';
import { lineChart } from './journey.js';
import { VERDICTS } from '../core/progress.js';
import { loadSketch, sketchFigures } from './sketch.js';
import { DEMO } from '../core/mode.js';


export function shareObject(ctx) {
  const S = ctx.S(), ss = ctx.sess(), p = ctx.persona(), d = ss.define;
  const pk = S.park[S.scenId], pr = ss.parkReview || {}, imp = S.imps[p.code];
  return {
    v: 1, s: S.scenId, c: p.code, n: S.student.trim(), g: ss.guesses, p: ss.problem, k: d.clues, u: d.user, nd: d.need, i: d.insight,
    tl: d.tool || '', id: cleanIdeas(d.ideas), f: Object.keys(ss.found).length, t: Date.now(),
    pk: pk ? { t: pk.text, v: pr.verdict || '', r: pr.reason || '', x: pr.revised || '' } : null,
    im: imp ? { j: !!imp.jobOk, n: imp.tries || 0 } : null,
  };
}

function plainText(ctx) {
  const S = ctx.S(), scen = ctx.scen(), p = ctx.persona(), pages = ctx.pages(), ss = ctx.sess(), d = ss.define;
  const pg = ss.problem != null ? pages[ss.problem] : null;
  const allClues = pages.flatMap((x) => x.clues.map((c) => ({ ...c, no: x.no })));
  return [
    '[29200억 중 하루] 공감하기 보고서',
    `학생: ${S.student || '(이름 없음)'}`,
    `공학적 문제: 예제 ${circled(scen.no)} ${scen.title}`,
    `만난 사람: ${p.title} (${p.age}살, ${p.jobName}, 취미 ${p.hobbyName}) / 인물 코드 ${p.code}`,
    `문제 장면: ${pg ? `${pg.no}장 ${pg.slot} ${pg.t} ${pg.title}` : '(고르지 않음)'}`,
    '',
    `문제 정의(POV): ${povSentence(d)}`,
    `아이디어를 낸 질문: ${needToHmw(d.need) || d.need || ''}`,
    `발상 도구: ${TOOLS[d.tool]?.name || '(고르지 않음)'}`,
    ...cleanIdeas(d.ideas).map((x, k) => `아이디어 ${k + 1}: ${x.t}${x.g ? ` (${ideaSource(x.g)})` : ''} / 만족한 조건: ${x.c.map((c) => CONDS.find((y) => y.key === c)?.name).join(', ') || '없음'}`),
    ...sketchText(p.code),
    `근거 단서: ${d.clues.map((id) => { const c = allClues.find((x) => x.id === id); return c ? `${c.no}장 ${c.label}` : ''; }).filter(Boolean).join(', ') || '(없음)'}`,
    `감정(추측/실제): ${pages.map((x, k) => `${x.slot} ${ss.guesses[k] ?? '-'}/${x.mood}`).join(', ')}`,
    ...impText(S, p, ss),
    ...parkText(S, ss),
    ...(ss.asks || []).map((x, k) => `추가 인터뷰 ${k + 1} (AI가 만든 대답): 질문 “${x.q}” / 대답 “${x.a}”`),
  ].join('\n');
}

function sketchText(code) {
  const sk = loadSketch(code);
  if (!sk) return [];
  const kinds = [sk.draw ? '직접 그린 스케치' : '', sk.photo ? '종이 그림 사진' : ''].filter(Boolean).join(', ');
  return [`아이디어 그림: ${kinds}${sk.idea >= 0 ? ` (아이디어 ${sk.idea + 1})` : ''}${sk.note ? ` — ${sk.note}` : ''} (그림은 인쇄하거나 JSON 파일로 저장하면 들어가요)`];
}

function jobNameOf(scen, id) { return scen.jobs.find((j) => j.id === id)?.name || id; }

function impText(S, p, ss) {
  const imp = S.imps[p.code];
  if (!imp) return [];
  return ['', imp.tries ? `정체 확인: ${imp.tries}번째에 맞힘(첫 짐작: ${imp.firstName || p.jobName})` : `첫인상: 직업 ${imp.jobOk ? '맞힘' : '빗나감'}`, `달라진 생각: ${ss.impNote || ''}`];
}

function parkText(S, ss) {
  const pk = S.park[S.scenId];
  if (!pk) return [];
  const pr = ss.parkReview || {};
  return ['', `처음 떠오른 아이디어: ${pk.none ? '(없음)' : pk.text}`, `다시 보기: ${VERDICTS[pr.verdict] || '(고르지 않음)'} — ${pr.reason || ''}${pr.verdict === 'fix' && pr.revised ? ` / 고친 아이디어: ${pr.revised}` : ''}`];
}

/** 실루엣 첫인상 vs 실제 + 처음 떠오른 아이디어 다시 보기 */
function rethinkHTML(ctx) {
  const S = ctx.S(), scen = ctx.scen(), p = ctx.persona(), ss = ctx.sess(), d = ss.define;
  const imp = S.imps[p.code], pk = S.park[S.scenId], pr = ss.parkReview || { verdict: '', reason: '', revised: '' };
  const pov = povSentence(d);
  const impCard = imp ? `<div class="rep-sec card">
      <h3>첫인상과 실제</h3>
      <table class="stack cmp"><thead><tr><th></th><th>실루엣만 보고 첫 짐작</th><th>실제</th></tr></thead><tbody>
        <tr><th>하는 일</th><td>${esc(imp.firstName || jobNameOf(scen, imp.job))}</td><td>${esc(p.jobName)} <b class="${imp.jobOk ? 'ok' : 'miss'}">${imp.jobOk ? '한 번에 맞힘' : imp.tries ? `${imp.tries}번째에 맞힘` : '빗나감'}</b></td></tr>
        <tr><th>나이·취미</th><td>–</td><td>${p.age}살, ${esc(p.hobbyName)}</td></tr>
      </tbody></table>
      <label class="field"><span>하루를 보고 나서 달라진 생각</span><textarea id="imp-note" maxlength="300" placeholder="예: 농부일 줄 알았는데 툭툭 기사였다. 건조 문제가 운반하는 사람에게도 생긴다는 걸 알았다.">${esc(ss.impNote || '')}</textarea></label>
    </div>` : '';
  const parkCard = pk ? `<div class="rep-sec card">
      <h3>처음 떠오른 아이디어 다시 보기</h3>
      <div class="parked"><span class="tag">${pk.none ? '아직 없었음' : '처음 생각'}</span><p>${pk.none ? '처음에는 떠오른 아이디어가 없었어요.' : esc(pk.text)}</p></div>
      ${pk.none ? '<p class="muted">하루를 따라가 본 지금, 떠오른 아이디어가 있다면 아래 \'고친 아이디어\'에 적어 보세요.</p>' : `<p style="margin:10px 0 6px">이 아이디어는 ${esc(p.title)}의 필요를 채우나요?</p>${pov ? `<p class="muted" style="margin:0 0 8px">내 문제 정의: ${esc(pov)}</p>` : ''}`}
      <div class="chips" role="radiogroup" aria-label="아이디어 판단">${Object.entries(VERDICTS).map(([k, l]) => `<button type="button" class="chip" role="radio" data-verdict="${k}" aria-checked="${pr.verdict === k}" aria-pressed="${pr.verdict === k}">${l}</button>`).join('')}</div>
      <label class="field"><span>그렇게 판단한 이유</span><textarea id="park-reason" maxlength="300" placeholder="예: 비를 막는 건 맞지만 전기가 없는 마을이라 자동 장치는 쓰기 어렵다.">${esc(pr.reason)}</textarea></label>
      <label class="field" id="park-revised-f" ${pr.verdict === 'fix' || pk.none ? '' : 'hidden'}><span>고친 아이디어</span><textarea id="park-revised" maxlength="200">${esc(pr.revised)}</textarea></label>
      <p class="muted" style="font-size:13.5px;margin:6px 0 0">문제 찾기에서 낸 아이디어와 견주어 판단해 보세요.</p>
    </div>` : '';
  const asks = ss.asks || [];
  const askCard = asks.length ? `<div class="rep-sec card" style="grid-column:1/-1">
      <h3>추가 인터뷰 <span class="tag ai">AI가 만든 대답</span></h3>
      <ul class="asks">${asks.map((x) => `<li><p class="ask-q"><b>나</b> ${esc(x.q)} <span class="tag ${x.open ? 'ok' : ''}">${x.open ? '열린 질문' : '닫힌 질문'}</span></p><div class="ask-a"><p>${esc(x.a)}</p></div></li>`).join('')}</ul>
      <p class="muted" style="font-size:13.5px;margin:0">AI 대답은 이야기 속 인물의 말이에요. 문제 정의의 근거로 쓸 때는 스토리북의 관찰 단서와 맞는지 확인하세요.</p>
    </div>` : '';
  return impCard || parkCard || askCard ? `<div class="rep-grid" style="margin-top:18px">${impCard}${parkCard}${askCard}</div>` : '';
}

export function render(root, ctx) {
  const S = ctx.S(), scen = ctx.scen(), p = ctx.persona(), pages = ctx.pages(), ss = ctx.sess(), d = ss.define;
  const pg = ss.problem != null ? pages[ss.problem] : null;
  const r = analyzeJourney(pages, ss.guesses);
  const sk = loadSketch(p.code);
  const pct = completeness(lintDefine({ ...d, sketch: !!sk }));
  const ideas = cleanIdeas(d.ideas);
  const allClues = pages.flatMap((x) => x.clues.map((c) => ({ ...c, no: x.no, slot: x.slot })));
  const used = d.clues.map((id) => allClues.find((c) => c.id === id)).filter(Boolean);
  const pov = povSentence(d), hmw = needToHmw(d.need);
  const date = new Date().toLocaleDateString('ko-KR');

  root.innerHTML = `
  <section class="band report" style="--acc:${scen.palette.accent}">
    <div class="rep-head">
      <div><p class="muted" style="margin:0">디자인 씽킹 공감하기 보고서, ${esc(date)}</p><h1 style="font-size:clamp(28px,4vw,40px);margin:4px 0 0">${esc(S.student || (DEMO ? '체험 학생' : '이름을 적어 주세요'))}</h1></div>
      <div style="text-align:right"><p style="margin:0"><b>예제 ${circled(scen.no)}</b> ${esc(scen.title)}</p><p class="muted" style="margin:0">완성도 ${pct}%</p></div>
    </div>
    ${sk ? '' : `<div class="card no-print rep-todo" role="note"><p style="margin:0"><b>아직 완성되지 않은 보고서예요.</b> 아이디어 스케치가 없어요. 문제 찾기의 ‘아이디어를 그림으로’ 칸에 직접 그리거나, 종이에 그린 그림을 사진으로 올리면 완성돼요.</p><button class="btn small primary" data-go="define">스케치하러 가기</button></div>`}
    <div id="g-auto-top" class="no-print"></div>
    <div class="rep-grid">
      <div class="rep-sec card">
        <h3>내가 만난 사람</h3>
        <div class="rep-person">
          <div class="person-art" style="background:linear-gradient(${scen.palette.sky[0]},${scen.palette.sky[1]})">${portraitSVG(p)}</div>
          <div><b style="font-family:var(--serif);font-size:20px">${esc(p.title)}</b><br>${p.age}살 ${GROUP_LABEL[p.group]}, ${esc(p.jobName)}<br>취미: ${esc(p.hobbyName)}<br><span class="muted">인물 코드 <code>${esc(p.code)}</code></span></div>
        </div>
      </div>
      <div class="rep-sec card">
        <h3>하루 감정 곡선</h3>
        <div class="fig" id="rfig" style="min-height:200px"><svg role="img" aria-label="감정 곡선"></svg></div>
        <p class="muted" style="font-size:14px;margin:0">정확히 맞힌 장면 ${r.exact}/6, 가장 힘든 순간: ${r.lowIdx.map((k) => esc(pages[k].slot)).join(', ')}</p>
      </div>
      <div class="rep-sec card">
        <h3>문제 장면</h3>
        ${pg ? `<div class="scene-box" style="margin-bottom:10px">${renderScene(pg, scen, p).svg}</div><p style="margin:0"><b>${pg.no}장 ${esc(pg.slot)} ${esc(pg.t)}</b> ${esc(pg.title)}</p><p class="muted" style="margin:0">“${esc(pg.say)}”</p>` : '<p class="empty">장면을 고르지 않았어요.</p>'}
      </div>
      <div class="rep-sec card">
        <h3>근거로 쓴 관찰 단서</h3>
        ${used.length ? `<ul class="clue-list" style="max-height:none">${used.map((c) => `<li><small>${c.no}장 ${esc(c.slot)}</small><b>${esc(c.label)}</b> ${esc(c.obs)}</li>`).join('')}</ul>` : '<p class="empty">고르지 않았어요.</p>'}
      </div>
    </div>
    <div class="rep-sec card" style="margin-top:18px">
      <h3>문제 정의(POV)</h3>
      <div class="preview ${pov ? '' : 'empty-p'}">${esc(pov || '아직 작성하지 않았어요.')}</div>
      <h3 style="margin-top:16px">아이디어 ${d.tool && TOOLS[d.tool] ? `<span class="tag">${esc(TOOLS[d.tool].name)}</span>` : ''}</h3>
      ${hmw ? `<p class="muted" style="margin:0 0 8px">${esc(hmw)}</p>` : ''}
      ${ideas.length ? `<ol class="ideas rep-ideas">${ideas.map((x) => `<li><div class="idea-top"><span class="idea-txt">${esc(x.t)}</span>${x.g ? `<small class="idea-src">${esc(ideaSource(x.g))}</small>` : ''}</div>
        <div class="conds">${CONDS.map((c) => `<span class="cond" aria-pressed="${x.c.includes(c.key)}">${x.c.includes(c.key) ? '✓ ' : ''}${esc(c.name)}</span>`).join('')}</div></li>`).join('')}</ol>`
        : '<p class="empty">아직 아이디어를 내지 않았어요.</p>'}
      <h3 style="margin-top:16px">아이디어 스케치</h3>
      ${sk ? sketchFigures(sk, ideas) : '<p class="empty">아직 스케치가 없어요(보고서 완성 조건).</p>'}
    </div>

    ${rethinkHTML(ctx)}

    <div class="card no-print g-invite" style="margin-top:18px">
      <h3>우리 반 문제 정의 갤러리</h3>
      <p class="muted" style="margin-top:0" id="g-auto">보고서를 만들면 내 문제 정의 문장이 갤러리에 익명으로 올라가요. 확인하는 중이에요…</p>
      <div class="row"><button class="btn lantern" data-go="gallery">갤러리 보기</button></div>
    </div>
    <div class="card no-print" style="margin-top:18px">
      <h3>제출과 모둠 활동</h3>
      ${shareSlot()}
      <div class="actions">
        <button class="btn ghost" id="copy-text">보고서 글로 복사</button>
        <button class="btn ghost" id="print">인쇄 또는 PDF로 저장</button>
        <button class="btn ghost" id="json">JSON 파일 저장</button>
        <button class="btn ghost" data-go="team">모둠 분석으로</button>
        <button class="btn ghost" data-go="roulette">다른 사람도 만나 보기</button>
        <button class="btn ghost" data-go="define">고치러 돌아가기</button>
      </div>
      <p class="muted" style="font-size:13.5px;margin:0">미리보기 창에서는 인쇄가 막힐 수 있어요. 그럴 땐 배포된 주소에서 열거나 글로 복사해 문서에 붙여 넣으세요.</p>
    </div>
    <p class="src" style="margin-top:14px">인물과 이야기는 실제 지역 정보를 바탕으로 만든 가상의 인물이에요. 출처: ${scen.facts.map((f) => esc(f.src.title)).join('; ')}; ${esc(COMMON_SOURCES[0].title)}</p>
  </section>`;

  lineChart($('#rfig', root), {
    labels: pages.map((x) => x.slot), mark: r.lowIdx,
    series: [{ name: '내 추측', values: ss.guesses, color: '#e08a12', dash: true, width: 2.5 }, { name: '실제', values: r.actual, color: 'currentColor', width: 3 }],
  });
  // 다시 보기 입력: 다시 그리지 않고 저장만
  const pr = () => ({ verdict: '', reason: '', revised: '', ...(ctx.sess().parkReview || {}) });
  $('#imp-note', root)?.addEventListener('input', (e) => ctx.patchSess({ impNote: /** @type {HTMLTextAreaElement} */ (e.target).value.slice(0, 300) }, false));
  $('#park-reason', root)?.addEventListener('input', (e) => ctx.patchSess({ parkReview: { ...pr(), reason: /** @type {HTMLTextAreaElement} */ (e.target).value.slice(0, 300) } }, false));
  $('#park-revised', root)?.addEventListener('input', (e) => ctx.patchSess({ parkReview: { ...pr(), revised: /** @type {HTMLTextAreaElement} */ (e.target).value.slice(0, 200) } }, false));
  root.querySelectorAll('[data-verdict]').forEach((b) => b.addEventListener('click', () => {
    const v = /** @type {HTMLElement} */ (b).dataset.verdict || '';
    root.querySelectorAll('[data-verdict]').forEach((x) => { x.setAttribute('aria-pressed', String(x === b)); x.setAttribute('aria-checked', String(x === b)); });
    const pk = S.park[S.scenId];
    $('#park-revised-f', root)?.toggleAttribute('hidden', !(v === 'fix' || pk?.none));
    ctx.patchSess({ parkReview: { ...pr(), verdict: v } }, false);
  }));

  mountShare(root, ctx, shareObject(ctx));
  mountAutoGallery(root, ctx);
  $('#copy-text', root).addEventListener('click', async () => toast((await copyText(plainText(ctx))) ? '보고서 내용을 글로 복사했어요.' : '복사가 막혔어요.'));
  $('#print', root).addEventListener('click', () => { try { window.print(); } catch { toast('이 화면에서는 인쇄가 막혀 있어요.'); } });
  $('#json', root).addEventListener('click', async () => {
    const name = `공감보고서_${(S.student || '학생').replace(/\s+/g, '_')}_${p.code}.json`;
    const sketch = loadSketch(p.code);
    const ok = await download(name, JSON.stringify({ ...shareObject(ctx), text: plainText(ctx), ...(sketch ? { sketch } : {}) }, null, 2));
    if (!ok) toast('파일 저장이 막히거나 취소됐어요. 공유 코드를 복사해 두세요.');
  });
}

/** 보고서를 만들면 갤러리에 저절로(익명으로) 올리고, 올렸다고 알린 뒤 고칠지 묻는다 */
function mountAutoGallery(root, ctx) {
  const line = $('#g-auto', root), top = $('#g-auto-top', root);
  const scenCode = ctx.scen().code;
  autoPost(ctx).then((res) => {
    if (!res || !root.isConnected || !line) return;
    const msg = {
      incomplete: '문제 정의 문장의 세 칸(누가, 무엇이 필요, 왜)을 다 쓰면 보고서를 열 때 갤러리에 익명으로 올라가요.',
      before: '내 문제 정의 문장은 갤러리에 올라가 있어요(익명). 갤러리에서 고치거나 내릴 수 있어요.',
      same: '내 문제 정의 문장이 이미 갤러리에 올라가 있어요.',
      nowrite: '지금은 갤러리에 쓸 수 없어서 올리지 못했어요. 갤러리는 볼 수 있어요.',
      error: `갤러리에 올리지 못했어요. ${res.message || ''}`,
    }[res.status];
    if (res.status !== 'posted') { if (msg) line.textContent = msg; return; }
    const where = res.mode === 'local' ? '이 기기의 갤러리' : '우리 반 갤러리';
    const as = res.anon ? '익명으로' : `'${res.nick}' 이름으로`;
    line.textContent = `내 문제 정의 문장이 ${where}에 ${as} 올라가 있어요.`;
    if (!top) return;
    top.innerHTML = `<div class="card g-notice" role="status">
      <p><b>내 문제 정의 문장이 ${esc(where)}에 ${esc(as)} 올라갔어요.</b>${res.sk ? ' 아이디어 스케치도 문장 옆에 작게 함께 올라갔어요.' : ''} 친구들이 읽고 이모티콘으로 공감할 수 있어요.${res.mode === 'local' ? ' 처음 화면에 수업 코드를 넣으면 우리 반 갤러리에 올라가요.' : ''}</p>
      <p class="g-pov">${esc(res.pov || '')}</p>
      <p style="margin:0 0 8px">수정하시겠어요?</p>
      <div class="row"><button class="btn primary" id="g-edit-now">수정하기</button><button class="btn ghost" id="g-keep">그대로 둘게요</button></div>
    </div>`;
    $('#g-edit-now', top)?.addEventListener('click', () => editMine(ctx, res.scen || scenCode));
    $('#g-keep', top)?.addEventListener('click', () => { top.innerHTML = ''; toast('갤러리 문장은 그대로 두었어요. 언제든 갤러리에서 고칠 수 있어요.'); });
  });
}
