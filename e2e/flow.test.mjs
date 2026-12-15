// E2E 테스트: 실제 크롬으로 전체 흐름을 학생처럼 진행하며 각 단계를 검증하고 스크린샷을 남긴다.
// 실행: npm run test:e2e   (개발 서버를 켠 상태에서, BASE_URL 기본값 http://localhost:5173/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const SHOTS = process.env.SHOTS || '/tmp/shots';

/** @param {{width:number,height:number}} viewport @param {string} tag @param {string} cls 수업 코드(빈칸이면 이 기기 모드) */
async function run(viewport, tag, cls = '') {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  try { return await flow(browser, viewport, tag, cls); } finally { await browser.close().catch(() => {}); } // 실패해도 크롬을 닫아 테스트가 멈추지 않게
}

async function flow(browser, viewport, tag, cls) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('someones-day:fast', '1'); });
  await page.reload();
  const shot = (n) => page.screenshot({ path: `${SHOTS}/${tag}-${n}.png`, fullPage: true });
  // 좁은 화면에서는 모둠 분석·교사 화면이 메뉴 안에 있다
  const tool = async (id) => {
    if (await page.isVisible('#menu-btn')) {
      await page.click('#menu-btn');
      assert.equal(await page.getAttribute('#menu-btn', 'aria-expanded'), 'true');
    }
    await page.click(id);
    assert.equal(await page.getAttribute('#menu-btn', 'aria-expanded'), 'false', '고르면 메뉴가 닫힘');
  };

  // 1. 학번·이름(둘 다 써야 문제를 고를 수 있음) → 문제 고르기
  await page.waitForSelector('#class-field:not([hidden])'); // 개발 서버에 API가 있으니 수업 코드 칸이 보임
  await page.click('.pcard[data-id="laos-dryer"]');
  assert.equal(await page.locator('#go-roulette').count(), 0, '학번·이름 없이는 문제 페이지로 못 감');
  assert.match(await page.textContent('.toast'), /학번/);
  await page.fill('#sid', '30215');
  await page.click('.pcard[data-id="laos-dryer"]');
  assert.equal(await page.locator('#go-roulette').count(), 0, '이름이 없어도 못 감');
  await page.fill('#sname', '김하늘');
  if (cls) { await page.fill('#class-code', cls); await page.press('#class-code', 'Tab'); }
  await shot('1-start');
  await page.click('.pcard[data-id="laos-dryer"]');
  // 문제 페이지: ① 몸으로 느껴 보기 → ② 떠오른 아이디어 → 룰렛
  await page.waitForSelector('#go-roulette');
  assert.equal(await page.getAttribute('[data-step="start"]', 'aria-current'), 'step', '문제 페이지도 1단계');
  assert.ok(await page.isDisabled('#go-roulette'), '떠오른 아이디어를 적기 전에는 잠김');
  assert.ok(await page.isDisabled('[data-step="roulette"]'), '상단 단계 버튼으로도 아이디어 전에는 룰렛에 못 감');
  assert.match(await page.textContent('#feel-box h4'), /1.*몸으로 느껴 보기/);
  assert.match(await page.textContent('#park-box h4'), /2.*떠오른 아이디어/);

  // 1-1. 몸으로 느끼기: 2분(시험에서는 빠르게) 동안 해가 나면 꾹 눌러 내놓기
  await page.click('#feel-open');
  await page.waitForSelector('.feel-ov #la-hold');
  await page.click('#la-hold'); // 시작
  const yard = /** @type {any} */ (await page.locator('#la-yard').boundingBox());
  await page.mouse.move(yard.x + yard.width / 3, yard.y + yard.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelector('#la-yard')?.getAttribute('data-out') === '1');
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await page.waitForSelector('.fx-end-card', { timeout: 20000 });
  const dried = await page.textContent('.fx-end-card');
  assert.match(dried, /2분 동안 잎을 \d+% 말렸어요/);
  assert.match(dried, /채반을 내놓고 들여놓은 횟수/);
  assert.match(dried, /출처/);
  await shot('1b-feel');
  await page.click('[data-feel-go]');
  // 1-2. 끝나면 떠오른 아이디어 칸으로
  await page.waitForFunction(() => document.activeElement?.id === 'park-text');
  await page.fill('#park-text', '비가 오면 저절로 닫히는 자동 건조대');
  await page.click('#park-save');
  await page.waitForSelector('.parked');
  assert.match(await page.textContent('.parked'), /자동 건조대/);
  assert.ok(await page.isEnabled('#go-roulette'));
  await page.click('#go-roulette');

  // 2. 룰렛 → 첫인상 → 정체 공개
  await page.waitForSelector('.wheel');
  const wedges = await page.locator('.wedge').count();
  assert.ok(wedges >= 6 && wedges <= 8, `실루엣 6~8명: ${wedges}`);
  assert.match(await page.textContent('.seedline'), new RegExp(`/ ${wedges}`), '나온 사람 수의 분모 = 룰렛 칸 수');
  await shot('2a-wheel');
  await page.click('#spin');
  // 정체 확인하기 = 첫인상: 직업 버튼을 골라 맞히기(틀리면 사라지고, 맞히면 나머지가 사라짐)
  await page.waitForSelector('[data-guess]', { timeout: 8000 });
  assert.equal(await page.locator('[data-guess]').count(), wedges, '직업 보기 = 룰렛의 사람 수');
  let tries = 0;
  for (;;) {
    await page.locator('[data-guess]:not([hidden]):not(.gone)').first().click();
    tries++;
    // 틀리면 그 버튼이 사라지고, 맞히면 정체 카드가 열린다
    await page.waitForFunction((n) => document.querySelector('#open-day') || document.querySelectorAll('[data-guess][hidden]').length === n, tries, { timeout: 5000 });
    if (await page.locator('#open-day').count()) break;
    assert.match(await page.textContent('#guess-n'), new RegExp(`${tries}번 빗나갔어요`));
    assert.ok(tries < wedges);
  }
  assert.match(await page.textContent('.person dl'), new RegExp(`${tries}번째에 맞혔어요`), '몇 번째에 맞혔는지 남음');
  const who = await page.textContent('.person h2');
  assert.ok(who && who.length > 1, '인물 공개');
  if (tries > 1) assert.match(await page.textContent('.person dl'), /첫 짐작/, '빗나간 첫 짐작이 첫인상으로 남음');
  await shot('2b-landed');
  await page.click('#open-day');

  // 3. 스토리북 6장: 단서 모두 찾고, 기분 고르고, 넘기기
  for (let i = 0; i < 6; i++) {
    await page.waitForSelector('#book');
    const hots = page.locator('.clue-hit');
    const n = await hots.count();
    assert.equal(n, 2, `${i + 1}장 단서가 숨은 물건 2개`);
    assert.equal(await page.locator('.clue-obj.glow').count(), 0, '늘 빛나지는 않음');
    await hots.first().hover();
    assert.equal(await page.locator('.clue-obj.glow').count(), 1, '마우스를 올리면 그 물건이 빛남');
    for (let k = 0; k < n; k++) await page.locator('.clue-hit').nth(k).click();
    assert.equal(await page.locator('.clue-obj.found').count(), 2);
    assert.equal(await page.locator('.clue-mark').count(), 2, '찾은 물건에 표시');
    await page.locator('.face').nth(i % 5).click();
    await page.waitForSelector('.bubble');
    if (i === 1) await shot('3-book');
    if (i < 5) { await page.click('#next'); await page.waitForTimeout(80); }
  }
  // 인터뷰 장면: 인물에게 직접 묻기
  await page.waitForSelector('#ask-slot .ask');
  if (cls) {
    await page.fill('#ask-q', '힘드세요?');
    await page.click('#ask-send');
    assert.match(await page.textContent('#ask-hint'), /언제, 왜, 어떻게/, '닫힌 질문이면 먼저 안내');
    assert.equal(await page.textContent('#ask-send'), '그래도 묻기');
    await page.fill('#ask-q', '가장 힘든 순간은 언제였어요?');
    await page.click('#ask-send');
    await page.waitForSelector('.asks li');
    assert.match(await page.textContent('.asks'), /AI가 만든 대답/);
    assert.match(await page.textContent('.asks'), /열린 질문/);
    await shot('3b-ask');
  } else {
    assert.match(await page.textContent('#ask-slot'), /수업 코드/, '수업 코드가 없으면 안내만');
  }
  assert.match(await page.textContent('.notebook h3'), /12\s*\/\s*12/);
  await page.click('#finish');

  // 4. 감정 곡선
  await page.waitForSelector('#jfig svg path');
  await page.locator('.thumb').nth(2).click();
  await shot('4-journey');
  await page.click('#to-define');

  // 5. 문제 찾기
  await page.waitForSelector('#defform');
  await page.locator('input[data-clue]').nth(0).check();
  await page.locator('input[data-clue]').nth(1).check();
  assert.equal(await page.locator('[data-emap], [data-f="hmw"], input[data-q]').count(), 0, '공감 지도·HMW·탐구 질문 고르기는 없음');
  await page.fill('[data-f="user"]', '우기에 혼자 모링가 잎을 말리는 농부');
  await page.fill('[data-f="need"]', '자동 건조기를 만드는 것');
  assert.match(await page.textContent('#lint'), /해결책을 먼저 정했어요/, '해결책 경고');
  await page.fill('[data-f="need"]', '갑자기 비가 와도 잎이 젖지 않고 계속 마르는 것');
  await page.fill('[data-f="insight"]', '소나기가 올 때마다 혼자서는 채반을 다 옮길 수 없기');
  assert.match(await page.textContent('#pov-out'), /필요하다\. 왜냐하면 .* 때문이다\./);
  assert.match(await page.textContent('#idea-q'), /우리는 어떻게 하면 .*마를 수 있을까\?/, '필요 문장에서 아이디어 질문을 만듦');
  // 발상 도구로 아이디어 1가지(강제결합법을 둘러본 뒤 SCAMPER로) → 적정기술 조건 → 스케치(꼭)
  await page.click('[data-tool="force"]');
  await page.locator('.force-card').first().click();
  assert.match(await page.textContent('.tool-prompt'), /채반\(건조대\) \+ /);
  await page.click('[data-tool="scamper"]');
  await page.click('[data-letter="C"]');
  assert.match(await page.textContent('.tool-prompt'), /합치기/);
  await page.fill('#idea-text', '처마처럼 비를 막는 지붕을 단 채반');
  await page.press('#idea-text', 'Enter');
  await page.waitForSelector('.ideas li');
  assert.ok(await page.isDisabled('#idea-add'), '개인 아이디어는 1가지(더 넓히는 것은 모둠 활동에서)');
  assert.match(await page.textContent('#lint'), /무엇을 만족하는지/);
  await page.click('.ideas li:nth-child(1) [data-cond="local"]');
  await page.click('.ideas li:nth-child(1) [data-cond="cheap"]');
  assert.notEqual(await page.textContent('#pct'), '100%', '스케치 전에는 완성이 아님');
  await page.click('#to-report');
  assert.match(await page.textContent('.toast'), /스케치가 필요해요/, '보고서로 가기 전에 스케치 칸으로');
  const paper = await page.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 640; cv.height = 400; const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')); g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 400); g.lineWidth = 8; g.strokeRect(80, 120, 480, 200); g.beginPath(); g.moveTo(60, 130); g.lineTo(320, 30); g.lineTo(580, 130); g.stroke(); return cv.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('#sk-file', { name: 'paper.png', mimeType: 'image/png', buffer: Buffer.from(paper, 'base64') });
  await page.waitForSelector('.sk-have img');
  assert.equal(await page.textContent('#pct'), '100%');
  await shot('5-define');
  await page.click('#to-report');

  // 6. 보고서: 아이디어, 첫인상과 실제, 처음 떠오른 아이디어 다시 보기, 공유 코드('학번 이름'), 갤러리 자동 올리기
  await page.waitForSelector('#sharecode', { state: 'attached' });
  const code = await page.inputValue('#sharecode');
  assert.ok(code.startsWith('SD1.'));
  assert.match(await page.textContent('.rep-ideas'), /처마처럼/);
  assert.equal(await page.locator('.rep-todo').count(), 0, '스케치까지 해서 미완성 안내가 없음');
  assert.equal(await page.locator('.report .sk-figs img').count(), 1, '종이 그림 사진이 보고서에');
  if (cls) {
    assert.equal(await page.textContent('#short-code'), '30215 김하늘', '공유 코드는 처음부터 "학번 이름"');
    await page.waitForFunction(() => /올렸어요/.test(document.querySelector('#share-st')?.textContent || ''), null, { timeout: 8000 });
    assert.equal(await page.locator('#share-up').count(), 0, '따로 누르지 않아도 저절로 올라감');
  }
  await page.waitForSelector('#g-auto-top .g-notice', { timeout: 15000 });
  assert.match(await page.textContent('#g-auto-top'), /갤러리에 익명으로 올라갔어요/);
  assert.match(await page.textContent('#g-auto-top'), /수정하시겠어요\?/);
  assert.match(await page.textContent('.report'), /자동 건조대/);
  assert.ok(await page.isHidden('#park-revised-f'));
  await page.click('[data-verdict="fix"]');
  assert.ok(await page.isVisible('#park-revised-f'));
  await page.fill('#park-reason', '전기가 없는 마을이라 자동 장치는 쓰기 어렵다');
  await page.fill('#park-revised', '처마처럼 비를 막고 바람은 통하는 건조대');
  await page.fill('#imp-note', '농부일 줄 알았는데 아니었다');
  const pr = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('someones-day:v1')); return s.sessions[s.cur]; });
  assert.equal(pr.parkReview.verdict, 'fix'); assert.match(pr.parkReview.revised, /처마/); assert.match(pr.impNote, /농부/);
  if (cls) assert.equal(pr.asks.length, 1);
  assert.ok(pr.define.solWarn >= 1, '해결책 경고 횟수를 셈');
  await shot('6-report');
  if (cls) {
    // '수정하기' → 갤러리의 내 문장 고치기로
    await page.click('#g-edit-now');
    await page.waitForSelector('#ge-u');
    assert.equal(await page.inputValue('#ge-nick'), '', '익명(이름 칸이 비어 있음)');
    await page.click('[data-act="cancel-edit"]');
  } else {
    await page.click('#g-keep');
    assert.equal(await page.locator('#g-auto-top .g-notice').count(), 0, '그대로 두면 알림이 닫힘');
  }

  // 모둠 분석: 예시 + 내 결과(서버: 짧은 코드로 불러옴 / 서버 없음: 긴 코드)
  await tool('#to-team');
  await page.click('#sample');
  await page.waitForSelector('#tfig svg path');
  await page.click('#add-mine');
  await page.waitForSelector('.tm-card:nth-child(5)');
  assert.equal(await page.locator('.tm-card mark').count() >= 5, true, '카드마다 핵심 필요 강조');
  const words = await page.textContent('.words');
  assert.match(words, /잎/);
  assert.ok(!/(하는|에서|때문|것)\s/.test(words), `어미·조사가 낱말로 나오지 않음: ${words}`);
  if (cls) {
    await page.waitForSelector('.t-pick-btn[aria-pressed="true"]', { state: 'attached' }); // 반 목록에도 내 보고서가 '고름'으로 보임
    assert.match(await page.textContent('.t-members'), /30215 김하늘/, '짧은 코드로 불러온 모둠원');
  }
  await shot('7-team');

  // 모둠 활동: ① 모둠 POV 합의 → ② 아이디어 재구성(2가지 이상) → ③ 선정·구체화 → ④ 모둠 스케치
  await page.waitForSelector('#tw');
  assert.equal(await page.locator('.tw-src').count(), 5, '모둠원 아이디어 5개(예시 4 + 나)');
  await page.waitForFunction(() => [...document.querySelectorAll('.tw-src')].some((x) => x.querySelector('img') && /30215|김하늘/.test(x.textContent || '')), null, { timeout: 8000 });
  assert.match(await page.textContent('#tw-lint'), /세 칸/);
  const memb = await page.locator('[data-from]').evaluateAll((els) => els.map((e) => e.getAttribute('data-from')));
  await page.click(`[data-from="${memb[0]}"]`);
  await page.click(`[data-from="${memb[2]}"]`);
  await page.click('.tw-start summary');
  await page.click('[data-seed="4"]');
  await page.waitForFunction(() => /** @type {HTMLInputElement} */ (document.getElementById('tw-need'))?.value.includes('마르는'));
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'tw-need', '가져온 뒤 필요 칸으로 초점');
  await page.fill('#tw-user', '우기에 잎을 말려 파는 마을 사람들');
  assert.match(await page.textContent('#tw-pov-out'), /마을 사람들은 .*필요하다\. 왜냐하면/);
  // 합치기는 두 사람 이상에서
  await page.fill('#tw-idea', '비가 오면 저절로 덮개가 닫히는 바닥 띄운 건조대');
  await page.click(`[data-src="${memb[1]}"]`);
  await page.click('#tw-add');
  assert.match(await page.textContent('.toast'), /두 명 이상/);
  await page.click(`[data-src="${memb[2]}"]`);
  const y0 = await page.evaluate(() => window.scrollY);
  await page.click('#tw-add');
  await page.waitForSelector('.tw-ideas li');
  const y1 = await page.evaluate(() => window.scrollY);
  assert.ok(y0 > 300 && Math.abs(y1 - y0) < 60, `넣어도 화면이 맨 위로 튀지 않음 ${y0} → ${y1}`);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'tw-idea', '다음 아이디어를 바로 쓸 수 있게');
  assert.match(await page.textContent('.tw-count'), /1가지/);
  await page.fill('#tw-idea', '대나무 터널 건조기 지붕을 헌 우산 천으로 바꾸기');
  await page.click('[data-how="twist"]');
  await page.click(`[data-src="${memb[3]}"]`);
  await page.press('#tw-idea', 'Enter');
  await page.waitForSelector('.tw-ideas li:nth-child(2)');
  assert.match(await page.textContent('.tw-ideas li:nth-child(2) .idea-src'), /바꾸기/);
  await page.click('.tw-ideas li:nth-child(1) [data-tw-cond="local"]');
  assert.match(await page.textContent('.tw-count'), /2가지/);
  await page.click('[data-pick="0"]');
  await page.waitForSelector('[data-pick="0"][aria-checked="true"]');
  await page.fill('#tw-why', '전기 없이 저절로 닫히고 마을 재료로 만들 수 있어서');
  await page.fill('#tw-parts', '대나무, 비닐, 페트병, 끈');
  assert.equal(await page.locator('.tw-parts span').count(), 4);
  await page.fill('#tw-step-0', '잎을 선반에 펴 놓는다');
  await page.fill('#tw-step-1', '비가 오면 덮개가 내려온다');
  assert.match(await page.textContent('#tw-lint'), /모둠 스케치로 다시 그려/);
  await page.setInputFiles('#sk-file', { name: 'team.png', mimeType: 'image/png', buffer: Buffer.from(paper, 'base64') });
  await page.waitForSelector('#tw .sk-have img');
  assert.equal(await page.textContent('#tw-pct'), '100%');
  const tw = await page.evaluate(() => JSON.parse(localStorage.getItem('someones-day:v1') || '{}').teamWork);
  assert.equal(tw.ideas.length, 2); assert.equal(tw.pick, 0); assert.equal(tw.sk, true); assert.equal(tw.from.length, 3);
  assert.match(await page.textContent('.tw-sheet'), /모둠 아이디어 2가지.*← 선정/s);
  await shot('7b-teamwork');
  await page.reload();
  await page.waitForSelector('#tw .sk-have img');
  assert.equal(await page.inputValue('#tw-parts'), '대나무, 비닐, 페트병, 끈', '새로고침해도 모둠 활동이 남음');

  if (cls) {
    // 7. 갤러리(서버 모드): 내 문장 올리기 → 서버에 저장 → 교사 화면에 진행이 모임
    await page.click('[data-step="gallery"]');
    await page.waitForSelector('#g-status[data-mode="server"]');
    await page.waitForSelector('.g-card.is-mine'); // 보고서를 만들 때 저절로 올라감
    assert.match(await page.textContent('.g-card.is-mine .g-who'), /익명/);
    assert.equal(await page.locator('[data-act="post"]').count(), 0, '이미 올라가 있어 따로 올릴 필요 없음');
    await shot('8-gallery');
    await page.waitForTimeout(3600); // 진행 요약은 3초씩 모아서 보냄
    await tool('#to-teacher');
    await page.fill('#t-cls', cls);
    await page.fill('#t-key', 'teacher-dev');
    await page.click('.t-login button');
    await page.waitForSelector('.t-hero');
    assert.match(await page.textContent('.t-table'), /30215 김하늘/);
    assert.match(await page.textContent('.t-hero'), /100%|0%/);
    assert.match(await page.textContent('.t-table'), /고침/, '주차 다시 보기 결과');
    assert.match(await page.textContent('.t-table'), /1개\s*스케치/, '개인 아이디어 1가지 + 스케치');
    assert.match(await page.textContent('.t-table'), /2가지 · 선정 · 구체화 3\/3/, '모둠 활동 요약');
    // 반별·문제별 고르기: 로그인할 때 적은 반이 골라져 있고, 전체 반으로 바꾸면 반 칸이 생김
    assert.equal(await page.getAttribute(`[data-t-cls="${cls}"]`, 'aria-pressed'), 'true');
    assert.match(await page.textContent('.t-head'), new RegExp(`${cls}.*반`));
    await page.click('[data-t-cls=""]');
    await page.waitForFunction(() => document.querySelector('.t-table thead th')?.textContent === '반');
    assert.ok(await page.evaluate((c) => [...document.querySelectorAll('.t-table tbody tr')].some((tr) => tr.cells[0].textContent.trim() === c && tr.cells[1].textContent.includes('30215 김하늘')), cls), '전체 반 표에 반과 학생이 함께');
    const myScen = await page.evaluate(() => [...document.querySelectorAll('[data-t-scen]')].find((b) => /[1-9]/.test(b.querySelector('b')?.textContent || '') && b.getAttribute('data-t-scen'))?.getAttribute('data-t-scen'));
    await page.click(`[data-t-scen="${myScen}"]`);
    assert.match(await page.textContent('.t-table'), /30215 김하늘/, '내 문제를 고르면 보임');
    const other = ['LA', 'MN', 'LS', 'UG', 'IN', 'SE', 'SW'].find((c) => c !== myScen);
    await page.click(`[data-t-scen="${other}"]`);
    assert.match(await page.textContent('#teacher'), /고른 반·문제에 해당하는 학생이 없어요/);
    await page.click('[data-t-scen=""]');
    await page.click('#t-hide');
    assert.ok(!(await page.textContent('.t-table')).includes('김하늘'), '이름 가리기');
    await shot('9-teacher');
    await page.reload();
    await page.waitForSelector('.t-hero');
    await browser.close();
    assert.deepEqual(errors, [], '콘솔 오류 없음');
    return;
  }

  // 문제 카드를 바꾸면 이전 문제의 인물이 남지 않고, 돌아오면 그 문제에서 만난 사람으로 이어짐
  await page.click('[data-step="start"]');
  await page.click('.pcard[data-id="mongolia-farm"]');
  await page.waitForSelector('#park-text');
  assert.ok(await page.isDisabled('[data-step="story"]'), '다른 문제로 바꾸면 이전 인물의 스토리북은 닫힘');
  assert.ok(await page.isDisabled('[data-step="roulette"]'), '새 문제도 떠오른 아이디어 전에는 룰렛 잠김');
  await page.click('[data-step="start"]');
  await page.click('.pcard[data-id="laos-dryer"]');
  await page.waitForSelector('[data-step="report"]:not([disabled])');

  // 7. 갤러리(수업 코드 없음 → 이 기기 모드): 모둠 코드 문장 + 내 문장 올리기 + 이모티콘 + 내 문장 고치기
  await page.click('[data-step="gallery"]');
  await page.waitForSelector('#g-status[data-mode="local"]');
  await page.waitForSelector('.g-card');
  await page.waitForSelector('.g-card.is-mine'); // 보고서를 만들 때 이 기기 갤러리에 저절로 올라감
  assert.equal(await page.locator('.g-card').count(), 5, '예시 4명 + 내 문장(내 코드는 중복으로 보이지 않음)');
  assert.match(await page.textContent('.g-card.is-mine .g-who'), /익명/);
  assert.equal(await page.locator('.g-card.is-mine [data-rx]').count(), 0, '내 글에는 이모티콘 버튼이 없음');
  const first = page.locator('.g-card:not(.is-mine)').first();
  await first.locator('[data-rx="feel"]').click();
  await first.locator('[data-rx="idea"]').click();
  await page.waitForSelector('.g-card:not(.is-mine) [data-rx="feel"][aria-pressed="true"]');
  assert.equal((await page.locator('.g-card:not(.is-mine)').first().locator('[data-rx="feel"] b').textContent())?.trim(), '1');
  await page.click('.g-own [data-act="edit"]');
  await page.fill('#ge-nd', '소나기가 와도 잎이 젖지 않고 고르게 마르는 것');
  assert.match(await page.textContent('#ge-prev'), /고르게 마르는 것이 필요하다/);
  await page.click('[data-act="save-edit"]');
  await page.waitForFunction(() => document.querySelector('.g-card.is-mine .g-pov')?.textContent?.includes('고르게 마르는 것'));
  const synced = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('someones-day:v1')); return s.sessions[s.cur].define.need; });
  assert.equal(synced, '소나기가 와도 잎이 젖지 않고 고르게 마르는 것', '고친 문장이 보고서에도 반영');
  await page.waitForTimeout(800); // 반응 저장(모아서 한 번에)
  await shot('8-gallery');

  // 새로고침해도 이어하기(갤러리 반응·내 문장도 유지)
  await page.reload();
  await page.waitForSelector('.g-card.is-mine');
  const view = await page.evaluate(() => JSON.parse(localStorage.getItem('someones-day:v1')).view);
  assert.equal(view, 'gallery');
  assert.equal(await page.locator('.g-card [data-rx][aria-pressed="true"]').count(), 2, '내가 단 이모티콘 2개 유지');

  await browser.close();
  assert.deepEqual(errors, [], '콘솔 오류 없음');
}

test('데스크톱 1280px 전체 흐름(수업 코드 → 서버 갤러리·AI·교사 화면)', () => run({ width: 1280, height: 860 }, 'desk', `E2E-${Date.now().toString(36).toUpperCase()}`));
test('모바일 390px 전체 흐름', () => run({ width: 390, height: 844 }, 'mob'));
test('태블릿 세로 820px 전체 흐름', () => run({ width: 820, height: 1180 }, 'tab'));
