// Firebase 배포 전에 Cloud Functions 코드를 한 파일로 묶는다: functions/src/index.mjs → functions/lib/index.js
// server/, js/core/, data/ 를 함께 묶고 firebase-* 패키지만 바깥에 둔다(functions/package.json에서 설치).
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let esbuild;
try { esbuild = await import('esbuild'); } catch {
  try { esbuild = await import('/opt/npm-tools/node_modules/esbuild/lib/main.js'); } catch {
    console.error('esbuild가 없어요. 프로젝트 폴더에서 npm install 을 먼저 하세요.');
    process.exit(1);
  }
}
const r = await esbuild.build({
  entryPoints: [resolve(root, 'functions/src/index.mjs')],
  outfile: resolve(root, 'functions/lib/index.js'),
  bundle: true, platform: 'node', format: 'esm', target: 'node22',
  external: ['firebase-functions', 'firebase-functions/*', 'firebase-admin', 'firebase-admin/*'],
  legalComments: 'none', metafile: true, logLevel: 'warning',
});
console.log(`functions/lib/index.js (${Object.keys(r.metafile.inputs).length}개 파일 묶음)`);
