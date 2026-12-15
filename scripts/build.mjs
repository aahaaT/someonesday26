// 빌드: ES 모듈 소스 → 파일 하나짜리 HTML (CSS·JS 인라인)
// - 기본: dist/index.html (서버 없이 동작, Claude 미리보기에도 씀)
// - --api : Firebase 배포용(반 갤러리·교사 화면·AI 켜짐)
// - --demo: 과제 제출용 체험판 dist/demo.html(학번·이름 없이 모든 단계, 예시 학생·예시 반 기록이 미리 들어 있음)
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';

// esbuild: 프로젝트에 설치돼 있으면 그것을, 없으면 이 개발 환경의 전역 설치본을 쓴다
const esbuild = await import('esbuild').catch(() => import('/opt/npm-tools/node_modules/esbuild/lib/main.js'));
const t0 = Date.now();
const result = await esbuild.build({
  entryPoints: ['js/main.js'],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  charset: 'utf8',
  legalComments: 'none',
  minify: process.argv.includes('--minify'),
  write: false,
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('css/style.css', 'utf8');
let html = readFileSync('index.html', 'utf8');
html = html
  .replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="js/main.js"></script>', () => `<script>\n${js}\n</script>`);
if (html.includes('src="js/main.js"') || html.includes('href="css/style.css"')) throw new Error('인라인 치환 실패');
// Firebase 배포용 빌드(--api)에서는 '이 주소에 /api 서버가 있다'는 표시를 넣는다. 제출용 Demo HTML에는 넣지 않는다.
if (process.argv.includes('--api')) html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="sd-api" content="/api">');
const demo = process.argv.includes('--demo');
if (demo) html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="sd-demo" content="1">').replace(/<title>(.*?)<\/title>/, '<title>$1 (체험판)</title>');
const out = demo ? 'dist/demo.html' : 'dist/index.html';
mkdirSync('dist', { recursive: true });
writeFileSync(out, html);
console.log(`${out} ${(statSync(out).size / 1024).toFixed(0)} KB, ${Date.now() - t0} ms`);
