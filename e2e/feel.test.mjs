// 몸으로 느끼기 E2E — 일곱 문제의 체감 장면을 모두 열어 끝까지 해 보고, 근거(출처)가 나오는지 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const SHOTS = process.env.SHOTS || '/tmp/shots';
const IDS = { LA: 'laos-dryer', MN: 'mongolia-farm', LS: 'laos-stove', UG: 'uganda-rain', IN: 'india-energy', SE: 'seoul-energy', SW: 'seoul-waste' };

async function openFeel(page, code) {
  await page.evaluate((id) => {
    localStorage.clear();
    localStorage.setItem('someones-day:fast', '1');
    localStorage.setItem('someones-day:v1', JSON.stringify({ v: 1, castV: 3, view: 'problem', student: '30215 김하늘', scenId: id, seed: 7, park: { [id]: { text: '', none: true, at: 1 } } }));
  }, IDS[code]);
  await page.reload();
  await page.click('#feel-open');
  await page.waitForSelector('.feel-ov');
}

/** 칸 칠하기: 격자 위를 지그재그로 끌어 rows줄을 칠한다(손가락·펜처럼 누른 채로) */
async function paintRows(page, rows) {
  const g = /** @type {any} */ (await page.locator('.pg-grid').boundingBox());
  const cell = g.width / Number(await page.locator('.pg-grid').evaluate((e) => getComputedStyle(e).getPropertyValue('--cols')));
  await page.mouse.move(g.x + 8, g.y + cell / 2 + 4);
  await page.mouse.down();
  for (let r = 0; r < rows; r++) {
    const y = g.y + 4 + cell * (r + 0.5);
    await page.mouse.move(g.x + g.width - 8, y, { steps: 6 });
    if (r + 1 < rows) await page.mouse.move(g.x + 8, y + cell, { steps: 2 });
  }
  await page.mouse.up();
}

async function scrollToEnd(page, mid) {
  for (let k = 0; k < 120; k++) {
    if (await page.locator('.fx-end-card').count()) return;
    await page.evaluate(() => { const b = document.querySelector('.feel-body'); b.scrollTop += 260; b.dispatchEvent(new Event('scroll')); });
    await page.waitForTimeout(25);
    if (k === 6 && mid) await mid();
  }
}

for (const vp of [{ width: 1280, height: 820, tag: 'desk' }, { width: 390, height: 844, tag: 'mob' }]) {
  test(`몸으로 느끼기 일곱 장면 (${vp.tag})`, async () => {
    const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
    try {
      const page = await browser.newPage({ viewport: vp, reducedMotion: 'reduce' });
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
      await page.goto(BASE);
      const shot = (n) => page.screenshot({ path: `${SHOTS}/feel-${vp.tag}-${n}.png` });

      // 스크롤형: 우간다 물통, 몽골 온도계, 서울 쓰레기 블록, 서울 건물 칸
      await openFeel(page, 'UG');
      await scrollToEnd(page, () => shot('UG-mid'));
      assert.match(await page.textContent('#ug-read'), /물통이 비었어요/, '일주일이 되기 전에 바닥');
      await page.click('[data-ug="83"]');
      assert.equal(await page.locator('#ug-houses i.dry').count(), 83);
      assert.match(await page.textContent('.fx-end-card'), /72%/);
      await shot('UG-end');
      await page.click('.fx-end-card [data-feel-x]');

      await openFeel(page, 'MN');
      await scrollToEnd(page, () => shot('MN-mid'));
      assert.equal(await page.textContent('#mn-temp'), '-21°C');
      assert.equal(await page.locator('.fx-look').count(), 5, '온도별 옷차림 룩북 5벌');
      assert.match(await page.textContent('.fx-look.on'), /델/, '울란바토르 1월의 옷차림');
      assert.match(await page.textContent('.fx-end-card'), /Climates to Travel – Seoul/);
      await shot('MN-end');
      await page.click('.fx-end-card [data-feel-x]');

      // 칸 칠하기: 색을 고르고 칸 위를 지나가며 칠한 뒤 실제와 비교
      await openFeel(page, 'SE');
      assert.equal(await page.locator('.pg-grid i').count(), 100);
      assert.ok(await page.isDisabled('#se-check'), '칠하기 전에는 비교 못 함');
      await paintRows(page, 4);
      const bld = Number(await page.textContent('[data-n="bld"]'));
      assert.ok(bld >= 30 && bld <= 40, `네 줄을 칠하면 30~40칸: ${bld}`);
      assert.equal(await page.locator('.pg-grid i.on[data-p="dots"]').count(), bld, '색과 함께 점 무늬로 칠함(색만으로 구분하지 않기)');
      assert.equal(await page.locator('.feel-ov .fx-lead .gloss[data-term="온실가스"]').count(), 1, '몸으로 느껴 보기 창에도 낱말 풀이');
      await page.click('.pg-color.erase');
      await paintRows(page, 1);
      assert.ok(Number(await page.textContent('[data-n="bld"]')) < bld, '지우개로 지움');
      assert.equal(await page.locator('.pg-grid i:not(.on)[data-p]').count(), 0, '지운 칸은 무늬도 지움');
      await shot('SE-paint');
      await page.click('#se-check');
      await page.waitForSelector('.fx-end-card');
      assert.equal(await page.locator('.pg-grid i.ans').count(), 100, '실제 칸 테두리');
      assert.equal(await page.locator('.pg-grid i.ans[data-a="lines"]').count(), 31, '그 밖 칸은 점선 테두리');
      assert.match(await page.textContent('.pg-key'), /건물: 실선 테두리.*그 밖\(수송 등\): 점선 테두리/);
      assert.equal(await page.locator('.pg-bar i[data-p="dots"]').count(), 1, '비교 막대도 무늬');
      await shot('SE-reveal');
      assert.match(await page.textContent('.fx-end-card'), /실제로는 69칸\(68\.8%/);
      await page.click('.fx-end-card [data-feel-x]');

      await openFeel(page, 'SW');
      assert.equal(await page.locator('.pg-grid i').count(), 305, '3,052톤 = 10톤짜리 305칸');
      await paintRows(page, 3);
      await page.click('.pg-color[data-c="vinyl"]');
      await page.locator('.pg-grid').focus(); // 키보드로도 칠하기: 화살표·Space
      for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Space');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Space');
      assert.equal(await page.textContent('[data-n="vinyl"]'), '2');
      assert.equal(await page.locator('.pg-grid i[data-p="lines"]').count(), 2, '폐비닐은 빗금');
      await page.click('#sw-check');
      await page.waitForSelector('.fx-end-card');
      const sw = await page.textContent('.fx-end-card');
      assert.match(sw, /실제 85칸\(850톤\)/);
      assert.match(sw, /실제 41칸\(406톤\)/);
      await shot('SW-end');
      await page.click('.fx-end-card [data-feel-x]');

      // 인도: 랜턴 불빛
      await openFeel(page, 'IN');
      await page.click('#in-go');
      const box = await page.locator('#in-stage').boundingBox();
      await page.mouse.move(box.x + 120, box.y + 120);
      await shot('IN-light');
      await page.locator('input[name="in-q0"][value="1"]').check({ force: true }); // 정답
      await page.locator('input[name="in-q1"][value="0"]').check({ force: true }); // 오답
      const pad = /** @type {any} */ (await page.locator('#in-pad').boundingBox());
      await page.mouse.move(pad.x + 20, pad.y + 30);
      await page.mouse.down();
      for (let k = 1; k < 10; k++) await page.mouse.move(pad.x + 20 + k * 10, pad.y + 30 + (k % 2) * 12);
      await page.mouse.up();
      const ink = await page.locator('#in-pad').evaluate((cv) => { const d = /** @type {HTMLCanvasElement} */ (cv).getContext('2d')?.getImageData(0, 0, cv.width, cv.height).data || []; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
      assert.ok(ink > 20, '연습장에 필기가 남음');
      await shot('IN-light');
      await page.waitForSelector('.fx-end-card', { timeout: 12000 });
      const inEnd = await page.textContent('.fx-end-card');
      assert.match(inEnd, /랜턴이 꺼지기 전까지/, '배터리가 다 되어 꺼진 뒤 채점');
      assert.ok(await page.locator('#in-stage.graded').count(), '다음 날 아침 채점 화면');
      assert.match(inEnd, /4문제 중 2문제를 풀고, 1문제를 맞혔어요/);
      assert.match(inEnd, /정답 25cm²/);
      assert.equal(await page.locator('#in-stage fieldset.ok').count(), 1, '채점: 맞힌 문제 표시');
      assert.match(await page.textContent('fieldset[data-q="1"] .in-mark'), /정답: 25cm²/);
      await shot('IN-end');
      await page.click('.fx-end-card [data-feel-x]');

      // 라오스 화덕: 연기 부채질
      await openFeel(page, 'LS');
      const c = await page.locator('#ls-smoke').boundingBox();
      await page.mouse.move(c.x + 30, c.y + 60);
      await page.mouse.down();
      for (let k = 0; k < 12; k++) await page.mouse.move(c.x + 30 + k * 40, c.y + 60 + (k % 2) * 60);
      await page.mouse.up();
      await shot('LS-fan');
      await page.click('#ls-fan');
      await page.waitForSelector('.fx-end-card', { timeout: 9000 });
      assert.match(await page.textContent('.fx-end-card'), /부채질을/);
      await page.click('.fx-end-card [data-feel-x]');

      // 라오스 건조: 꾹 누르면 내놓고 떼면 들여놓기(Space로도), 2분 뒤 말린 정도 %
      await openFeel(page, 'LA');
      await page.click('#la-hold');
      await page.keyboard.down('Space');
      await page.waitForFunction(() => document.querySelector('#la-yard')?.getAttribute('data-out') === '1');
      await shot('LA-out');
      await page.keyboard.up('Space');
      assert.equal(await page.getAttribute('#la-yard', 'data-out'), '0', '손을 떼면 처마 밑으로');
      await page.waitForSelector('.fx-end-card', { timeout: 20000 });
      assert.match(await page.textContent('.fx-end-card'), /2분 동안 잎을 \d+% 말렸어요/);
      await shot('LA-end');
      await page.click('#la-again');
      await page.waitForSelector('#la-hold:has-text("시작하기")');
      assert.equal(await page.locator('.fx-end-card').count(), 0, '다시 하기');
      await page.waitForTimeout(50);
      await page.click('#la-hold');
      await page.waitForSelector('.fx-end-card', { timeout: 20000 });

      // 끝까지 한 장면은 기록이 남고, '다음'은 떠오른 아이디어 칸으로
      await page.click('[data-feel-go]');
      await page.waitForSelector('#park-box');
      const felt = await page.evaluate(() => JSON.parse(localStorage.getItem('someones-day:v1')).felt);
      assert.ok(felt['laos-dryer'], '몸으로 느끼기 완료 기록');
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
