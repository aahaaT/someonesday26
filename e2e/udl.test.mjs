// 보편적 학습 설계 E2E — 낱말 풀이, 말로 입력하기(가짜 음성 인식), 아이디어 스케치·사진 → 보고서
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));
import { SCENARIOS } from '../data/index.js';
import { generateCast } from '../js/core/persona.js';
import { initialState, newSession } from '../js/core/store.js';

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const SHOTS = process.env.SHOTS || '/tmp/shots';
const scen = SCENARIOS[0];
const p = generateCast(scen, 77)[2];
const define = { ...newSession().define, user: '비 오는 날 잎을 걷는 중3 학생', need: '', insight: '시험 중에 소나기가 오면 아무도 잎을 걷지 못하기', tool: 'scamper', ideas: [{ t: '비가 오면 저절로 처마 밑으로 들어가는 채반', g: 'S', c: [] }] };
const state = (view) => ({ ...initialState(), view, student: '30215 김하늘', scenId: scen.id, seed: 77, cur: p.code, park: { [scen.id]: { text: '', none: true, at: 1 } }, sessions: { [p.code]: { ...newSession(), problem: 1, revealed: [true, true, true, true, true, true], define } } });

/** 브라우저 안: 한국어 음성 인식을 흉내 낸다(중간 결과 → 최종 결과 → 끝) */
function fakeSpeech() {
  class Rec {
    start() {
      // @ts-ignore
      window.__recStarted = (window.__recStarted || 0) + 1;
      setTimeout(() => this.onstart?.(), 10);
      const said = /** @type {any} */ (window).__say || '';
      const res = (fin, text) => { const r = [{ transcript: text }]; /** @type {any} */ (r).isFinal = fin; return r; };
      setTimeout(() => this.onresult?.({ results: [res(false, said.slice(0, 4))] }), 40);
      setTimeout(() => this.onresult?.({ results: [res(true, `${said}.`)] }), 90);
      setTimeout(() => this.onend?.(), 120);
    }
    stop() { this.onend?.(); }
    abort() { this.onend?.(); }
  }
  // @ts-ignore
  window.webkitSpeechRecognition = Rec;
  // @ts-ignore
  window.SpeechRecognition = Rec; // 새 크롬은 접두사 없는 이름도 있다
}

async function open(view, vp = { width: 1280, height: 900 }) {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const page = await browser.newPage({ viewport: vp });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(fakeSpeech);
  await page.goto(BASE);
  await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('someones-day:fast', '1'); localStorage.setItem('someones-day:v1', JSON.stringify(s)); }, state(view));
  await page.reload();
  return { browser, page, errors };
}

test('낱말 풀이: 처음 나온 곳에만 밑줄, 누르면 풀이가 뜨고 Esc로 닫힌다', async () => {
  const { browser, page, errors } = await open('problem');
  await page.waitForSelector('#detail');
  await page.waitForSelector('.gloss[data-term="건기"]');
  assert.equal(await page.locator('.gloss[data-term="건기"]').count(), 1, '같은 낱말은 한 번만');
  assert.equal(await page.locator('button .gloss, label .gloss, textarea .gloss, .src .gloss').count(), 0, '단추·입력 칸·출처 안에는 달지 않음');
  assert.equal(await page.locator('.gloss[role="button"][tabindex="0"]').count(), await page.locator('.gloss').count(), '키보드로 갈 수 있는 단추');
  const b = page.locator('.gloss[data-term="고온다습"]');
  await b.click();
  await page.waitForSelector('.gloss-pop');
  assert.match(await page.textContent('.gloss-pop'), /기온이 높고 공기 중에 물기가 많은/);
  assert.equal(await b.getAttribute('aria-expanded'), 'true');
  await page.waitForFunction(() => /고온다습/.test(document.getElementById('live')?.textContent || ''), null, { timeout: 3000 }); // 스크린리더에도 읽어 줌
  await page.screenshot({ path: `${SHOTS}/udl-gloss.png` });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.gloss-pop', { state: 'detached' });
  assert.equal(await b.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-term')), '고온다습', 'Esc 뒤 낱말로 돌아옴');
  // 키보드로 열고, 다른 곳을 누르면 닫힘
  await page.keyboard.press('Enter');
  await page.waitForSelector('.gloss-pop');
  await page.mouse.click(5, 300);
  await page.waitForSelector('.gloss-pop', { state: 'detached' });
  // 휴대폰: 화면 밖으로 넘치지 않음
  await page.setViewportSize({ width: 360, height: 740 });
  await page.locator('.gloss[data-term="우기"]').click();
  const box = /** @type {any} */ (await page.locator('.gloss-pop').boundingBox());
  assert.ok(box.x >= 0 && box.x + box.width <= 360, `풀이 창이 화면 안: ${box.x}, ${box.width}`);
  await page.screenshot({ path: `${SHOTS}/udl-gloss-phone.png` });
  // 학생이 쓴 글이 중심인 보고서에는 달지 않음
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('someones-day:v1') || '{}'); s.view = 'report'; localStorage.setItem('someones-day:v1', JSON.stringify(s)); });
  await page.reload();
  await page.waitForSelector('.report');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.gloss').count(), 0);
  await browser.close();
  assert.deepEqual(errors, []);
});

test('말로 입력하기: 마이크를 누르고 말하면 문제 정의 칸에 적히고 저장된다', async () => {
  const { browser, page, errors } = await open('define');
  await page.waitForSelector('#defform');
  assert.equal(await page.locator('.mic').count(), 3, '문제 정의 세 칸(아이디어 1가지를 이미 내서 아이디어 칸은 닫힘)');
  assert.ok(await page.isDisabled('#idea-text') && await page.isDisabled('#idea-add'), '개인 아이디어는 1가지');
  await page.click('[data-del="0"]');
  await page.waitForSelector('#idea-text:not([disabled])');
  assert.equal(await page.locator('.mic').count(), 4, '지우면 다시 아이디어 칸 + 마이크');
  await page.evaluate(() => { /** @type {any} */ (window).__say = '비가 갑자기 와도 잎이 젖지 않는 것'; });
  await page.click('[data-mic="f-need"]');
  await page.waitForFunction(() => /** @type {HTMLInputElement} */ (document.getElementById('f-need')).value === '비가 갑자기 와도 잎이 젖지 않는 것');
  await page.waitForFunction(() => document.querySelector('[data-mic="f-need"]')?.getAttribute('aria-pressed') === 'false');
  const saved = await page.evaluate((code) => JSON.parse(localStorage.getItem('someones-day:v1') || '{}').sessions[code].define.need, p.code);
  assert.equal(saved, '비가 갑자기 와도 잎이 젖지 않는 것', '마침표는 빼고 저장');
  assert.match(await page.textContent('#pov-out'), /젖지 않는 것이 필요하다/, '문제 정의 문장도 바로 갱신');
  // 이미 쓴 글 뒤에 이어 붙는다
  await page.evaluate(() => { /** @type {any} */ (window).__say = '그물 덮개'; });
  await page.fill('#idea-text', '바람이 통하는');
  await page.click('[data-mic="idea-text"]');
  await page.waitForFunction(() => /** @type {HTMLInputElement} */ (document.getElementById('idea-text')).value === '바람이 통하는 그물 덮개');
  await browser.close();
  assert.deepEqual(errors, []);
});

test('아이디어를 그림으로: 스케치를 그리고, 종이 그림 사진을 올리면 보고서에 들어간다', async () => {
  const { browser, page, errors } = await open('define');
  await page.waitForSelector('#sk-block');
  assert.match(await page.textContent('#sk-block h3'), /꼭 해요/, '개인 스케치는 꼭');
  assert.match(await page.textContent('#lint'), /스케치까지 해야 보고서가 완성돼요/);
  // 스케치 없이 보고서로 가려 하면 한 번은 스케치 칸으로 데려간다
  await page.click('#to-report');
  assert.match(await page.textContent('.toast'), /스케치가 필요해요/);
  assert.ok(await page.isVisible('#defform'), '아직 문제 찾기 화면');
  assert.ok(await page.isHidden('#sk-pad'));
  await page.click('#sk-draw');
  await page.waitForSelector('#sk-canvas', { state: 'visible' });
  const blank = await page.evaluate(() => /** @type {HTMLCanvasElement} */ (document.getElementById('sk-canvas')).toDataURL().length);
  const c = /** @type {any} */ (await page.locator('#sk-canvas').boundingBox());
  const stroke = async (pts) => { await page.mouse.move(c.x + pts[0][0] * c.width, c.y + pts[0][1] * c.height); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(c.x + x * c.width, c.y + y * c.height, { steps: 8 }); await page.mouse.up(); };
  await stroke([[0.1, 0.7], [0.5, 0.3], [0.9, 0.7]]); // 지붕
  await page.click('[data-pen="blue"]');
  await page.click('[data-size="7"]');
  await stroke([[0.2, 0.8], [0.8, 0.8]]); // 채반
  // 다른 칸을 눌러 화면이 다시 그려져도 그리던 그림은 남는다
  await page.click('[data-tool="force"]');
  await page.waitForSelector('#sk-canvas', { state: 'visible' });
  await page.click('#sk-undo');
  await page.click('[data-pen="red"]');
  await stroke([[0.3, 0.2], [0.35, 0.4]]); // 빗줄기
  await page.screenshot({ path: `${SHOTS}/udl-sketch-pad.png`, fullPage: false });
  await page.click('#sk-save');
  await page.waitForSelector('.sk-have img');
  assert.match(await page.textContent('#sk-block h3'), /했어요/);
  assert.ok(!(await page.textContent('#lint')).includes('스케치까지 해야'), '스케치 점검 통과');
  assert.equal(await page.evaluate((code) => JSON.parse(localStorage.getItem('someones-day:v1') || '{}').sessions[code].define.sketch, p.code), true, '세션에도 스케치 표시(교사 화면 요약)');
  const sk = await page.evaluate((code) => JSON.parse(localStorage.getItem(`someones-day:sketch:${code}`) || 'null'), p.code);
  assert.ok(sk?.draw?.startsWith('data:image/png;base64,'));
  assert.ok(sk.draw.length > blank + 500, '빈 칸이 아니라 그린 선이 저장됨');
  assert.ok(await page.isHidden('#sk-pad'), '저장하면 그리기 칸을 닫음');

  // 종이 그림 사진(브라우저에서 만든 PNG를 파일로 올림)
  const png = await page.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 1200; const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')); g.fillStyle = '#f4efe2'; g.fillRect(0, 0, 1600, 1200); g.strokeStyle = '#333'; g.lineWidth = 12; g.strokeRect(200, 200, 1200, 800); return cv.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('#sk-file', { name: 'paper.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.waitForFunction(() => document.querySelectorAll('.sk-have img').length === 2);
  const sk2 = await page.evaluate((code) => JSON.parse(localStorage.getItem(`someones-day:sketch:${code}`) || 'null'), p.code);
  assert.ok(sk2.photo.startsWith('data:image/jpeg;base64,'), '사진은 JPEG로 줄여 저장');
  const dims = await page.evaluate((u) => new Promise((r) => { const im = new Image(); im.onload = () => r([im.width, im.height]); im.src = u; }), sk2.photo);
  assert.deepEqual(dims, [1000, 750], '긴 변 1000픽셀');
  assert.equal(await page.locator('#sk-idea').count(), 0, '아이디어가 1가지라 어떤 아이디어를 그렸는지 고르지 않음');
  await page.fill('#sk-note', '비가 오면 채반이 레일을 따라 처마 밑으로 들어가요');
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${SHOTS}/udl-sketch-saved.png`, fullPage: false });

  // 보고서(문제 정의 세 칸을 다 채워야 갤러리에 올라감)
  await page.fill('#f-need', '비가 갑자기 와도 잎이 젖지 않는 것');
  await page.click('#to-report');
  await page.waitForSelector('.report .sk-figs');
  assert.equal(await page.locator('.report .sk-figs img').count(), 2);
  const alt = await page.getAttribute('.report .sk-figs img >> nth=0', 'alt');
  assert.match(alt || '', /아이디어: 비가 오면 저절로.*레일을 따라/, '그림 설명이 대체 글로');
  await page.locator('.sk-figs').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/udl-report-sketch.png` });
  // 보고서를 열면 갤러리에 문장과 작은 스케치가 함께 올라감
  await page.waitForSelector('#g-auto-top .g-notice', { timeout: 15000 });
  assert.match(await page.textContent('#g-auto-top'), /아이디어 스케치도 문장 옆에 작게 함께 올라갔어요/);
  const thumb = await page.evaluate((code) => JSON.parse(localStorage.getItem(`someones-day:sketch:${code}`) || 'null')?.thumb, p.code);
  assert.ok(thumb?.startsWith('data:image/jpeg;base64,') && thumb.length <= 14000, `작은 그림 ${thumb?.length}자`);
  const tdims = await page.evaluate((u) => new Promise((r) => { const im = new Image(); im.onload = () => r([im.width, im.height]); im.src = u; }), thumb);
  assert.deepEqual(tdims, [240, 150], '직접 그린 스케치(16:10)를 긴 변 240픽셀로');
  await page.click('[data-step="gallery"]');
  await page.waitForSelector('.g-card.is-mine .g-sk');
  assert.match(await page.getAttribute('.g-card.is-mine .g-sk', 'alt') || '', /레일을 따라/, '그림 설명이 대체 글로');
  assert.equal(await page.getAttribute('.g-card.is-mine .g-sk', 'src'), thumb);
  await page.locator('.g-card.is-mine').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/udl-gallery-sketch.png` });
  // 고치기에서 스케치를 빼면 갤러리 카드에서 사라지고, '새 스케치로 바꾸기'도 뜨지 않음
  await page.click('.g-own [data-act="edit"]');
  await page.waitForSelector('#ge-sk');
  assert.ok(await page.isChecked('#ge-sk'));
  await page.uncheck('#ge-sk');
  await page.click('[data-act="save-edit"]');
  await page.waitForFunction(() => !document.querySelector('.g-card.is-mine .g-sk'));
  assert.equal(await page.locator('.g-own [data-act="replace"]').count(), 0);
  assert.equal(await page.evaluate((code) => JSON.parse(localStorage.getItem(`someones-day:sketch:${code}`) || 'null')?.gal, p.code), false, '학생이 뺀 것을 기억');
  // 다시 넣기
  await page.click('.g-own [data-act="edit"]');
  await page.check('#ge-sk');
  await page.click('[data-act="save-edit"]');
  await page.waitForSelector('.g-card.is-mine .g-sk');
  // 사진 지우기 → 스케치만 남음
  await page.click('[data-step="define"]');
  await page.click('[data-sk-del="photo"]');
  await page.waitForFunction(() => document.querySelectorAll('.sk-have img').length === 1);
  await browser.close();
  assert.deepEqual(errors, []);
});
