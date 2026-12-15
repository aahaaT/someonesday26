// 체험판(제출용 Demo HTML) E2E — 학번·이름 없이 모든 단계, 예시 학생·모둠·갤러리·교사 화면
// 실행: npm run build:demo 후 dist를 띄운 상태에서(DEMO_URL 기본값 http://localhost:5174/demo.html)
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));

const URL = process.env.DEMO_URL || 'http://localhost:5174/demo.html';
const SHOTS = process.env.SHOTS || '/tmp/shots';
// 체험판을 띄우지 않았으면 건너뛴다(npm run build:demo && node scripts/serve.mjs dist 5174)
const up = await fetch(URL).then((r) => r.ok).catch(() => false);
const skip = up ? false : `체험판이 ${URL}에 없어요: npm run build:demo 후 node scripts/serve.mjs dist 5174`;

test('체험판: 학번·이름 없이 모든 단계에 가고, 예시가 미리 들어 있다', { skip }, async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(URL);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('someones-day:v1', JSON.stringify({ v: 1, castV: 3, view: 'start', student: '수업용 기록' })); localStorage.setItem('someones-day:fast', '1'); });
  await page.reload();
  await page.waitForSelector('.demo-note');
  assert.equal(await page.textContent('.brand .demo-tag'), '체험판');
  assert.equal(await page.inputValue('#sid'), '30215', '예시 학번');
  // 모든 단계 단추가 열려 있다
  await page.waitForSelector('#steps button');
  assert.equal(await page.locator('#steps button[disabled]').count(), 0, '1~7단계 모두 열림');
  await page.screenshot({ path: `${SHOTS}/demo-start.png` });

  // 학번·이름을 지워도 문제를 고를 수 있다
  await page.fill('#sid', '');
  await page.fill('#sname', '');
  assert.equal(await page.locator('#cards.locked').count(), 0);
  await page.click('.pcard[data-id="uganda-rain"]');
  await page.waitForSelector('#detail');
  assert.ok(!(await page.isDisabled('#go-roulette')));
  assert.match(await page.textContent('#park-box'), /바퀴 달린 물통/, '예시 떠오른 아이디어');
  assert.equal(await page.locator('#steps button[disabled]').count(), 0, '문제를 바꿔도 그 문제의 예시 탐험으로 모든 단계');

  // 스토리북: 1장에 찾지 않은 단서 하나
  await page.click('[data-step="story"]');
  await page.waitForSelector('#book');
  assert.match(await page.textContent('.notebook, #book'), /우간다|물|빗물|샘/);
  // 문제 찾기: 문제 정의와 아이디어가 채워져 있음
  await page.click('[data-step="define"]');
  await page.waitForSelector('#defform');
  assert.ok((await page.inputValue('#f-need')).length > 5);
  assert.match(await page.textContent('#pov-out'), /필요하다\. 왜냐하면/);
  assert.equal(await page.locator('.ideas > li').count(), 1, '개인 아이디어 1가지');
  await page.waitForSelector('#sk-block .sk-have img');
  assert.match(await page.textContent('#sk-block h3'), /했어요/, '문제마다 예시 스케치가 있음');
  assert.equal(await page.textContent('#pct'), '100%');
  // 보고서: 이름이 비어 있어도 열리고, 갤러리에 저절로 올라감
  await page.click('[data-step="report"]');
  await page.waitForSelector('.report');
  assert.match(await page.textContent('.rep-head h1'), /체험 학생/);
  assert.equal(await page.locator('.rep-todo').count(), 0, '스케치가 있어 완성된 보고서');
  assert.match(await page.getAttribute('.report .sk-figs img', 'alt') || '', /빗물/, '④ 우간다 예시 스케치');
  await page.waitForSelector('#g-auto-top .g-notice', { timeout: 15000 });
  assert.match(await page.textContent('#g-auto-top'), /이 기기의 갤러리에 익명으로 올라갔어요/);

  // ① 라오스 예시: 미리 그린 아이디어 스케치가 보고서에 있음
  await page.click('[data-step="start"]');
  await page.click('.pcard[data-id="laos-dryer"]');
  await page.click('[data-step="report"]');
  await page.waitForSelector('.report .sk-figs img');
  assert.match(await page.getAttribute('.report .sk-figs img', 'alt') || '', /레일을 따라/);
  await page.locator('.sk-figs').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/demo-report-sketch.png` });

  // 모둠 분석: 예시 모둠원 4명 + 예시 모둠 활동(POV 합의 → 재구성 3가지 → 선정·구체화 → 모둠 스케치)
  await page.click('#to-team');
  await page.waitForSelector('.tm-card');
  assert.ok(await page.locator('.tm-card').count() >= 4);
  await page.waitForSelector('#tw .sk-have img');
  assert.equal(await page.textContent('#tw-pct'), '100%');
  assert.equal(await page.locator('.tw-src img').count(), 2, '예시 모둠원 둘은 개인 스케치가 있음');
  assert.equal(await page.locator('.tw-ideas > li').count(), 3);
  assert.equal(await page.getAttribute('[data-pick="0"]', 'aria-checked'), 'true');
  assert.match(await page.inputValue('#tw-parts'), /페트병/);
  assert.match(await page.textContent('#tw-pov-out'), /라오스 마을 사람들은/);
  await page.locator('#tw').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/demo-teamwork.png`, fullPage: true });

  // 갤러리: 예시 친구 문장·이모티콘·피드백, 내가 피드백도 남길 수 있음
  await page.click('[data-step="gallery"]');
  await page.waitForSelector('.g-card.is-mine');
  assert.ok(await page.locator('.g-card:not(.is-mine)').count() >= 4);
  assert.match(await page.textContent('#g-status'), /체험판/);
  assert.equal(await page.locator('.g-card.is-mine').count(), 2, '우간다·라오스 보고서를 열어 두 문장이 올라감');
  assert.equal(await page.locator('.g-card:not(.is-mine) .g-sk').count(), 2, '예시 친구 둘은 스케치가 붙어 있음');
  assert.equal(await page.locator('.g-card.is-mine .g-sk').count(), 2, '④ 우간다·① 라오스 예시 스케치가 내 문장 옆에');
  assert.match(await page.locator('.g-card.is-mine .g-fb-btn').first().textContent(), /친구 피드백 \d/);
  const other = page.locator('.g-card:not(.is-mine)').first();
  await other.locator('.g-fb-btn').click();
  await other.locator('[data-fbf="g"]').fill('장면을 근거로 써서 좋아요');
  await other.locator('button[type="submit"]').click();
  await page.waitForSelector('.g-card:not(.is-mine) .g-fb-item.mine');
  await page.screenshot({ path: `${SHOTS}/demo-gallery.png`, fullPage: true });

  // 교사 화면: 예시 반 세 개(28명) + 이 기기의 예시 학생, 반별·문제별로 골라 보기
  await page.click('#to-teacher');
  await page.waitForSelector('.t-table');
  assert.equal(await page.locator('.t-table tbody tr').count(), 29);
  assert.match(await page.textContent('.t-head'), /체험판/);
  assert.match(await page.textContent('.t-grid'), /모둠 아이디어 \(창의성 기준\)[\s\S]*2가지 이상/);
  assert.match(await page.textContent('.t-table tbody'), /3가지 · 선정 · 구체화 3\/3/, '예시 학생(김하늘) 기기의 모둠 활동');
  assert.match(await page.textContent('.t-head'), /전체 반.*전체 문제.*학생 29명/);
  assert.equal(await page.locator('.t-table thead th').first().textContent(), '반', '전체 반일 때는 반 칸');
  await page.click('[data-t-cls="3-2"]');
  assert.equal(await page.locator('.t-table tbody tr').count(), 9, '3-2 반: 8명 + 김하늘');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-t-cls')), '3-2', '고른 칩에 포커스가 남음');
  assert.notEqual(await page.locator('.t-table thead th').first().textContent(), '반', '반을 고르면 반 칸은 숨김');
  assert.match(await page.textContent('[data-t-scen="MN"]'), /스마트팜\s*4/);
  assert.match(await page.textContent('[data-t-scen="LA"]'), /건조장치\s*1/, '3-2 반에서 ① 건조장치는 김하늘 1명');
  await page.click('[data-t-scen="SE"]');
  assert.equal(await page.locator('.t-table tbody tr').count(), 4);
  assert.match(await page.textContent('.t-head'), /3-2.*반.*⑥ 건물 에너지.*학생 4명/);
  await page.screenshot({ path: `${SHOTS}/demo-teacher-filter.png`, fullPage: true });
  await page.click('[data-t-scen="IN"]');
  assert.match(await page.textContent('#teacher'), /고른 반·문제에 해당하는 학생이 없어요/);
  await page.click('[data-t-cls=""]');
  assert.equal(await page.locator('.t-table tbody tr').count(), 4, '전체 반의 ⑤ 에너지 빌리지(3-3 반 모둠)');
  await page.click('[data-t-scen=""]');
  assert.equal(await page.locator('#t-clear, #t-out').count(), 0, '체험판에는 지우기·나가기 없음');
  assert.match(await page.textContent('.t-big'), /\d+%/);
  await page.click('#t-hide');
  assert.match(await page.textContent('.t-table tbody'), /학생 1/);
  await page.screenshot({ path: `${SHOTS}/demo-teacher.png`, fullPage: true });

  // 처음 상태로 되돌리기
  await page.click('[data-step="start"]');
  await page.click('#demo-reset');
  await page.click('#do-reset');
  await page.waitForFunction(() => /** @type {HTMLInputElement} */ (document.getElementById('sid'))?.value === '30215');
  // 수업용 기록(someones-day:v1)은 건드리지 않음
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('someones-day:v1') || '{}').student), '수업용 기록');
  await browser.close();
  assert.deepEqual(errors, []);
});

test('체험판 휴대폰: 아래 단계 막대에서 모든 단계로 간다', { skip }, async () => {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.demo-note');
  for (const v of ['roulette', 'story', 'journey', 'define', 'report', 'gallery']) {
    await page.click(`[data-step="${v}"]`);
    await page.waitForFunction((x) => document.querySelector(`[data-step="${x}"]`)?.getAttribute('aria-current') === 'step', v);
  }
  await page.screenshot({ path: `${SHOTS}/demo-phone-gallery.png` });
  await browser.close();
});
