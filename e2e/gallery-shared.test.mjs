// 공유 갤러리 E2E — Claude 아티팩트 뷰어의 db·user 기능을 브라우저 안의 가짜 구현으로 흉내 내서
// 학생·보기 전용·선생님(소유자) 세 역할의 동작과 "남의 문장은 못 바꾼다" 규칙을 확인한다.
// 실행: npm run test:e2e   (개발 서버를 켠 상태에서, BASE_URL 기본값 http://localhost:5173/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));
import { SCENARIOS } from '../data/index.js';
import { generateCast } from '../js/core/persona.js';
import { initialState, newSession } from '../js/core/store.js';
import { entryFromSession } from '../js/core/gallery.js';

const BASE = process.env.BASE_URL || 'http://localhost:5173/';
const scen = SCENARIOS[0];
const cast = generateCast(scen, 5150);
const me = cast[1], amy = cast[3];
const define = { ...newSession().define, user: '비 오는 날 잎을 걷는 중3 학생', need: '집에 아무도 없어도 잎이 젖지 않는 것', insight: '시험 중에 소나기가 오면 아무도 잎을 걷지 못하기' };
const appState = { ...initialState(), view: 'gallery', student: '지민', scenId: scen.id, seed: 5150, cur: me.code, sessions: { [me.code]: { ...newSession(), problem: 1, revealed: [true, true, true, true, true, true], define } } };
const amyEntry = entryFromSession(scen, amy, { user: '게스트하우스 주인', need: '같은 색으로 잎을 말리는 것', insight: '햇볕이 들쭉날쭉하기' }, 1000);
const seed = {
  [`gallery/amy`]: { v: 1, nick: '에이미', room: '3-1', entries: { [scen.code]: amyEntry } },
  [`reactions/bob`]: { v: 1, r: { [`amy|${scen.code}`]: ['feel'] }, f: { [`amy|${scen.code}`]: { g: '장면이 눈에 그려져요', w: '', m: '만약 비가 밤에 온다면?', at: 500 } } },
};

/** 브라우저 안에서 실행: 서버 규칙(본인 문서만 쓰기, 소유자는 gallery 지우기 가능)을 흉내 낸 db */
function fakeClaude({ cfg, seed, appState }) {
  localStorage.setItem('someones-day:v1', JSON.stringify(appState));
  const docs = new Map(Object.entries(seed));
  const subs = new Map();
  const writes = [];
  const snap = (col) => ({
    docs: [...docs].filter(([p]) => p.split('/')[0] === col && p.split('/').length === 2).map(([p, d]) => ({ id: p.split('/')[1], exists: true, data: () => structuredClone(d) })),
    metadata: { fromCache: false, hasPendingWrites: false },
  });
  const notify = (col) => (subs.get(col) || []).forEach((cb) => cb(snap(col)));
  const allowed = (path) => {
    const [col, id] = path.split('/');
    if (!cfg.canWrite) return false;
    if (id === cfg.uid) return true;
    return cfg.owner && (col === 'gallery' || col === 'reactions');
  };
  const db = {
    collection: (col) => ({ onSnapshot(next) { subs.set(col, [...(subs.get(col) || []), next]); setTimeout(() => next(snap(col)), 30); return () => {}; }, async get() { return snap(col); } }),
    doc: (path) => ({
      async get() { const d = docs.get(path); return { exists: !!d, data: () => structuredClone(d) }; },
      async set(d) { if (!allowed(path)) throw { code: 'invalid_argument', message: 'denied' }; docs.set(path, JSON.parse(JSON.stringify(d))); writes.push(['set', path]); notify(path.split('/')[0]); },
      async delete() { if (!allowed(path)) throw { code: 'invalid_argument', message: 'denied' }; docs.delete(path); writes.push(['delete', path]); notify(path.split('/')[0]); },
    }),
  };
  const user = { id: async () => cfg.uid, can: async () => cfg.canWrite, isOwner: async () => cfg.owner, canEdit: async () => cfg.owner };
  // @ts-ignore
  window.claude = { use: async (name) => (name === 'db' ? db : name === 'user' ? user : null) };
  // @ts-ignore
  window.__fake = { docs, writes, put(path, d) { docs.set(path, d); notify(path.split('/')[0]); }, get: (path) => docs.get(path) };
}

async function open(cfg, state = appState, hash = '#gallery') {
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' })); // Claude 미리보기에는 Firebase 서버가 없다
  await page.addInitScript(fakeClaude, { cfg, seed, appState: state });
  await page.goto(BASE + hash);
  return { browser, page, errors };
}

const get = (page, path) => page.evaluate((p) => window.__fake.get(p), path);

test('학생: 공유 갤러리에 올리고, 친구 문장에 이모티콘을 달고, 내 문장만 고친다', async () => {
  const { browser, page, errors } = await open({ uid: 'stu1', canWrite: true, owner: false });
  await page.waitForSelector('#g-status[data-mode="shared"]');
  await page.waitForSelector('.g-card');
  const amyCard = page.locator('.g-card', { hasText: '에이미' });
  assert.equal((await amyCard.locator('[data-rx="feel"] b').textContent())?.trim(), '1', '다른 친구(bob)가 단 반응');
  assert.equal(await page.locator('.g-mod').count(), 0, '학생에게는 내리기 버튼 없음');

  await page.click('[data-act="post"]');
  await page.waitForSelector('.g-card.is-mine');
  const mine = await get(page, 'gallery/stu1');
  assert.equal(mine.nick, '', '이름을 비우면 익명');
  assert.match(await page.textContent('.g-card.is-mine .g-who'), /익명/);
  assert.match(mine.entries[scen.code].pov, /젖지 않는 것이 필요하다/);

  await amyCard.locator('[data-rx="same"]').click();
  await page.waitForFunction((k) => window.__fake.get('reactions/stu1')?.r?.[k]?.includes('same'), `amy|${scen.code}`);
  assert.equal((await amyCard.locator('[data-rx="same"] b').textContent())?.trim(), '1');
  assert.equal(await amyCard.locator('[data-rx="same"]').getAttribute('aria-pressed'), 'true');

  // 다른 친구가 방금 올린 문장이 실시간으로 나타난다
  await page.evaluate(([code, e]) => window.__fake.put('gallery/zed', { v: 1, nick: '제드', room: '3-2', entries: { [code]: { ...e, at: Date.now() } } }), [scen.code, amyEntry]);
  await page.waitForSelector('.g-card:has-text("제드")');

  // 내 문장 고치기 → 내 문서만 바뀐다
  await page.click('.g-own [data-act="edit"]');
  await page.fill('#ge-i', '기말고사 시간에 소나기가 오면 집에 잎을 걷을 사람이 없기');
  await page.click('[data-act="save-edit"]');
  await page.waitForFunction((code) => window.__fake.get('gallery/stu1').entries[code].i.includes('기말고사'), scen.code);
  assert.deepEqual((await get(page, 'gallery/amy')).entries[scen.code].i, amyEntry.i, '친구 문장은 그대로');
  const writes = await page.evaluate(() => window.__fake.writes.map(([, p]) => p));
  assert.ok(writes.every((p) => p.endsWith('/stu1')), `내 문서에만 썼음: ${writes.join(', ')}`);
  await page.screenshot({ path: '/tmp/shots/gallery-shared-student.png', fullPage: true });
  await browser.close();
  assert.deepEqual(errors, []);
});

test('미리보기(공유 저장소): 보고서를 열면 갤러리에 익명으로 올라가고, 공유 코드 "학번 이름"으로 모둠원이 불러온다', async () => {
  const state = { ...appState, view: 'report', student: '30101 지민' };
  const { browser, page, errors } = await open({ uid: 'stu1', canWrite: true, owner: false }, state, '');
  await page.waitForSelector('#g-auto-top .g-notice', { timeout: 15000 });
  assert.match(await page.textContent('#g-auto-top'), /우리 반 갤러리에 익명으로 올라갔어요/);
  const g = await get(page, 'gallery/stu1');
  assert.equal(g.nick, '');
  assert.match(g.entries[scen.code].pov, /젖지 않는 것이 필요하다/);
  assert.equal(await page.textContent('#short-code'), '30101 지민');
  await page.waitForFunction(() => window.__fake.get('shares/stu1')?.items?.length === 1);
  assert.equal((await get(page, 'shares/stu1')).items[0].code, '30101 지민');
  // 모둠 분석에서 학번만 넣어도 공유 저장소에서 찾아 온다
  await page.click('#to-team');
  await page.waitForSelector('#t-input');
  await page.fill('#t-input', '30101');
  await page.click('#t-add');
  await page.waitForSelector('.tm-card', { timeout: 10000 });
  assert.match(await page.textContent('.t-members'), /30101 지민/);
  await page.waitForSelector('.t-pick-btn', { state: 'attached' });
  await browser.close();
  assert.deepEqual(errors, []);
});

test('보기 전용: 문장을 읽을 수 있지만 올리기·이모티콘 버튼이 없다', async () => {
  const { browser, page, errors } = await open({ uid: 'view1', canWrite: false, owner: false });
  await page.waitForSelector('#g-status[data-mode="readonly"]');
  await page.waitForSelector('.g-card');
  assert.equal(await page.locator('[data-act="post"]').count(), 0);
  assert.equal(await page.locator('button[data-rx]').count(), 0);
  assert.equal(await page.locator('.g-card .rx.static').count(), 1, '반응 수는 보인다');
  await browser.close();
  assert.deepEqual(errors, []);
});

test('선생님(소유자): 알맞지 않은 문장을 두 번 눌러 내린다', async () => {
  const { browser, page, errors } = await open({ uid: 'teacher', canWrite: true, owner: true });
  await page.waitForSelector('.g-card:has-text("에이미")');
  const mod = page.locator('.g-card:has-text("에이미") [data-act="mod"]');
  await mod.click();
  assert.match(await mod.textContent(), /한 번 더/);
  await mod.click();
  await page.waitForFunction(() => !window.__fake.get('gallery/amy'));
  await page.waitForSelector('.g-card:has-text("에이미")', { state: 'detached' });
  await browser.close();
  assert.deepEqual(errors, []);
});

test('친구 피드백: 좋은 점·바라는 점·만약에 틀로 남기고, 쓰는 중에는 목록이 흔들리지 않고, 내 문장에서 받은 피드백을 본다', async () => {
  const { browser, page, errors } = await open({ uid: 'stu1', canWrite: true, owner: false });
  await page.waitForSelector('.g-card:has-text("에이미")');
  const amyCard = page.locator('.g-card', { hasText: '에이미' });
  const key = `amy|${scen.code}`;
  const toggle = amyCard.locator('.g-fb-btn');
  assert.match(await toggle.textContent(), /친구 피드백 1/);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  await toggle.click();
  await page.waitForSelector('.g-card:has-text("에이미") .g-fb-body:not([hidden])');
  assert.match(await amyCard.locator('.g-fb-list').textContent(), /좋은 점.*장면이 눈에 그려져요.*만약에….*밤에 온다면/s);
  // 거친 말은 저장하지 않음
  await amyCard.locator('[data-fbf="g"]').fill('바보 같은 문장');
  await amyCard.locator('button[type="submit"]').click();
  await page.waitForSelector('.toast:has-text("고운 말")');
  // 쓰는 도중에 새 문장이 실시간으로 올라와도 쓰던 글과 커서는 그대로
  await amyCard.locator('[data-fbf="g"]').fill('');
  await amyCard.locator('[data-fbf="g"]').type('이유가 관찰한 장면이라 설득력 있어요');
  await page.evaluate(([code, e]) => window.__fake.put('gallery/zed', { v: 1, nick: '제드', room: '3-2', entries: { [code]: { ...e, at: Date.now() } } }), [scen.code, amyEntry]);
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-fbf')), 'g', '포커스가 그대로');
  assert.equal(await amyCard.locator('[data-fbf="g"]').inputValue(), '이유가 관찰한 장면이라 설득력 있어요');
  assert.equal(await page.locator('.g-card:has-text("제드")').count(), 0, '쓰는 동안은 목록을 다시 그리지 않음');
  await amyCard.locator('[data-fbf="w"]').fill('누가 잎을 걷는지 더 자세히 쓰면 좋겠어요');
  await amyCard.locator('button[type="submit"]').click();
  await page.waitForFunction((k) => window.__fake.get('reactions/stu1')?.f?.[k]?.w?.includes('자세히'), key);
  const doc = await get(page, 'reactions/stu1');
  assert.equal(doc.f[key].g, '이유가 관찰한 장면이라 설득력 있어요');
  assert.deepEqual(doc.r, {}, '반응과 같은 내 문서에 저장');
  await page.waitForSelector('.g-card:has-text("제드")'); // 칸을 벗어나면 미뤄 둔 새 문장이 보임
  assert.match(await amyCard.locator('.g-fb-btn').textContent(), /친구 피드백 2.*내가 남김/);
  assert.equal(await amyCard.locator('.g-fb-item.mine').count(), 1);
  assert.equal(await amyCard.locator('form.g-fb-form').count(), 0, '남긴 뒤에는 칸을 접음');
  await amyCard.locator('[data-fb-edit]').click();
  assert.equal(await amyCard.locator('[data-fbf="w"]').inputValue(), '누가 잎을 걷는지 더 자세히 쓰면 좋겠어요', '고칠 때는 내 피드백이 채워져 있음');
  await amyCard.locator('[data-fbf="m"]').fill('만약 잎이 아니라 고추라면?');
  await amyCard.locator('button[type="submit"]').click();
  await page.waitForFunction((k) => window.__fake.get('reactions/stu1')?.f?.[k]?.m?.includes('고추'), key);
  await page.screenshot({ path: '/tmp/shots/gallery-feedback.png', fullPage: true });

  // 내 문장을 올리면, 친구가 남긴 피드백을 내 카드와 고치기 화면에서 본다
  await page.click('[data-act="post"]');
  await page.waitForSelector('.g-card.is-mine');
  assert.equal(await page.locator('.g-card.is-mine form.g-fb-form').count(), 0, '내 글에는 피드백 칸 없음');
  await page.evaluate((k) => window.__fake.put('reactions/zed', { v: 1, r: {}, f: { [k]: { g: '필요와 이유가 잘 이어져요', w: '', m: '만약 학교에 가 있는 동안이라면?', at: Date.now() } } }), `stu1|${scen.code}`);
  await page.waitForSelector('.g-own .g-fb-mine summary:has-text("받은 친구 피드백 1개")');
  await page.click('.g-own [data-act="edit"]');
  await page.waitForSelector('.g-fb-ref');
  assert.match(await page.textContent('.g-fb-ref'), /필요와 이유가 잘 이어져요/);
  await page.screenshot({ path: '/tmp/shots/gallery-feedback-edit.png', fullPage: false });
  // 내 피드백 지우기
  await page.click('[data-act="cancel-edit"]');
  if (await amyCard.locator('.g-fb-body').isHidden()) await amyCard.locator('.g-fb-btn').click();
  await amyCard.locator('[data-fb-del]').click();
  await page.waitForFunction((k) => !window.__fake.get('reactions/stu1')?.f?.[k], key);
  await browser.close();
  assert.deepEqual(errors, []);
});

test('선생님(소유자): 알맞지 않은 친구 피드백을 두 번 눌러 내린다(반응은 남김)', async () => {
  const { browser, page, errors } = await open({ uid: 'teacher', canWrite: true, owner: true });
  await page.waitForSelector('.g-card:has-text("에이미")');
  await page.locator('.g-card:has-text("에이미") .g-fb-btn').click();
  const mod = page.locator('.g-card:has-text("에이미") [data-fb-mod]');
  await mod.click();
  assert.match(await page.locator('.g-card:has-text("에이미") [data-fb-mod]').textContent(), /한 번 더/);
  await page.locator('.g-card:has-text("에이미") [data-fb-mod]').click();
  await page.waitForFunction(() => Object.keys(window.__fake.get('reactions/bob').f || {}).length === 0);
  assert.deepEqual((await get(page, 'reactions/bob')).r, { [`amy|${scen.code}`]: ['feel'] });
  await browser.close();
  assert.deepEqual(errors, []);
});
