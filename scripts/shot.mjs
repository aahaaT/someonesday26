// 사용: node scripts/shot.mjs <html경로 또는 URL> <out.png> [width] [height] [fullPage]
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));
import { pathToFileURL } from 'node:url';
const [src, out, w = '1280', h = '900', full = '1'] = process.argv.slice(2);
const url = /^https?:/.test(src) ? src : pathToFileURL(src).href;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(400);
await page.screenshot({ path: out, fullPage: full === '1' });
await browser.close();
console.log('saved', out, errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
