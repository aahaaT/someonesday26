// @ts-check
/**
 * 그림자극 실루엣 인물 생성기 (순수 함수 → SVG 문자열)
 * 발 위치가 (0,0), 성인 키 ≈ 118. 팔다리는 둥근 선(stroke)으로 그려 포즈 바꾸기가 쉽다.
 */

const DEG = Math.PI / 180;
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const pl = (pts) => pts.map((p) => p.map((n) => +n.toFixed(1)).join(',')).join(' ');
const limb = (pts, w) => `<polyline points="${pl(pts)}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

export const POSES = ['stand', 'walk', 'carry', 'bend', 'sit', 'cook', 'phone', 'think'];
export const HATS = ['none', 'brim', 'fur', 'cap', 'scarf', 'helmet', 'wrap'];
export const ITEMS = ['none', 'basket', 'hoe', 'jerrycan', 'bag', 'phone', 'book', 'broom', 'cup', 'box', 'lantern', 'bucket', 'cane', 'pack'];

/**
 * @typedef {{group?:string, g?:string, hat?:string, item?:string, pose?:string, coat?:boolean, flip?:boolean}} FigureOpts
 */

/** 포즈별 관절 좌표(오른손 끝 좌표도 반환해 소품을 쥐게 한다) */
function joints(pose) {
  const P = {
    stand: { la: [[-12, -89], [-16, -70], [-17, -52]], ra: [[12, -89], [16, -70], [17, -52]], ll: [[-5, -52], [-6, -26], [-7, 0]], rl: [[5, -52], [6, -26], [7, 0]], lean: 0, drop: 0 },
    walk: { la: [[-12, -89], [-5, -70], [3, -56]], ra: [[12, -89], [18, -71], [22, -56]], ll: [[-5, -52], [-12, -27], [-19, 0]], rl: [[5, -52], [9, -26], [15, 0]], lean: 4, drop: 0 },
    carry: { la: [[-12, -89], [-20, -110], [-11, -131]], ra: [[12, -89], [20, -110], [11, -131]], ll: [[-5, -52], [-10, -26], [-14, 0]], rl: [[5, -52], [8, -26], [12, 0]], lean: 0, drop: 0 },
    bend: { la: null, ra: null, ll: [[-5, -52], [-2, -26], [-8, 0]], rl: [[5, -52], [10, -26], [6, 0]], lean: 42, drop: 0 },
    sit: { la: [[-12, -89], [-14, -70], [-2, -60]], ra: [[12, -89], [16, -72], [24, -64]], ll: [[-5, -30], [16, -30], [14, 0]], rl: [[5, -30], [22, -31], [21, 0]], lean: 0, drop: 22 },
    cook: { la: [[-12, -89], [0, -74], [22, -66]], ra: [[12, -89], [22, -76], [36, -70]], ll: [[-5, -30], [16, -30], [14, 0]], rl: [[5, -30], [22, -31], [21, 0]], lean: 18, drop: 22 },
    phone: { la: [[-12, -89], [-16, -70], [-17, -52]], ra: [[12, -89], [20, -73], [10, -98]], ll: [[-5, -52], [-6, -26], [-7, 0]], rl: [[5, -52], [6, -26], [7, 0]], lean: 0, drop: 0 },
    think: { la: [[-12, -89], [-14, -72], [4, -74]], ra: [[12, -89], [14, -76], [4, -100]], ll: [[-5, -52], [-6, -26], [-7, 0]], rl: [[5, -52], [6, -26], [7, 0]], lean: 0, drop: 0 },
  };
  return P[pose] || P.stand;
}

function hatSVG(hat, hx, hy) {
  switch (hat) {
    case 'brim': return `<ellipse cx="${hx}" cy="${hy - 6}" rx="21" ry="4.5"/><path d="M${hx - 10},${hy - 6} Q${hx},${hy - 24} ${hx + 10},${hy - 6}Z"/>`;
    case 'fur': return `<path d="M${hx - 14},${hy + 2} Q${hx - 16},${hy - 20} ${hx},${hy - 21} Q${hx + 16},${hy - 20} ${hx + 14},${hy + 2} L${hx + 15},${hy + 10} L${hx + 9},${hy + 4} L${hx - 9},${hy + 4} L${hx - 15},${hy + 10}Z"/><circle cx="${hx}" cy="${hy - 22}" r="4"/>`;
    case 'cap': return `<path d="M${hx - 12},${hy - 3} Q${hx},${hy - 20} ${hx + 12},${hy - 4} L${hx + 24},${hy - 2} L${hx + 12},${hy + 1}Z"/>`;
    case 'scarf': return `<path d="M${hx - 13},${hy + 3} Q${hx - 15},${hy - 18} ${hx + 1},${hy - 17} Q${hx + 16},${hy - 16} ${hx + 13},${hy + 2} Q${hx + 4},${hy - 6} ${hx - 13},${hy + 3}Z"/><path d="M${hx - 12},${hy} q-8,10 -4,22 q4,-10 8,-14z"/>`;
    case 'helmet': return `<path d="M${hx - 14},${hy + 2} Q${hx - 14},${hy - 19} ${hx},${hy - 19} Q${hx + 14},${hy - 19} ${hx + 14},${hy + 2}Z"/><rect x="${hx - 16}" y="${hy}" width="32" height="3" rx="1.5"/>`;
    case 'wrap': return `<ellipse cx="${hx}" cy="${hy - 7}" rx="14" ry="9"/><ellipse cx="${hx + 2}" cy="${hy - 13}" rx="10" ry="6"/>`;
    default: return '';
  }
}

function itemSVG(item, x, y, accent) {
  switch (item) {
    case 'basket': return `<path d="M${x - 11},${y - 2} h22 l-4,16 h-14z"/><path d="M${x - 9},${y - 2} q9,-12 18,0" fill="none" stroke="currentColor" stroke-width="2"/>`;
    case 'hoe': return `<line x1="${x}" y1="${y - 40}" x2="${x + 2}" y2="${y + 40}" stroke="currentColor" stroke-width="3"/><path d="M${x + 2},${y + 36} l14,6 l-2,4 l-14,-4z"/>`;
    case 'jerrycan': return `<rect x="${x - 9}" y="${y - 4}" width="18" height="22" rx="3" fill="${accent || '#f4c430'}" stroke="currentColor" stroke-width="2"/><rect x="${x - 4}" y="${y - 8}" width="6" height="5" fill="currentColor"/>`;
    case 'bag': return `<path d="M${x - 9},${y + 2} q-3,18 9,20 q12,-2 9,-20 q-9,-6 -18,0z"/><path d="M${x - 3},${y} l3,-6 l3,6" fill="none" stroke="currentColor" stroke-width="2"/>`;
    case 'phone': return `<rect x="${x - 3}" y="${y - 7}" width="7" height="12" rx="1.5"/><rect x="${x - 2}" y="${y - 6}" width="5" height="8" fill="${accent || '#9fe3ff'}"/>`;
    case 'book': return `<rect x="${x - 2}" y="${y - 4}" width="14" height="10" rx="1"/><line x1="${x + 5}" y1="${y - 4}" x2="${x + 5}" y2="${y + 6}" stroke="#fff" stroke-opacity=".5"/>`;
    case 'broom': return `<line x1="${x}" y1="${y - 30}" x2="${x + 6}" y2="${y + 44}" stroke="currentColor" stroke-width="3"/><path d="M${x + 1},${y + 40} l12,0 l4,16 l-20,0z"/>`;
    case 'cup': return `<path d="M${x - 4},${y - 6} h9 l-1.5,11 h-6z"/>`;
    case 'box': return `<rect x="${x - 2}" y="${y - 8}" width="18" height="14" rx="1"/>`;
    case 'lantern': return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 10}" stroke="currentColor" stroke-width="2"/><circle cx="${x}" cy="${y + 16}" r="6" fill="${accent || '#ffd25a'}"/><circle cx="${x}" cy="${y + 16}" r="14" fill="${accent || '#ffd25a'}" opacity=".25"/>`;
    case 'bucket': return `<path d="M${x - 9},${y + 4} h18 l-2,16 h-14z"/><path d="M${x - 9},${y + 4} q9,-12 18,0" fill="none" stroke="currentColor" stroke-width="2"/>`;
    case 'cane': return `<line x1="${x}" y1="${y}" x2="${x + 6}" y2="${y + 52}" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`;
    default: return '';
  }
}

/**
 * @param {FigureOpts} o
 * @returns {string} 발이 (0,0)인 <g> 내용
 */
function figureBody(o = {}) {
  const group = o.group || 'adult';
  const pose = POSES.includes(o.pose || '') ? o.pose : 'stand';
  const J = joints(pose);
  const elder = group === 'elder';
  const lean = (J.lean + (elder && pose !== 'bend' ? 12 : 0)) * DEG;
  const drop = J.drop;
  const w = 8.5;
  const out = [];

  // 상체 좌표 변환: 엉덩이(0,-52+drop)를 중심으로 앞으로 숙이기
  const hipY = -52 + drop;
  const up = (/** @type {number[]} */ [x, y]) => {
    const [rx, ry] = rot(x, y + 52, lean);
    return [rx, ry + hipY];
  };

  // 다리
  out.push(limb(J.ll, w), limb(J.rl, w));
  if (drop) out.push(`<rect x="-9" y="${-30 + 2}" width="22" height="5" rx="2" opacity=".85"/><line x1="-6" y1="-23" x2="-8" y2="0" stroke="currentColor" stroke-width="3"/><line x1="10" y1="-23" x2="12" y2="0" stroke="currentColor" stroke-width="3"/>`);

  // 몸통(+ 치마/긴 외투)
  const torso = [[-13, -92], [13, -92], [10, -50], [-10, -50]].map(up);
  out.push(`<path d="M${pl([torso[0]])} Q${pl([up([0, -96])])} ${pl([torso[1]])} L${pl([torso[2]])} L${pl([torso[3]])}Z"/>`);
  if (o.g === 'f' || o.coat) {
    const len = o.coat ? -16 : -26;
    // 숙인 자세에서는 치마가 몸통만큼 회전하지 않도록 기울기를 줄인다
    const soft = (/** @type {number[]} */ pt) => { const [rx, ry] = rot(pt[0], pt[1] + 52, lean * 0.25); return [rx, ry + hipY]; };
    const sk = [[-10, -54], [10, -54], [17, len], [-15, len]].map((p) => (drop ? up([p[0] + 6, Math.max(p[1], -40)]) : (pose === 'bend' ? soft(p) : up(p))));
    out.push(`<path d="M${pl([sk[0]])} L${pl([sk[1]])} L${pl([sk[2]])} L${pl([sk[3]])}Z"/>`);
  }
  if (o.item === 'pack') {
    const b = [[-20, -90], [-11, -90], [-11, -60], [-20, -62]].map(up);
    out.push(`<path d="M${pl([b[0]])} L${pl([b[1]])} L${pl([b[2]])} L${pl([b[3]])}Z"/>`);
  }

  // 머리
  const [hx, hy] = up([0, -106]);
  const hr = group === 'child' ? 12 : 11;
  out.push(`<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="${hr}"/>`);
  if (o.g === 'f' && (o.hat === 'none' || !o.hat)) {
    const [bx, by] = up([-9, -112]);
    out.push(`<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="5.5"/>`);
  }
  out.push(hatSVG(o.hat || 'none', +hx.toFixed(1), +hy.toFixed(1)));

  // 팔: 숙인 자세는 '세계 좌표 아래쪽'으로 늘어뜨린다
  let la = J.la, ra = J.ra;
  if (!la || !ra) {
    const sL = up([-12, -89]), sR = up([12, -89]);
    la = [sL, [sL[0] + 2, sL[1] + 18], [sL[0] + 6, sL[1] + 36]];
    ra = [sR, [sR[0] + 4, sR[1] + 18], [sR[0] + 10, sR[1] + 34]];
    out.push(limb(la, w - 1), limb(ra, w - 1));
  } else {
    out.push(limb(la.map(up), w - 1), limb(ra.map(up), w - 1));
    ra = ra.map(up);
  }
  // 손에 든 물건
  const hand = ra[2];
  let item = o.item || 'none';
  if (elder && item === 'none' && (pose === 'stand' || pose === 'walk')) item = 'cane';
  if (pose === 'carry' && (item === 'jerrycan' || item === 'basket' || item === 'box' || item === 'bucket')) {
    out.push(itemSVG(item, hx, hy - hr - 18));
  } else if (pose === 'phone' && item === 'none') {
    out.push(itemSVG('phone', hand[0], hand[1]));
  } else if (item !== 'pack') {
    out.push(itemSVG(item, hand[0], hand[1]));
  }
  return out.join('');
}

/**
 * 장면에 배치할 인물 <g>
 * @param {FigureOpts & {x:number, y:number, s?:number, cls?:string}} o
 */
export function figure(o) {
  const base = o.group === 'child' ? 0.74 : o.group === 'teen' ? 0.9 : o.group === 'elder' ? 0.95 : 1;
  const s = (o.s || 1) * base;
  const sx = o.flip ? -s : s;
  return `<g class="${o.cls || 'fig'}" transform="translate(${o.x},${o.y}) scale(${sx},${s})">${figureBody(o)}</g>`;
}
