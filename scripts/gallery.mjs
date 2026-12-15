// 개발용 컴포넌트 갤러리: 모든 포즈·소품·배경을 한 화면에 렌더 → 눈으로 검수
import { writeFileSync } from 'node:fs';
import { renderScene, PROPS, BACKDROPS, WEATHERS, portraitSVG } from '../js/render/scene.js';
import { POSES, HATS } from '../js/render/figure.js';

const pal = { sky: ['#7fc4b8', '#e9f1c9'], far: '#4f8f6f', ground: '#2f5d46', water: '#6aa7b8' };
const cells = [];
for (const bd of Object.keys(BACKDROPS)) {
  for (const w of ['sun', 'rain', 'night']) {
    cells.push([`${bd}/${w}`, renderScene({ scene: 'yard', w, x: 70, pose: 'walk', props: [['rack', 40]] }, { backdrop: bd, palette: pal }, { group: 'adult', g: 'f', hat: 'brim', item: 'basket' }).svg]);
  }
}
for (const sc of ['indoor', 'gerin', 'office', 'field', 'market', 'river', 'school', 'road', 'street']) {
  cells.push([`scene:${sc}`, renderScene({ scene: sc, w: 'cloud', x: 50, pose: 'stand' }, { backdrop: 'hills', palette: pal }, { group: 'elder', g: 'm', hat: 'none', item: 'none' }).svg]);
}
const keys = Object.keys(PROPS);
for (let i = 0; i < keys.length; i += 3) {
  const ks = keys.slice(i, i + 3);
  cells.push([ks.join(', '), renderScene({ scene: 'yard', w: 'sun', x: 92, pose: 'stand', props: ks.map((k, j) => [k, 18 + j * 28]) }, { backdrop: 'savanna', palette: pal }, { group: 'child', g: 'm', hat: 'cap', item: 'none' }).svg]);
}
const poses = POSES.map((p, i) => portraitSVG({ group: ['adult', 'child', 'elder'][i % 3], g: i % 2 ? 'f' : 'm', hat: HATS[i % HATS.length], item: ['basket', 'jerrycan', 'phone', 'none', 'bag', 'book', 'none', 'box'][i] }, { pose: p, bg: '#ffe6a8' }));
const html = `<!doctype html><meta charset="utf-8"><style>body{font:12px sans-serif;margin:8px;background:#ddd}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.c{background:#fff}.c svg{display:block;width:100%;aspect-ratio:4/3}.p{display:flex;gap:6px}.p svg{width:80px;height:140px}</style>
<div class="p">${poses.join('')}</div><div class="g">${cells.map(([t, s]) => `<div class="c">${s}<div>${t}</div></div>`).join('')}</div>`;
writeFileSync(new URL('../dist/gallery.html', import.meta.url), html);
console.log('cells', cells.length, 'weathers', WEATHERS.join(','));
