// @ts-check
/**
 * 그림자극 장면 렌더러: (배경 지형 × 장소 × 날씨/시간 × 소품 × 인물) → SVG 문자열
 * 데이터(JSON)는 키 이름만 쓰고, 그림은 여기 레지스트리에서 그린다.
 * tests/data.test.mjs 가 데이터에 쓰인 키가 레지스트리에 모두 있는지 검사한다.
 */
import { figure } from './figure.js';

export const W = 400;
export const H = 300;
export const GY = 236; // 지면 높이

let uidSeq = 0;

/** 날씨·시간 → 하늘 그라디언트 [위, 아래] */
const SKY = {
  hot: ['#f5b85c', '#fff0c2'],
  cloud: ['#9eaabb', '#e2e7ee'],
  rain: ['#5f6d82', '#aab6c4'],
  snow: ['#a9b9d8', '#edf1fa'],
  night: ['#252b66', '#5d5c9c'],
  dawn: ['#f09d9a', '#ffe1b5'],
  dusk: ['#5d4a8a', '#f2a06a'],
  fog: ['#c7cfcf', '#eef0ec'],
};
export const WEATHERS = ['sun', ...Object.keys(SKY)];

const tree = {
  palm: (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})"><path d="M-2,0 q-2,-40 4,-70 l3,0 q-4,30 -3,70z"/><path d="M4,-70 q-24,-6 -36,6 q18,-12 36,-3z M4,-70 q24,-8 36,4 q-18,-10 -36,-1z M4,-70 q-10,-18 -30,-18 q18,4 30,20z M4,-70 q12,-20 30,-18 q-18,4 -30,20z"/></g>`,
  round: (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})"><rect x="-3" y="-34" width="6" height="34"/><circle cx="0" cy="-46" r="18"/><circle cx="-13" cy="-38" r="12"/><circle cx="13" cy="-38" r="12"/></g>`,
  banana: (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})"><path d="M-3,0 l1,-52 l4,0 l1,52z"/><path d="M0,-52 q-30,-4 -38,16 q12,-10 38,-12z M0,-52 q28,-8 40,10 q-14,-8 -40,-6z M0,-52 q-6,-26 -22,-34 q10,14 20,34z M0,-52 q10,-26 26,-30 q-12,12 -24,30z"/></g>`,
  pine: (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})"><rect x="-2" y="-14" width="4" height="14"/><path d="M0,-70 l14,26 h-7 l12,22 h-38 l12,-22 h-7z"/></g>`,
  street: (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})"><rect x="-2.5" y="-40" width="5" height="40"/><ellipse cx="0" cy="-54" rx="16" ry="20"/></g>`,
};

/** 원경(먼 배경) */
export const BACKDROPS = {
  hills: (p) => `<path d="M0,150 Q60,105 120,140 T250,128 T400,120 V${GY} H0Z" fill="${p.far}" opacity=".55"/>
    <g fill="${p.far}" opacity=".7"><path d="M286,118 l14,-10 l14,10z M290,118 h20 v8 h-20z M282,126 l18,-12 l18,12z"/></g>
    <path d="M0,190 Q80,150 170,180 T400,165 V${GY} H0Z" fill="${p.far}"/>
    <g fill="${p.far}" filter="brightness(.8)">${tree.palm(40, 196, .8)}${tree.palm(352, 186, .9)}${tree.round(300, 200, .7)}</g>`,
  steppe: (p) => `<path d="M0,170 Q100,140 210,165 T400,150 V${GY} H0Z" fill="${p.far}" opacity=".6"/>
    <g fill="${p.far}">${[30, 70, 330].map((x) => `<path d="M${x - 16},196 q16,-22 32,0z"/><rect x="${x + 6}" y="176" width="3" height="14"/>`).join('')}
    ${[230, 252, 270, 290].map((x, i) => `<rect x="${x}" y="${150 + (i % 2) * 14}" width="18" height="${50 - (i % 2) * 14}"/>`).join('')}</g>
    <path d="M0,205 Q140,186 260,200 T400,196 V${GY} H0Z" fill="${p.far}" opacity=".85"/>
    <g fill="#9aa1b3" opacity=".45">${[37, 77, 337].map((x) => `<ellipse cx="${x + 10}" cy="160" rx="16" ry="9"/><ellipse cx="${x + 22}" cy="140" rx="20" ry="11"/>`).join('')}</g>`,
  savanna: (p) => `<path d="M0,188 Q120,170 230,184 T400,176 V${GY} H0Z" fill="${p.far}" opacity=".6"/>
    <g fill="${p.far}">${tree.banana(40, 214, .9)}${tree.banana(78, 220, .7)}${tree.banana(360, 210, 1)}
    <g transform="translate(300,206)"><rect x="-2" y="-30" width="4" height="30"/><path d="M-34,-30 q34,-18 68,0 q-34,8 -68,0z"/></g></g>
    <path d="M0,214 Q200,200 400,212 V${GY} H0Z" fill="${p.far}" filter="brightness(.85)"/>`,
  floodplain: (p) => `<g fill="${p.far}" opacity=".65">${[20, 60, 110, 300, 350, 385].map((x, i) => tree.round(x, 184, .5 + (i % 3) * .1)).join('')}</g>
    <rect x="0" y="184" width="400" height="6" fill="${p.far}" opacity=".7"/>
    <rect x="0" y="190" width="400" height="30" fill="${p.water}"/>
    <g stroke="#fff" stroke-opacity=".5" stroke-width="1.5">${[40, 150, 260, 330].map((x, i) => `<line x1="${x}" y1="${198 + (i % 2) * 10}" x2="${x + 30}" y2="${198 + (i % 2) * 10}"/>`).join('')}</g>
    <rect x="0" y="220" width="400" height="${GY - 220}" fill="${p.far}" filter="brightness(.8)"/>`,
  city: (p, night) => {
    const b = [[0, 110, 50], [48, 80, 40], [86, 130, 60], [144, 60, 34], [176, 100, 52], [226, 70, 44], [268, 120, 40], [306, 90, 56], [360, 140, 40]];
    return `<g fill="${p.far}">${b.map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${GY - y}"/>`).join('')}</g>
    <g fill="${night ? '#ffd76a' : '#ffffff'}" opacity="${night ? .9 : .35}">${b.map(([x, y, w], i) => Array.from({ length: Math.floor((GY - y - 20) / 18) }, (_, r) => [0, 1, 2].filter((c) => (i + r + c) % (night ? 2 : 3) === 0).map((c) => `<rect x="${x + 6 + c * (w - 12) / 3}" y="${y + 10 + r * 18}" width="${(w - 24) / 3}" height="8"/>`).join('')).join('')).join('')}</g>`;
  },
};

const house = {
  hills: (x) => `<g transform="translate(${x},${GY})"><rect x="-4" y="-40" width="5" height="40"/><rect x="86" y="-40" width="5" height="40"/><rect x="40" y="-40" width="5" height="40"/><rect x="-10" y="-96" width="108" height="58"/><path d="M-22,-94 L44,-140 L110,-94Z"/><rect x="30" y="-80" width="22" height="42" fill="#000" opacity=".25"/><path d="M52,-38 l20,38" stroke="currentColor" stroke-width="4"/></g>`,
  steppe: (x) => `<g transform="translate(${x},${GY})"><path d="M-6,0 V-46 Q46,-92 98,-46 V0Z"/><rect x="38" y="-34" width="18" height="34" fill="#c0392b"/><rect x="62" y="-104" width="5" height="40"/></g>`,
  savanna: (x) => `<g transform="translate(${x},${GY})"><rect x="0" y="-60" width="100" height="60"/><path d="M-12,-56 L50,-86 L112,-56Z" fill="#7d8a96"/><path d="M-12,-56 L50,-86 L112,-56" fill="none" stroke="currentColor" stroke-width="3"/><rect x="40" y="-40" width="20" height="40" fill="#000" opacity=".25"/><rect x="70" y="-44" width="16" height="14" fill="#000" opacity=".25"/></g>`,
  floodplain: (x) => `<g transform="translate(${x},${GY})"><rect x="0" y="-54" width="96" height="54"/><path d="M-14,-50 Q48,-96 110,-50Z"/><rect x="36" y="-38" width="20" height="38" fill="#000" opacity=".25"/></g>`,
  city: (x) => `<g transform="translate(${x},${GY})"><rect x="0" y="-150" width="110" height="150"/>${[0, 1, 2, 3, 4].map((r) => `<rect x="10" y="${-140 + r * 28}" width="40" height="16" fill="#fff" opacity=".22"/><rect x="60" y="${-140 + r * 28}" width="40" height="16" fill="#fff" opacity=".22"/>`).join('')}</g>`,
};

/** 근경(장소) */
export const SCENES = {
  yard: (p, bd) => `<g fill="currentColor">${(house[bd] || house.hills)(18)}</g>`,
  field: (p) => `<g fill="${p.crop || '#3f7a46'}">${[0, 1, 2].map((r) => Array.from({ length: 11 }, (_, i) => `<ellipse cx="${i * 38 + (r % 2) * 18}" cy="${GY + 10 + r * 20}" rx="${12 + r * 3}" ry="${7 + r * 2}"/>`).join('')).join('')}</g>`,
  market: () => `<g fill="currentColor"><path d="M10,150 h110 l-10,26 h-90z"/><rect x="20" y="176" width="4" height="60"/><rect x="106" y="176" width="4" height="60"/><rect x="14" y="204" width="102" height="8"/>
    <path d="M280,150 h110 l-10,26 h-90z"/><rect x="290" y="176" width="4" height="60"/><rect x="376" y="176" width="4" height="60"/><rect x="284" y="204" width="102" height="8"/></g>
    <g fill="#fff" opacity=".35"><path d="M20,150 h12 l-3,26 h-11z M56,150 h12 l-2,26 h-12z M92,150 h12 l-1,26 h-12z M290,150 h12 l-3,26 h-11z M326,150 h12 l-2,26 h-12z M362,150 h12 l-1,26 h-12z"/></g>`,
  river: (p) => `<rect x="0" y="${GY + 6}" width="400" height="${H - GY}" fill="${p.water || '#6aa7b8'}"/><g stroke="#fff" stroke-opacity=".55" stroke-width="2">${[30, 120, 210, 300].map((x, i) => `<line x1="${x}" y1="${GY + 22 + (i % 2) * 18}" x2="${x + 40}" y2="${GY + 22 + (i % 2) * 18}"/>`).join('')}</g>`,
  school: () => `<g fill="currentColor"><rect x="236" y="126" width="160" height="110"/><path d="M226,128 L316,96 L406,128Z"/>${[0, 1, 2, 3].map((c) => `<rect x="${250 + c * 36}" y="146" width="22" height="22" fill="#fff" opacity=".3"/><rect x="${250 + c * 36}" y="186" width="22" height="22" fill="#fff" opacity=".3"/>`).join('')}<rect x="200" y="96" width="3" height="140"/><rect x="203" y="98" width="26" height="16" fill="#d64545"/></g>`,
  road: (p) => `<path d="M170,${GY} L230,${GY} L330,${H} L70,${H}Z" fill="${p.path || '#b07a52'}" opacity=".8"/>`,
  street: () => `<g fill="currentColor"><rect x="0" y="${GY}" width="400" height="10" opacity=".6"/><rect x="350" y="120" width="5" height="116"/><path d="M352,120 q0,-10 -18,-10 h-10 v6 h10 q12,0 12,4z"/><rect x="0" y="96" width="120" height="140"/><rect x="12" y="150" width="96" height="86" fill="#fff" opacity=".18"/><rect x="0" y="120" width="120" height="16" fill="#fff" opacity=".28"/></g>`,
  indoor: (p) => `<rect x="0" y="0" width="400" height="${GY}" fill="${p.wall || '#e7ddcf'}"/><rect x="0" y="${GY}" width="400" height="${H - GY}" fill="${p.floor || '#8b6b4f'}"/><rect x="0" y="${GY - 6}" width="400" height="6" fill="#000" opacity=".12"/>`,
  gerin: (p) => `<rect x="0" y="0" width="400" height="${GY}" fill="${p.wall || '#e9dcc8'}"/><g stroke="#8a5a3a" stroke-width="2" opacity=".55">${Array.from({ length: 22 }, (_, i) => `<line x1="${i * 20 - 40}" y1="${GY}" x2="${i * 20 + 40}" y2="140"/><line x1="${i * 20 + 40}" y1="${GY}" x2="${i * 20 - 40}" y2="140"/>`).join('')}</g><g stroke="#c0392b" stroke-width="5" opacity=".75">${Array.from({ length: 9 }, (_, i) => `<line x1="200" y1="-20" x2="${i * 50}" y2="140"/>`).join('')}</g><rect x="0" y="134" width="400" height="8" fill="#c0392b" opacity=".75"/><rect x="0" y="${GY}" width="400" height="${H - GY}" fill="${p.floor || '#9b6a46'}"/>`,
  office: (p) => `<rect x="0" y="0" width="400" height="${GY}" fill="${p.wall || '#dfe4ea'}"/><rect x="0" y="${GY}" width="400" height="${H - GY}" fill="${p.floor || '#7c8794'}"/><rect x="0" y="22" width="400" height="6" fill="#000" opacity=".08"/>`,
};

const glowCircle = (x, y, r, col, o = 0.35) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" opacity="${o}"/><circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="${col}" opacity="${o + 0.2}"/>`;

/**
 * 소품 레지스트리: (x, ctx) → { svg, glow?, a:[hotspotX,hotspotY] }
 * x는 0~400 좌표. ctx.on=false 면 전등/화면이 꺼진 상태.
 */
export const PROPS = {
  rack: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 34}" y="186" width="4" height="50"/><rect x="${x + 30}" y="186" width="4" height="50"/><rect x="${x - 38}" y="184" width="76" height="5"/><rect x="${x - 38}" y="206" width="76" height="5"/></g><g fill="#5f9e4e">${Array.from({ length: 9 }, (_, i) => `<ellipse cx="${x - 32 + i * 8}" cy="182" rx="4" ry="2.5"/><ellipse cx="${x - 30 + i * 8}" cy="204" rx="4" ry="2.5"/>`).join('')}</g>`, a: [x, 192] }),
  mold: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 26}" y="214" width="52" height="5"/><rect x="${x - 22}" y="219" width="4" height="17"/><rect x="${x + 18}" y="219" width="4" height="17"/></g><g fill="#7d8f52">${Array.from({ length: 7 }, (_, i) => `<ellipse cx="${x - 20 + i * 7}" cy="211" rx="4.5" ry="3"/>`).join('')}</g><g fill="#2b2b2b">${[-16, -6, 3, 12].map((d) => `<circle cx="${x + d}" cy="${210 + (d % 2)}" r="1.6"/>`).join('')}</g>`, a: [x, 210] }),
  basket: (x) => ({ svg: `<path d="M${x - 18},208 h36 l-6,28 h-24z" fill="currentColor"/><g stroke="#fff" stroke-opacity=".3"><line x1="${x - 16}" y1="216" x2="${x + 16}" y2="216"/><line x1="${x - 14}" y1="226" x2="${x + 14}" y2="226"/></g>`, a: [x, 218] }),
  sack: (x) => ({ svg: `<path d="M${x - 16},236 q-6,-30 4,-40 l-4,-6 h32 l-4,6 q10,10 4,40z" fill="currentColor"/><path d="M${x - 16},236 q-6,-30 4,-40 l-4,-6 h32 l-4,6 q10,10 4,40z" fill="#fff" opacity=".12"/>`, a: [x, 210] }),
  shelf: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 40}" y="150" width="4" height="86"/><rect x="${x + 36}" y="150" width="4" height="86"/><rect x="${x - 40}" y="176" width="80" height="4"/><rect x="${x - 40}" y="206" width="80" height="4"/>${[-30, -8, 14].map((d) => `<path d="M${x + d},176 q-2,-16 8,-18 q10,2 8,18z"/><path d="M${x + d},206 q-2,-16 8,-18 q10,2 8,18z"/>`).join('')}</g>`, a: [x, 180] }),
  stove: (x) => ({ svg: `<g fill="currentColor"><path d="M${x - 24},236 v-26 h48 v26z"/><rect x="${x - 6}" y="218" width="12" height="18" fill="#000" opacity=".5"/><path d="M${x - 20},210 q20,-26 40,0z"/></g>`, glow: `<path d="M${x - 4},236 q4,-14 8,0z M${x - 1},236 q3,-10 6,-2z" fill="#ff8a2a"/>${glowCircle(x, 226, 18, '#ff7a1a', 0.3)}`, a: [x, 214] }),
  steamer: (x) => ({ svg: `<g fill="currentColor"><path d="M${x - 24},236 v-22 h48 v22z"/><path d="M${x - 18},214 q-2,-12 18,-12 q20,0 18,12z"/><path d="M${x - 10},202 l10,-30 l10,30z"/></g>`, glow: `<path d="M${x - 4},236 q4,-12 8,0z" fill="#ff8a2a"/>${glowCircle(x, 228, 14, '#ff7a1a', 0.3)}`, a: [x, 196] }),
  smoke: (x) => ({ svg: `<g fill="#8c8c96" opacity=".55"><circle cx="${x}" cy="186" r="9"/><circle cx="${x + 8}" cy="166" r="13"/><circle cx="${x + 2}" cy="140" r="17"/><circle cx="${x + 14}" cy="110" r="22"/><circle cx="${x + 6}" cy="78" r="26"/></g>`, a: [x + 8, 130] }),
  firewood: (x) => ({ svg: `<g fill="currentColor">${[0, 1, 2].map((r) => Array.from({ length: 4 - r }, (_, i) => `<circle cx="${x - 18 + r * 6 + i * 12}" cy="${230 - r * 10}" r="6"/>`).join('')).join('')}</g><g fill="#c49a6c" opacity=".7">${[0, 1, 2].map((r) => Array.from({ length: 4 - r }, (_, i) => `<circle cx="${x - 18 + r * 6 + i * 12}" cy="${230 - r * 10}" r="2.5"/>`).join('')).join('')}</g>`, a: [x, 218] }),
  pot: (x) => ({ svg: `<path d="M${x - 20},210 h40 q0,26 -20,26 q-20,0 -20,-26z M${x - 24},208 h48 v4 h-48z" fill="currentColor"/>`, a: [x, 220] }),
  jerrycan: (x) => ({ svg: `<rect x="${x - 12}" y="206" width="24" height="30" rx="3" fill="#f4c430" stroke="currentColor" stroke-width="3"/><rect x="${x - 4}" y="199" width="8" height="7" fill="currentColor"/><rect x="${x + 18}" y="212" width="20" height="24" rx="3" fill="#f4c430" stroke="currentColor" stroke-width="3"/>`, a: [x + 10, 216] }),
  tank: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 26}" y="160" width="52" height="68" rx="6"/><rect x="${x - 30}" y="228" width="60" height="8"/><rect x="${x + 22}" y="214" width="12" height="4"/></g><g fill="#fff" opacity=".18">${[172, 186, 200, 214].map((y) => `<rect x="${x - 26}" y="${y}" width="52" height="3"/>`).join('')}</g>`, a: [x, 190] }),
  gutter: (x) => ({ svg: `<g fill="currentColor"><path d="M${x - 100},174 h100 l2,8 h-104z"/><rect x="${x - 7}" y="180" width="7" height="44"/><path d="M${x - 9},222 h12 l4,6 h-20z"/></g><g stroke="#8fc3d6" stroke-width="2" opacity=".8"><line x1="${x - 3}" y1="230" x2="${x - 3}" y2="236"/></g>`, a: [x - 40, 176] }),
  bucket: (x) => ({ svg: `<path d="M${x - 12},214 h24 l-3,22 h-18z" fill="currentColor"/><path d="M${x - 12},214 q12,-14 24,0" fill="none" stroke="currentColor" stroke-width="2"/>`, a: [x, 222] }),
  puddle: (x) => ({ svg: `<ellipse cx="${x}" cy="${GY + 14}" rx="44" ry="7" fill="#8fc3d6" opacity=".8"/><ellipse cx="${x + 8}" cy="${GY + 13}" rx="18" ry="2" fill="#fff" opacity=".6"/>`, a: [x, GY + 12] }),
  mosquito: (x) => ({ svg: `<g fill="currentColor">${[[0, 0], [14, -10], [-10, -16], [6, -24]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${180 + dy}" r="1.8"/><ellipse cx="${x + dx - 2}" cy="${178 + dy}" rx="2.5" ry="1.2" opacity=".5"/>`).join('')}</g>`, a: [x, 172] }),
  well: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 30}" y="226" width="60" height="10"/><rect x="${x - 4}" y="176" width="10" height="50"/><path d="M${x + 6},182 l28,-12 l2,5 l-28,12z"/><path d="M${x - 4},196 h-12 v6 h12z"/></g>`, a: [x, 190] }),
  lamp: (x, c) => ({ svg: `<line x1="${x}" y1="0" x2="${x}" y2="46" stroke="currentColor" stroke-width="2"/><path d="M${x - 9},46 h18 l-3,12 h-12z" fill="currentColor"/>`, glow: c.on === false ? '' : glowCircle(x, 64, 34, '#ffd25a', 0.28), a: [x, 56] }),
  light: (x, c) => ({ svg: `<rect x="${x - 40}" y="18" width="80" height="8" rx="2" fill="currentColor"/>`, glow: c.on === false ? '' : `<path d="M${x - 40},26 h80 l40,90 h-160z" fill="#fff4c4" opacity=".35"/>`, a: [x, 26] }),
  solar: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 3}" y="150" width="6" height="86"/></g><g transform="translate(${x},150) rotate(-18)"><rect x="-38" y="-24" width="76" height="30" fill="#25407a" stroke="currentColor" stroke-width="3"/><g stroke="#9fb6e8" stroke-width="1" opacity=".7"><line x1="-19" y1="-24" x2="-19" y2="6"/><line x1="0" y1="-24" x2="0" y2="6"/><line x1="19" y1="-24" x2="19" y2="6"/><line x1="-38" y1="-9" x2="38" y2="-9"/></g></g>`, a: [x, 140] }),
  battery: (x) => ({ svg: `<rect x="${x - 18}" y="206" width="36" height="30" rx="3" fill="currentColor"/><rect x="${x - 8}" y="201" width="6" height="5" fill="currentColor"/><rect x="${x + 2}" y="201" width="6" height="5" fill="currentColor"/><rect x="${x - 13}" y="214" width="26" height="8" rx="1" fill="#2b2b2b"/><rect x="${x - 12}" y="215" width="7" height="6" fill="#e8504f"/>`, a: [x, 216] }),
  charger: (x) => ({ svg: `<rect x="${x - 34}" y="196" width="68" height="10" fill="currentColor"/><rect x="${x - 40}" y="206" width="80" height="30" fill="currentColor"/>${[-24, -8, 8, 24].map((d) => `<rect x="${x + d - 4}" y="184" width="8" height="13" rx="1.5" fill="currentColor"/><rect x="${x + d - 3}" y="186" width="6" height="8" fill="${d > 0 ? '#555' : '#9fe3ff'}"/>`).join('')}`, a: [x, 190] }),
  phone: (x, c) => ({ svg: `<rect x="${x - 16}" y="216" width="32" height="20" fill="currentColor"/><rect x="${x - 6}" y="202" width="12" height="16" rx="2" fill="currentColor"/>`, glow: c.on === false ? '<rect x="' + (x - 4) + '" y="204" width="8" height="11" fill="#333"/>' : `<rect x="${x - 4}" y="204" width="8" height="11" fill="#9fe3ff"/>${glowCircle(x, 210, 14, '#9fe3ff', 0.25)}`, a: [x, 208] }),
  cow: (x) => ({ svg: `<g fill="currentColor"><ellipse cx="${x}" cy="200" rx="34" ry="17"/><rect x="${x - 26}" y="208" width="7" height="28"/><rect x="${x - 12}" y="210" width="7" height="26"/><rect x="${x + 10}" y="210" width="7" height="26"/><rect x="${x + 22}" y="208" width="7" height="28"/><path d="M${x + 28},192 l18,-6 l8,10 l-6,12 l-16,-2z"/><path d="M${x + 40},186 q-4,-14 12,-14 q-10,4 -8,14z M${x + 50},188 q10,-12 20,-4 q-12,0 -16,8z"/></g>`, a: [x, 196] }),
  milk: (x) => ({ svg: `<g fill="#9aa3ad" stroke="currentColor" stroke-width="2.5"><path d="M${x - 22},236 v-24 q0,-6 6,-8 v-6 h8 v6 q6,2 6,8 v24z"/><path d="M${x + 4},236 v-24 q0,-6 6,-8 v-6 h8 v6 q6,2 6,8 v24z"/></g>`, a: [x, 214] }),
  veg: (x) => ({ svg: `<path d="M${x - 30},236 l6,-16 h48 l6,16z" fill="currentColor"/><g fill="#d9483b">${[-20, -10, 0, 10, 20, -15, -5, 5, 15].map((d, i) => `<circle cx="${x + d}" cy="${i < 5 ? 216 : 208}" r="5"/>`).join('')}</g>`, a: [x, 212] }),
  boat: (x) => ({ svg: `<path d="M${x - 50},${GY + 8} q50,22 100,0 l-8,-8 h-84z" fill="currentColor"/><rect x="${x - 2}" y="${GY - 40}" width="3" height="40" fill="currentColor"/>`, a: [x, GY] }),
  plant: (x) => ({ svg: `<path d="M${x - 10},236 l2,-16 h16 l2,16z" fill="#a8603c"/><g fill="#4f9a55"><ellipse cx="${x - 7}" cy="212" rx="7" ry="4" transform="rotate(-30 ${x - 7} 212)"/><ellipse cx="${x + 7}" cy="210" rx="7" ry="4" transform="rotate(30 ${x + 7} 210)"/><ellipse cx="${x}" cy="204" rx="4" ry="8"/></g>`, a: [x, 210] }),
  sprouts: (x, c) => ({ svg: `<rect x="${x - 30}" y="222" width="60" height="14" fill="currentColor"/><g stroke="${c.wilt ? '#8a8a5a' : '#58a85e'}" stroke-width="2" fill="none">${Array.from({ length: 7 }, (_, i) => c.wilt ? `<path d="M${x - 24 + i * 8},222 q2,-8 6,-8"/>` : `<path d="M${x - 24 + i * 8},222 v-10 m0,0 q-5,-3 -6,-7 m6,7 q5,-3 6,-7"/>`).join('')}</g>`, a: [x, 214] }),
  window: (x, c) => ({ svg: `<rect x="${x - 34}" y="56" width="68" height="78" fill="url(#${c.uid}sky)" stroke="currentColor" stroke-width="5"/><line x1="${x}" y1="56" x2="${x}" y2="134" stroke="currentColor" stroke-width="4"/>${c.frost ? `<g stroke="#ffffff" stroke-width="1.6" opacity=".85" fill="none">${[[-24, 70], [10, 90], [-14, 112], [20, 120]].map(([dx, y]) => `<path d="M${x + dx},${y} l6,-6 m-6,6 l6,6 m-6,-6 h10 m-10,0 l-6,-6 m6,6 l-6,6"/>`).join('')}</g><rect x="${x - 34}" y="56" width="68" height="78" fill="#fff" opacity=".35"/>` : ''}`, a: [x, 94] }),
  frost: (x, c) => PROPS.window(x, { ...c, frost: true }),
  heater: (x, c) => ({ svg: `<rect x="${x - 16}" y="196" width="32" height="40" rx="4" fill="currentColor"/>`, glow: c.on === false ? '' : `<g fill="#ff8a3a">${[202, 212, 222].map((y) => `<rect x="${x - 11}" y="${y}" width="22" height="4" rx="2"/>`).join('')}</g>${glowCircle(x, 214, 26, '#ff7a1a', 0.22)}`, a: [x, 212] }),
  ac: (x, c) => ({ svg: `<rect x="${x - 36}" y="40" width="72" height="22" rx="4" fill="currentColor"/>`, glow: c.on === false ? '' : `<g stroke="#8fd3ff" stroke-width="2" fill="none" opacity=".8">${[-20, 0, 20].map((d) => `<path d="M${x + d},66 q-6,10 0,20 q6,10 0,20"/>`).join('')}</g>`, a: [x, 56] }),
  tv: (x, c) => ({ svg: `<rect x="${x - 34}" y="168" width="68" height="42" rx="2" fill="currentColor"/><rect x="${x - 26}" y="210" width="52" height="26" fill="currentColor"/>`, glow: `<circle cx="${x + 28}" cy="206" r="2" fill="#ff3b3b"/>${c.on ? `<rect x="${x - 30}" y="172" width="60" height="34" fill="#7fb8ff" opacity=".7"/>` : ''}`, a: [x, 190] }),
  monitor: (x, c) => ({ svg: `<g fill="currentColor"><rect x="${x - 44}" y="196" width="88" height="5"/><rect x="${x - 40}" y="201" width="4" height="35"/><rect x="${x + 36}" y="201" width="4" height="35"/><rect x="${x - 22}" y="160" width="44" height="30" rx="2"/><rect x="${x - 3}" y="190" width="6" height="6"/></g>`, glow: c.on === false ? '' : `<rect x="${x - 19}" y="163" width="38" height="24" fill="#9fd0ff"/>${glowCircle(x, 176, 22, '#9fd0ff', 0.2)}`, a: [x, 175] }),
  fridge: (x) => ({ svg: `<rect x="${x - 34}" y="120" width="68" height="116" fill="currentColor"/><g fill="#fff" opacity=".28">${[132, 158, 184, 210].map((y) => `<rect x="${x - 28}" y="${y}" width="56" height="16"/>`).join('')}</g>`, glow: `<g stroke="#9fe3ff" stroke-width="2" fill="none" opacity=".8">${[140, 170, 200].map((y) => `<path d="M${x + 36},${y} q8,4 16,0 q8,-4 16,0"/>`).join('')}</g>`, a: [x, 170] }),
  bins: (x) => ({ svg: `${[['#3b78c4', -32], ['#e0b321', 0], ['#4a9a55', 32]].map(([col, d]) => `<path d="M${x + +d - 13},204 h26 l-3,32 h-20z" fill="currentColor"/><rect x="${x + +d - 15}" y="198" width="30" height="7" rx="2" fill="${col}"/>`).join('')}`, a: [x, 212] }),
  bag: (x) => ({ svg: `<path d="M${x - 18},236 q-8,-30 6,-36 l2,-8 l6,6 l6,-6 l2,8 q14,6 6,36z" fill="currentColor"/><path d="M${x + 14},236 q-6,-22 6,-26 l2,-6 l4,4 l4,-4 l2,6 q10,4 4,26z" fill="#eceff2" stroke="currentColor" stroke-width="2"/>`, a: [x, 214] }),
  cups: (x) => ({ svg: `<g fill="#e9eef2" stroke="currentColor" stroke-width="2">${[0, 1, 2, 3, 4].map((i) => `<path d="M${x - 30 + i * 13},236 l-3,-22 h14 l-3,22z"/>`).join('')}<path d="M${x - 10},212 l-3,-20 h14 l-3,20z"/></g>`, a: [x, 210] }),
  bottle: (x) => ({ svg: `<g fill="#bfe3ef" stroke="currentColor" stroke-width="2">${[-12, 4].map((d) => `<path d="M${x + d - 6},236 v-30 q0,-6 4,-8 v-6 h4 v6 q4,2 4,8 v30z"/><rect x="${x + d - 6}" y="214" width="12" height="8" fill="#e8504f"/>`).join('')}</g>`, a: [x, 214] }),
  boxes: (x) => ({ svg: `<g fill="#e9eef2" stroke="currentColor" stroke-width="2"><rect x="${x - 26}" y="216" width="30" height="20" rx="2"/><rect x="${x + 2}" y="218" width="26" height="18" rx="2"/><rect x="${x - 18}" y="198" width="28" height="18" rx="2"/><rect x="${x + 6}" y="202" width="20" height="16" rx="2"/></g>`, a: [x, 210] }),
  truck: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 60}" y="176" width="80" height="48"/><path d="M${x + 20},190 h24 l14,18 v16 h-38z"/><circle cx="${x - 40}" cy="226" r="10"/><circle cx="${x + 36}" cy="226" r="10"/></g><rect x="${x + 26}" y="194" width="16" height="12" fill="#fff" opacity=".3"/>`, a: [x - 20, 196] }),
  scooter: (x) => ({ svg: `<g fill="currentColor"><circle cx="${x - 26}" cy="226" r="10"/><circle cx="${x + 26}" cy="226" r="10"/><path d="M${x - 30},214 h44 l12,-28 h6 l-12,32 h-50z"/><rect x="${x - 34}" y="188" width="26" height="22" rx="2"/></g>`, a: [x - 20, 198] }),
  tumbler: (x) => ({ svg: `<rect x="${x - 7}" y="208" width="14" height="28" rx="3" fill="#4fa3a0" stroke="currentColor" stroke-width="2"/><rect x="${x - 8}" y="204" width="16" height="6" rx="2" fill="currentColor"/>`, a: [x, 218] }),
  coffee: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 40}" y="196" width="80" height="40"/><rect x="${x - 26}" y="150" width="52" height="46" rx="3"/><rect x="${x - 6}" y="196" width="12" height="6"/></g><g fill="#6b4a32">${[-16, -6, 6].map((d) => `<circle cx="${x + d + 46}" cy="230" r="5"/>`).join('')}</g>`, a: [x, 172] }),
  desk: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 30}" y="200" width="60" height="5"/><rect x="${x - 26}" y="205" width="4" height="31"/><rect x="${x + 22}" y="205" width="4" height="31"/></g>`, a: [x, 200] }),
  books: (x) => ({ svg: `<g stroke="currentColor" stroke-width="2"><rect x="${x - 18}" y="226" width="36" height="10" fill="#d8c08a"/><rect x="${x - 15}" y="217" width="30" height="9" fill="#9fb8d8"/><rect x="${x - 17}" y="208" width="34" height="9" fill="#e09a8a"/></g>`, a: [x, 218] }),
  stool: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 14}" y="212" width="28" height="5"/><rect x="${x - 12}" y="217" width="4" height="19"/><rect x="${x + 8}" y="217" width="4" height="19"/></g>`, a: [x, 212] }),
  ger: (x) => ({ svg: `<g fill="currentColor"><path d="M${x - 46},236 V200 Q${x},160 ${x + 46},200 V236Z"/><rect x="${x - 8}" y="208" width="16" height="28" fill="#c0392b"/><rect x="${x + 16}" y="150" width="5" height="30"/></g>`, a: [x, 200] }),
  chicken: (x) => ({ svg: `<g fill="currentColor"><ellipse cx="${x}" cy="226" rx="10" ry="7"/><circle cx="${x + 9}" cy="216" r="4"/><path d="M${x + 12},215 l5,1 l-5,2z M${x - 9},224 l-7,-8 l2,10z"/><line x1="${x - 2}" y1="232" x2="${x - 3}" y2="236" stroke="currentColor" stroke-width="2"/><line x1="${x + 3}" y1="232" x2="${x + 4}" y2="236" stroke="currentColor" stroke-width="2"/></g>`, a: [x, 222] }),
  bicycle: (x) => ({ svg: `<g fill="none" stroke="currentColor" stroke-width="3"><circle cx="${x - 22}" cy="222" r="13"/><circle cx="${x + 22}" cy="222" r="13"/><path d="M${x - 22},222 l14,-22 h20 l10,22 M${x - 8},200 l10,22 l18,-22 M${x + 6},196 h10"/></g>`, a: [x, 210] }),
  cloud: (x) => ({ svg: `<g fill="#4d5566" opacity=".9"><ellipse cx="${x}" cy="52" rx="44" ry="18"/><ellipse cx="${x - 26}" cy="60" rx="26" ry="14"/><ellipse cx="${x + 30}" cy="60" rx="28" ry="14"/></g>`, a: [x, 54] }),
  sign: (x) => ({ svg: `<rect x="${x - 26}" y="110" width="52" height="64" fill="#f6f2e6" stroke="currentColor" stroke-width="3"/><g fill="currentColor" opacity=".55">${[124, 134, 144, 154, 162].map((y, i) => `<rect x="${x - 18}" y="${y}" width="${i % 2 ? 26 : 36}" height="3"/>`).join('')}</g>`, a: [x, 140] }),
  meter: (x) => ({ svg: `<rect x="${x - 16}" y="100" width="32" height="44" rx="3" fill="currentColor"/><circle cx="${x}" cy="118" r="9" fill="#e9eef2"/><line x1="${x}" y1="118" x2="${x + 6}" y2="113" stroke="#d64545" stroke-width="2"/>`, a: [x, 120] }),
  sensor: (x, c) => ({ svg: `<rect x="${x - 10}" y="70" width="20" height="10" rx="2" fill="currentColor"/>`, glow: c.on === false ? '' : glowCircle(x, 82, 22, '#fff4c4', 0.3), a: [x, 76] }),
  fan: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 2}" y="180" width="4" height="52"/><rect x="${x - 14}" y="230" width="28" height="6" rx="3"/><circle cx="${x}" cy="170" r="18" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="${x}" cy="170" r="4"/></g>`, a: [x, 170] }),
  clothes: (x) => ({ svg: `<line x1="${x - 60}" y1="120" x2="${x + 60}" y2="126" stroke="currentColor" stroke-width="2"/><g fill="#d9c2a0" stroke="currentColor" stroke-width="1.5">${[-44, -14, 18].map((d) => `<path d="M${x + d},${122 + (d + 60) / 20} h20 v24 l-4,-3 l-6,4 l-6,-4 l-4,3z"/>`).join('')}</g><g fill="#7fb6d6">${[-36, -4, 28].map((d) => `<circle cx="${x + d}" cy="${152 + (d + 60) / 20}" r="1.6"/>`).join('')}</g>`, a: [x, 136] }),
  kite: (x) => ({ svg: `<path d="M${x},40 l14,18 l-14,20 l-14,-20z" fill="#e8504f" stroke="currentColor" stroke-width="2"/><path d="M${x},78 q-10,30 6,60 q-14,30 -4,60" fill="none" stroke="currentColor" stroke-width="1"/>`, a: [x, 58] }),
  ball: (x) => ({ svg: `<circle cx="${x}" cy="228" r="8" fill="#f2f2f2" stroke="currentColor" stroke-width="2"/>`, a: [x, 228] }),
  drum: (x) => ({ svg: `<path d="M${x - 16},206 h32 l-5,30 h-22z" fill="currentColor"/><ellipse cx="${x}" cy="206" rx="16" ry="5" fill="#d8b98a" stroke="currentColor" stroke-width="2"/>`, a: [x, 214] }),
  khaen: (x) => ({ svg: `<g stroke="currentColor" stroke-width="3">${[-6, -2, 2, 6].map((d, i) => `<line x1="${x + d}" y1="${236 - 70 - i * 4}" x2="${x + d}" y2="236"/>`).join('')}</g><ellipse cx="${x}" cy="206" rx="10" ry="6" fill="currentColor"/>`, a: [x, 196] }),
  fiddle: (x) => ({ svg: `<g fill="currentColor"><path d="M${x - 12},236 h24 l-4,-26 h-16z"/><rect x="${x - 2}" y="140" width="4" height="72"/><path d="M${x - 2},140 q-10,-6 -6,-16 q8,2 10,10z"/></g>`, a: [x, 190] }),
  tree: (x, c) => ({ svg: `<g fill="currentColor">${({ hills: tree.palm, steppe: tree.pine, savanna: tree.banana, floodplain: tree.round, city: tree.street }[c.bd] || tree.round)(x, GY, 1.4)}</g>`, a: [x, 160] }),
  bulb: (x, c) => PROPS.lamp(x, c),
  door: (x) => ({ svg: `<rect x="${x - 20}" y="150" width="40" height="86" fill="currentColor"/><circle cx="${x + 12}" cy="196" r="2.5" fill="#d8b98a"/>`, a: [x, 180] }),
  scale: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 20}" y="222" width="40" height="14" rx="2"/><rect x="${x - 2}" y="196" width="4" height="26"/><path d="M${x - 24},196 h48 l-6,8 h-36z"/></g><rect x="${x - 8}" y="226" width="16" height="6" fill="#9fe3ff"/>`, a: [x, 210] }),
  tuktuk: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 46}" y="160" width="78" height="6" rx="2"/><rect x="${x - 42}" y="166" width="4" height="32"/><rect x="${x + 24}" y="166" width="4" height="32"/><rect x="${x - 48}" y="196" width="84" height="24" rx="3"/><path d="M${x + 36},200 h14 l8,20 h-22z"/><circle cx="${x - 32}" cy="224" r="11"/><circle cx="${x + 22}" cy="224" r="11"/><circle cx="${x + 52}" cy="226" r="9"/></g><rect x="${x - 40}" y="200" width="56" height="8" fill="#e0b321" opacity=".85"/>`, a: [x - 8, 184] }),
  sewing: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 36}" y="204" width="72" height="5"/><rect x="${x - 32}" y="209" width="4" height="27"/><rect x="${x + 28}" y="209" width="4" height="27"/><path d="M${x - 26},204 v-24 h44 v9 h-34 v15z"/><circle cx="${x + 12}" cy="186" r="6"/><rect x="${x - 21}" y="189" width="2" height="12"/></g><rect x="${x - 34}" y="198" width="30" height="6" fill="#d98a8a"/>`, a: [x, 190] }),
  cooler: (x) => ({ svg: `<rect x="${x - 20}" y="208" width="40" height="28" rx="3" fill="#4c8fd6" stroke="currentColor" stroke-width="3"/><rect x="${x - 22}" y="202" width="44" height="8" rx="2" fill="currentColor"/><path d="M${x - 2},214 h4 v6 h6 v4 h-6 v6 h-4 v-6 h-6 v-4 h6z" fill="#fff"/>`, a: [x, 220] }),
  salon: (x) => ({ svg: `<rect x="${x - 22}" y="104" width="44" height="64" rx="6" fill="#cfe6f2" stroke="currentColor" stroke-width="4"/><g fill="currentColor"><rect x="${x - 18}" y="200" width="36" height="8" rx="3"/><rect x="${x - 18}" y="176" width="8" height="26" rx="3"/><rect x="${x - 2}" y="208" width="4" height="22"/><rect x="${x - 14}" y="230" width="28" height="6" rx="3"/></g>`, a: [x, 136] }),
  board: (x) => ({ svg: `<rect x="${x - 62}" y="64" width="124" height="68" rx="3" fill="#2f5d46" stroke="currentColor" stroke-width="5"/><g stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"><line x1="${x - 48}" y1="82" x2="${x - 4}" y2="82"/><line x1="${x - 48}" y1="96" x2="${x + 20}" y2="96"/><line x1="${x - 48}" y1="110" x2="${x - 16}" y2="110"/><path d="M${x + 22},112 l10,-24 l10,24"/></g>`, a: [x, 98] }),
  goal: (x) => ({ svg: `<g stroke="#fff" stroke-opacity=".55" stroke-width="1">${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<line x1="${x - 40 + k * 11.4}" y1="190" x2="${x - 40 + k * 11.4}" y2="236"/>`).join('')}${[0, 1, 2, 3].map((k) => `<line x1="${x - 40}" y1="${200 + k * 11}" x2="${x + 40}" y2="${200 + k * 11}"/>`).join('')}</g><path d="M${x - 42},236 V188 H${x + 42} V236" fill="none" stroke="currentColor" stroke-width="5"/>`, a: [x, 204] }),
  hoop: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 3}" y="112" width="6" height="124"/><rect x="${x - 2}" y="122" width="22" height="4"/></g><rect x="${x + 14}" y="104" width="30" height="24" fill="#fff" stroke="currentColor" stroke-width="3"/><ellipse cx="${x + 34}" cy="134" rx="10" ry="3" fill="none" stroke="#e0782a" stroke-width="3"/><path d="M${x + 25},135 l4,12 M${x + 34},137 v12 M${x + 43},135 l-4,12" stroke="#fff" stroke-opacity=".7"/>`, a: [x + 30, 120] }),
  piano: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 38}" y="170" width="76" height="66" rx="3"/><rect x="${x - 42}" y="196" width="84" height="6"/></g><rect x="${x - 34}" y="190" width="68" height="7" fill="#fff"/><g fill="currentColor">${[0, 1, 3, 4, 5, 7, 8].map((k) => `<rect x="${x - 30 + k * 7.6}" y="190" width="3" height="4"/>`).join('')}</g>`, a: [x, 184] }),
  chess: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 26}" y="206" width="52" height="5"/><rect x="${x - 3}" y="211" width="6" height="25"/><rect x="${x - 14}" y="232" width="28" height="4"/></g><g>${[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${x - 16 + c * 8}" y="${190 + r * 4}" width="8" height="4" fill="${(r + c) % 2 ? '#2b2b2b' : '#f2efe6'}"/>`).join('')).join('')}</g><path d="M${x - 8},190 v-8 h3 v8z M${x + 6},190 v-10 h4 v10z" fill="currentColor"/>`, a: [x, 194] }),
  oven: (x, c) => ({ svg: `<rect x="${x - 26}" y="182" width="52" height="54" rx="4" fill="currentColor"/><rect x="${x - 18}" y="196" width="36" height="26" rx="3" fill="#2b2b2b"/>`, glow: c.on === false ? '' : `<rect x="${x - 16}" y="198" width="32" height="22" rx="2" fill="#ff9a3a" opacity=".85"/>${glowCircle(x, 210, 24, '#ff8a2a', 0.2)}`, a: [x, 208] }),
  studydesk: (x, c) => ({ svg: `<g fill="currentColor"><rect x="${x - 34}" y="200" width="68" height="5"/><rect x="${x - 34}" y="156" width="4" height="44"/><rect x="${x + 30}" y="156" width="4" height="44"/><rect x="${x - 34}" y="156" width="68" height="5"/><rect x="${x - 30}" y="205" width="4" height="31"/><rect x="${x + 26}" y="205" width="4" height="31"/><path d="M${x + 8},200 v-20 l10,-8 h8 v5 h-6 l-8,6 v17z"/></g>`, glow: c.on === false ? '' : `${glowCircle(x + 20, 182, 22, '#fff2b0', 0.35)}`, a: [x, 182] }),
  cones: (x) => ({ svg: `<g fill="#f08a2a" stroke="currentColor" stroke-width="1.5">${[-26, 0, 26].map((d) => `<path d="M${x + d - 8},236 l8,-20 l8,20z"/>`).join('')}</g>`, a: [x, 226] }),
  taps: (x) => ({ svg: `<g fill="currentColor"><rect x="${x - 54}" y="186" width="108" height="6" rx="3"/>${[-36, -12, 12, 36].map((d) => `<path d="M${x + d - 3},192 v8 h8 v4 h-12 v-12z"/>`).join('')}<rect x="${x - 56}" y="214" width="112" height="8" rx="2"/><rect x="${x - 50}" y="222" width="5" height="14"/><rect x="${x + 45}" y="222" width="5" height="14"/></g><g stroke="#8fc3d6" stroke-width="2" opacity=".8"><line x1="${x - 34}" y1="206" x2="${x - 34}" y2="212"/></g>`, a: [x, 198] }),
  gauge: (x) => ({ svg: `<circle cx="${x}" cy="100" r="16" fill="#fff" stroke="currentColor" stroke-width="4"/><line x1="${x}" y1="100" x2="${x + 9}" y2="92" stroke="#d64545" stroke-width="2.5" stroke-linecap="round"/><path d="M${x - 6},112 q6,-10 12,0 q-6,6 -12,0z" fill="#4c8fd6"/>`, a: [x, 100] }),
};

/**
 * 장면 한 장 렌더
 * @param {{scene:string, w?:string, x?:number, pose?:string, item?:string, face?:'l'|'r', props?:Array<Array<any>>, extra?:Array<object>}} page
 * @param {{backdrop:string, palette:any}} scen
 * @param {{group:string, g:string, hat:string, item:string, coat?:boolean}|null} person
 * @param {{hideFigure?:boolean}} [opt]
 */
export function renderScene(page, scen, person, opt = {}) {
  const uid = 's' + (++uidSeq) + '_';
  const p = scen.palette;
  const w = page.w || 'sun';
  const night = w === 'night';
  const sky = SKY[w] || p.sky;
  const indoor = ['indoor', 'gerin', 'office'].includes(page.scene);
  const ctx = { uid, pal: p, bd: scen.backdrop, night };

  const anchors = /** @type {Record<string, [number, number]>} */ ({});
  const propSvg = [];
  const glow = [];
  for (const [key, px, o] of page.props || []) {
    const fn = PROPS[key];
    if (!fn) continue;
    const r = fn(px * 4, { ...ctx, ...(o || {}) });
    propSvg.push(`<g class="prop" data-prop="${key}">${r.svg}</g>`); // 단서 찾기: 물건마다 구역을 나눠 둔다(book.js mountClues)
    if (r.glow) glow.push(r.glow);
    if (!anchors[key]) anchors[key] = r.a;
  }
  const fx = (page.x ?? 50) * 4;
  anchors.person = [fx, GY - 80];
  anchors.sky = [80, 50];

  const celestial = indoor ? '' : night
    ? `<circle cx="330" cy="56" r="16" fill="#f4efd2"/><circle cx="337" cy="51" r="14" fill="${sky[0]}"/><g fill="#fff">${[[40, 30], [90, 70], [150, 24], [210, 60], [270, 30], [380, 90], [120, 110]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3"/>`).join('')}</g>`
    : w === 'sun' || w === 'hot' ? `<circle cx="320" cy="62" r="${w === 'hot' ? 30 : 22}" fill="#fff3b0" opacity=".95"/>`
      : w === 'dawn' || w === 'dusk' ? `<circle cx="${w === 'dawn' ? 90 : 320}" cy="168" r="26" fill="#ffd58a" opacity=".9"/>`
        : `<g fill="#fff" opacity=".55"><ellipse cx="90" cy="60" rx="50" ry="16"/><ellipse cx="300" cy="44" rx="60" ry="18"/></g>`;

  const people = [];
  for (const e of /** @type {any[]} */ (page.extra || [])) {
    people.push(figure({ group: e.group || 'adult', g: e.g, pose: e.pose || 'stand', hat: e.hat, item: e.item, x: (e.x ?? 30) * 4, y: GY, flip: e.face === 'l', cls: 'fig extra' }));
  }
  if (person && !opt.hideFigure) {
    people.push(figure({ ...person, ...(page.item ? { item: page.item } : {}), pose: page.pose || 'stand', x: fx, y: GY, flip: page.face === 'l', cls: 'fig main' }));
  }

  const particles = w === 'rain'
    ? `<g stroke="#dfe8f2" stroke-width="1.6" opacity="${indoor ? 0 : .75}">${Array.from({ length: 46 }, (_, i) => { const x = (i * 53) % 410; const y = (i * 37) % 230; return `<line x1="${x}" y1="${y}" x2="${x - 5}" y2="${y + 14}"/>`; }).join('')}</g>`
    : w === 'snow' ? `<g fill="#fff" opacity="${indoor ? 0 : .9}">${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 61) % 400}" cy="${(i * 43) % 236}" r="${1.2 + (i % 3) * .7}"/>`).join('')}</g>`
      : w === 'fog' ? `<g fill="#fff" opacity=".35"><rect x="0" y="150" width="400" height="22"/><rect x="0" y="190" width="400" height="16"/></g>` : '';

  const shade = night ? `<rect width="400" height="300" fill="#0b0a24" opacity="${indoor ? .38 : .18}"/>` : w === 'rain' ? `<rect width="400" height="300" fill="#2a3a55" opacity=".12"/>` : '';

  const svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" class="scene" style="color:#211c40" preserveAspectRatio="xMidYMid slice">
  <defs><linearGradient id="${uid}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>
  <rect width="400" height="300" fill="url(#${uid}sky)"/>
  ${celestial}
  ${indoor ? '' : (BACKDROPS[scen.backdrop] || BACKDROPS.hills)(p, night)}
  ${indoor ? '' : `<rect x="0" y="${GY}" width="400" height="${H - GY}" fill="${w === 'snow' ? '#eef2f8' : p.ground}"/>`}
  ${(SCENES[page.scene] || SCENES.yard)(p, scen.backdrop)}
  <g fill="currentColor">${propSvg.join('')}</g>
  <g fill="currentColor">${people.join('')}</g>
  ${shade}${glow.join('')}${particles}
</svg>`;
  return { svg, anchors };
}

/** 룰렛·카드용: 인물만 있는 작은 SVG */
export function portraitSVG(person, opts = {}) {
  const bg = opts.bg || 'none';
  return `<svg viewBox="-40 -135 80 140" xmlns="http://www.w3.org/2000/svg" class="portrait" style="color:${opts.color || '#211c40'}" aria-hidden="true">${bg !== 'none' ? `<rect x="-40" y="-135" width="80" height="140" fill="${bg}"/>` : ''}<g fill="currentColor">${figure({ ...person, pose: opts.pose || 'stand', x: 0, y: 0 })}</g></svg>`;
}
