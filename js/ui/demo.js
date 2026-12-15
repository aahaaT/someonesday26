// @ts-check
/** 체험판 화면 손질: 머리의 '체험판' 표시, 초기화 안내 문구, 예시 아이디어 스케치(문제마다 한 장 + 모둠 스케치) */
import { SCENARIOS } from '../../data/index.js';
import { demoPersona } from '../core/demo.js';
import { saveSketch, TEAM_SKETCH } from './sketch.js';
import { okThumb, LIMITS } from '../core/gallery.js';

export function markDemo() {
  const b = document.querySelector('.brand b');
  if (b && !b.querySelector('.demo-tag')) b.insertAdjacentHTML('beforeend', '<i class="demo-tag">체험판</i>');
  const t = document.getElementById('confirm-title');
  if (t) t.textContent = '체험판 처음 상태로 되돌릴까요?';
  const msg = t?.nextElementSibling;
  if (msg) msg.textContent = '직접 바꾼 내용은 지워지고, 예시 학생(30215 김하늘)이 일곱 문제를 탐험한 처음 상태로 돌아가요.';
  const go = document.getElementById('do-reset');
  if (go) go.textContent = '처음 상태로 되돌리기';
  const r = document.getElementById('reset');
  if (r) r.textContent = '체험판 처음 상태로 되돌리기';
}

/** 손으로 그린 듯 조금씩 흔들리는 선과 글씨를 그리는 도구(800×500 흰 바탕) */
function pen(seed0) {
  const c = document.createElement('canvas');
  c.width = 800; c.height = 500;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  let seed = seed0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2.2;
  const line = (pts, color = '#221d45', w = 3) => {
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x + rnd(), y + rnd()) : g.moveTo(x + rnd(), y + rnd())));
    g.stroke();
  };
  const label = (text, x, y, color = '#221d45', size = 22) => { g.fillStyle = color; g.font = `600 ${size}px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif`; g.fillText(text, x, y); };
  const circle = (x, y, r, color = '#221d45', w = 3) => { g.beginPath(); g.arc(x + rnd(), y + rnd(), r, 0, Math.PI * 2); g.strokeStyle = color; g.lineWidth = w; g.stroke(); };
  const arrow = (x1, y1, x2, y2, color = '#d23a3a', w = 4) => {
    line([[x1, y1], [x2, y2]], color, w);
    const a = Math.atan2(y2 - y1, x2 - x1), h = 16;
    line([[x2 - h * Math.cos(a - 0.5), y2 - h * Math.sin(a - 0.5)], [x2, y2], [x2 - h * Math.cos(a + 0.5), y2 - h * Math.sin(a + 0.5)]], color, w);
  };
  const box = (x, y, w, h, color = '#221d45', lw = 4) => line([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], color, lw);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 800, 500);
  return { c, g, line, label, circle, arrow, box, url: () => c.toDataURL('image/png') };
}

/** ① 라오스: 비가 오면 레일을 따라 처마 밑으로 밀어 넣는 바퀴 달린 채반 */
function drawLaos() {
  const { g, line, label, circle, url } = pen(7);
  line([[40, 430], [40, 220], [250, 220], [250, 430]]);
  line([[20, 225], [145, 130], [330, 205]], '#221d45', 4);
  label('처마', 150, 120);
  line([[60, 430], [760, 430]], '#2f6fd0', 4);
  line([[60, 440], [760, 440]], '#2f6fd0', 4);
  label('레일', 690, 475, '#2f6fd0');
  const rack = (x, dashed) => {
    g.setLineDash(dashed ? [10, 8] : []);
    line([[x, 370], [x + 170, 370]], '#221d45', 4);
    line([[x + 10, 370], [x + 10, 420]]); line([[x + 160, 370], [x + 160, 420]]);
    for (let k = 0; k < 6; k++) line([[x + 18 + k * 26, 362], [x + 30 + k * 26, 356]], '#3d9a4a', 4);
    g.setLineDash([]);
    for (const wx of [x + 10, x + 160]) circle(wx, 426, 9);
  };
  rack(500, false);
  rack(60, true);
  label('채반(바퀴)', 520, 345);
  label('잎', 610, 318, '#3d9a4a');
  circle(700, 80, 32, '#e08a12', 4);
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; line([[700 + Math.cos(a) * 42, 80 + Math.sin(a) * 42], [700 + Math.cos(a) * 56, 80 + Math.sin(a) * 56]], '#e08a12', 3); }
  for (let k = 0; k < 6; k++) line([[430 + k * 32, 150 + (k % 2) * 18], [420 + k * 32, 182 + (k % 2) * 18]], '#d23a3a', 3);
  label('소나기!', 440, 132, '#d23a3a');
  line([[480, 300], [270, 300]], '#d23a3a', 4);
  line([[290, 284], [268, 300], [290, 316]], '#d23a3a', 4);
  label('비가 오면 밀어서 쏙', 290, 282, '#d23a3a');
  return { draw: url(), note: '해가 나면 레일을 따라 밖으로, 소나기가 오면 한 번에 처마 밑으로 밀어 넣어요' };
}

/** ② 몽골: 물탱크가 낮의 열을 모아 밤에 흙을 데우는 이중벽 새싹 상자 */
function drawMongolia() {
  const { line, label, circle, arrow, box, url } = pen(11);
  box(150, 170, 420, 250); box(180, 200, 360, 190, '#2f6fd0', 3);
  label('이중벽(안쪽에 물탱크)', 190, 160, '#2f6fd0');
  for (let k = 0; k < 6; k++) { const x = 220 + k * 52; line([[x, 330], [x, 300]], '#3d9a4a', 4); line([[x, 305], [x - 12, 292]], '#3d9a4a', 3); line([[x, 305], [x + 12, 292]], '#3d9a4a', 3); }
  line([[190, 335], [530, 335]], '#8a5a3a', 6); label('흙', 545, 345, '#8a5a3a');
  label('새싹', 300, 285, '#3d9a4a');
  circle(690, 90, 34, '#e08a12', 4); label('낮: 햇볕으로 물이 데워져요', 470, 50, '#e08a12', 20);
  arrow(660, 120, 575, 190, '#e08a12', 4);
  label('밤: 데워진 물이 흙을 따뜻하게', 180, 460, '#d23a3a', 20);
  arrow(360, 440, 360, 395, '#d23a3a', 3);
  return { draw: url(), note: '낮에 데워진 물탱크가 상자 벽을 감싸서 밤에도 흙이 얼지 않아요' };
}

/** ③ 라오스 화덕: 흙과 벽돌로 불길을 굴뚝으로 모으는 로켓 화덕 */
function drawStove() {
  const { line, label, arrow, url } = pen(13);
  line([[120, 420], [470, 420], [470, 150], [400, 150], [400, 350], [120, 350], [120, 420]], '#8a5a3a', 5);
  label('벽돌·흙', 200, 455, '#8a5a3a');
  label('땔감 넣는 곳', 20, 360); arrow(40, 385, 150, 385, '#221d45', 3);
  for (let k = 0; k < 3; k++) line([[160 + k * 22, 400], [240 + k * 22, 380]], '#8a5a3a', 6);
  for (let k = 0; k < 4; k++) line([[420 + k * 12, 340], [415 + k * 12, 300], [425 + k * 12, 260]], '#e08a12', 4);
  arrow(435, 250, 435, 175, '#d23a3a', 4); label('불길이 위로 모여요', 490, 220, '#d23a3a', 20);
  line([[360, 140], [510, 140], [495, 90], [375, 90], [360, 140]], '#221d45', 4); label('냄비', 410, 80);
  line([[500, 420], [500, 350]], '#2f6fd0', 3); line([[492, 350], [508, 350]], '#2f6fd0', 3); line([[492, 420], [508, 420]], '#2f6fd0', 3); label('허리 높이 받침', 515, 395, '#2f6fd0', 18);
  return { draw: url(), note: '땔감은 옆으로 넣고, 불길은 L자 통로를 지나 냄비 바닥으로만 모여요' };
}

/** ④ 우간다: 지붕 홈통 → 첫 빗물 버리는 통 → 뚜껑 있는 물탱크 */
function drawRain() {
  const { line, label, circle, arrow, box, url } = pen(17);
  line([[40, 180], [200, 90], [360, 180]], '#221d45', 5); line([[60, 180], [60, 430], [340, 430], [340, 180]]);
  line([[350, 185], [420, 185], [420, 200], [350, 200]], '#2f6fd0', 4); label('홈통', 360, 230, '#2f6fd0');
  line([[420, 192], [470, 192], [470, 380]], '#2f6fd0', 5);
  box(445, 250, 50, 130, '#e08a12', 3); label('첫 빗물 버리는 통', 375, 432, '#e08a12', 18);
  line([[470, 220], [560, 220]], '#2f6fd0', 5);
  box(560, 200, 180, 230, '#221d45', 5); line([[550, 200], [750, 200]], '#221d45', 7); label('뚜껑', 620, 190);
  label('물탱크', 605, 320); line([[740, 400], [780, 400], [780, 420]], '#221d45', 4); label('수도꼭지', 680, 470, '#221d45', 18);
  for (let k = 0; k < 5; k++) line([[90 + k * 50, 40], [80 + k * 50, 70]], '#2f6fd0', 3);
  arrow(520, 120, 470, 175, '#d23a3a', 3); label('먼지 섞인 첫 빗물은 따로', 470, 105, '#d23a3a', 18);
  circle(470, 392, 6, '#e08a12', 3);
  return { draw: url(), note: '지붕에 떨어진 첫 빗물은 작은 통으로 버리고, 깨끗한 물만 뚜껑 있는 탱크에 모아요' };
}

/** ⑤ 인도: 페달을 밟으면 공부방 조명을 충전하는 마을 공부방 */
function drawPedal() {
  const { line, label, circle, arrow, box, url } = pen(19);
  circle(200, 360, 80, '#221d45', 5); circle(200, 360, 10);
  for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; line([[200, 360], [200 + Math.cos(a) * 78, 360 + Math.sin(a) * 78]], '#221d45', 2); }
  line([[200, 360], [250, 410]], '#221d45', 5); line([[230, 410], [270, 410]], '#221d45', 6); label('페달', 255, 445);
  label('헌 자전거 바퀴', 120, 255); box(330, 330, 90, 60, '#2f6fd0', 4); label('발전기', 330, 320, '#2f6fd0');
  line([[280, 350], [330, 350]], '#2f6fd0', 3);
  line([[420, 360], [520, 360]], '#e08a12', 3); box(520, 330, 90, 60, '#3d9a4a', 4); label('배터리', 525, 420, '#3d9a4a');
  line([[610, 360], [680, 360], [680, 160]], '#e08a12', 3);
  line([[640, 160], [720, 160], [700, 120], [660, 120], [640, 160]], '#221d45', 4); label('공부방 조명', 600, 100);
  for (let k = 0; k < 4; k++) line([[650 + k * 20, 175], [640 + k * 25, 215]], '#e08a12', 3);
  arrow(380, 250, 560, 250, '#d23a3a', 4); label('밟은 만큼 충전', 400, 235, '#d23a3a', 20);
  return { draw: url(), note: '친구들이 돌아가며 페달을 밟으면 배터리가 차고, 밤에 공부방 조명을 켜요' };
}

/** ⑥ 서울 에너지: 빈 교실이면 부저가 울리고 LED가 깜빡이는 장치 */
function drawClass() {
  const { line, label, circle, arrow, box, url } = pen(23);
  box(60, 80, 680, 360, '#221d45', 4); label('빈 교실', 80, 120);
  for (let k = 0; k < 3; k++) box(140 + k * 160, 300, 110, 50, '#8a5a3a', 3);
  box(560, 100, 150, 90, '#2f6fd0', 4); label('감지 장치', 575, 215, '#2f6fd0', 20);
  circle(600, 145, 16, '#2f6fd0', 3); label('사람 감지', 470, 130, '#2f6fd0', 16);
  circle(660, 135, 10, '#d23a3a', 4); label('LED', 680, 240, '#d23a3a', 18);
  for (let k = 0; k < 3; k++) line([[680, 120 - k * 12], [700 + k * 6, 110 - k * 14]], '#d23a3a', 3);
  line([[650, 165], [690, 165], [700, 180], [640, 180], [650, 165]], '#221d45', 3); label('부저 삐삐', 300, 220, '#d23a3a');
  arrow(420, 210, 550, 170, '#d23a3a', 4);
  line([[120, 160], [220, 160]], '#e08a12', 4); label('켜진 불', 120, 190, '#e08a12', 18);
  return { draw: url(), note: '쉬는 시간에 사람이 없는데 불이 켜져 있으면 부저가 울리고 LED가 깜빡여요' };
}

/** ⑦ 서울 쓰레기: 플라스틱 칸에 다른 것을 넣으면 삐 소리가 나는 뚜껑 */
function drawBin() {
  const { line, label, circle, arrow, box, url } = pen(29);
  line([[220, 200], [260, 440], [540, 440], [580, 200]], '#221d45', 5);
  line([[200, 200], [600, 200], [600, 170], [200, 170], [200, 200]], '#2f6fd0', 5); label('감지 뚜껑', 330, 160, '#2f6fd0');
  label('플라스틱', 330, 330);
  box(500, 120, 60, 40, '#d23a3a', 3); label('삐!', 575, 140, '#d23a3a', 26); label('스피커', 490, 105, '#d23a3a', 16);
  circle(140, 80, 30, '#8a5a3a', 4); label('캔', 128, 88, '#8a5a3a', 18);
  arrow(170, 100, 300, 180, '#8a5a3a', 4);
  line([[230, 470], [570, 470]], '#3d9a4a', 3); label('맞게 넣으면 초록불', 300, 495, '#3d9a4a', 18);
  return { draw: url(), note: '플라스틱 칸에 캔이나 종이를 넣으면 뚜껑의 스피커가 삐 하고 알려 줘요' };
}

/** 예시 모둠(① 라오스)의 모둠 스케치: 빗물 무게로 덮개가 내려오는 바닥 띄운 건조대 */
function drawTeam() {
  const { line, label, circle, arrow, url } = pen(31);
  line([[120, 430], [120, 250]], '#8a5a3a', 6); line([[520, 430], [520, 250]], '#8a5a3a', 6); label('대나무 기둥', 30, 470, '#8a5a3a', 18);
  line([[110, 330], [530, 330]], '#221d45', 4); for (let k = 0; k < 8; k++) line([[140 + k * 48, 322], [158 + k * 48, 312]], '#3d9a4a', 4);
  label('그물망 선반(바닥에서 띄움)', 170, 365, '#221d45', 18);
  line([[100, 250], [320, 160], [540, 250]], '#221d45', 4); label('지붕 틀', 280, 150);
  line([[120, 250], [120, 320]], '#2f6fd0', 3); line([[520, 250], [520, 320]], '#2f6fd0', 3);
  line([[100, 250], [100, 320], [540, 320], [540, 250]], '#2f6fd0', 3);
  label('비닐 덮개(내려온 모습)', 210, 290, '#2f6fd0', 18);
  circle(600, 160, 18, '#221d45', 3); label('도르래(헌 자전거 바퀴)', 560, 125, '#221d45', 16);
  line([[540, 250], [600, 142], [618, 160], [618, 330]], '#d23a3a', 3); label('끈', 625, 230, '#d23a3a');
  line([[590, 330], [650, 330], [645, 420], [595, 420], [590, 330]], '#2f6fd0', 4); label('페트병 물통', 660, 380, '#2f6fd0', 18);
  line([[570, 290], [670, 290], [630, 325]], '#2f6fd0', 3); line([[570, 290], [610, 325]], '#2f6fd0', 3); label('깔때기', 680, 290, '#2f6fd0', 16);
  for (let k = 0; k < 6; k++) line([[600 + k * 22, 40], [592 + k * 22, 70]], '#2f6fd0', 3);
  arrow(650, 440, 650, 470, '#d23a3a', 3); label('통이 무거워지면 덮개가 내려와요', 220, 485, '#d23a3a', 20);
  return { draw: url(), note: '빗물이 페트병 통에 차면 그 무게로 끈이 당겨져 비닐 덮개가 저절로 내려와요' };
}

const DRAWERS = { LA: drawLaos, MN: drawMongolia, LS: drawStove, UG: drawRain, IN: drawPedal, SE: drawClass, SW: drawBin };

/** 체험판 처음 상태의 예시 스케치: 예시 학생이 문제마다 낸 아이디어 1가지씩(일곱 장) + 예시 모둠의 모둠 스케치 */
export function seedDemoSketch() {
  try {
    for (const scen of SCENARIOS) {
      const d = DRAWERS[scen.code];
      if (!d) continue;
      saveSketch(demoPersona(scen).code, { ...d(), idea: 0, at: Date.now() });
    }
    saveSketch(TEAM_SKETCH, { ...drawTeam(), idea: -1, at: Date.now() });
  } catch { /* 캔버스가 없는 환경 */ }
}

/**
 * 체험판 갤러리의 예시 친구 스케치(작은 그림). 모둠원 넷 가운데 둘만 그림을 붙여, 그림이 있는 문장과 없는 문장이 섞여 보이게.
 * @param {number} n 0~3
 * @returns {{sk:string, skn:string}|null}
 */
const doodleCache = new Map();
export function demoDoodle(n) {
  if (doodleCache.has(n)) return doodleCache.get(n);
  const plans = [
    { note: '그물 덮개를 씌운 건조대: 비가 오면 덮개를 줄로 당겨 내려요', draw: (g, line, label) => {
      line([[60, 230], [420, 230]], '#221d45', 5); line([[80, 230], [80, 280]]); line([[400, 230], [400, 280]]);
      for (let k = 0; k < 7; k++) line([[100 + k * 45, 222], [118 + k * 45, 212]], '#3d9a4a', 5);
      line([[50, 120], [240, 60], [430, 120]], '#2f6fd0', 5); line([[50, 120], [60, 230]], '#2f6fd0', 3); line([[430, 120], [420, 230]], '#2f6fd0', 3);
      for (let k = 0; k < 9; k++) line([[70 + k * 42, 112], [86 + k * 42, 150]], '#2f6fd0', 2);
      line([[440, 70], [440, 200]], '#d23a3a', 4); line([[428, 180], [440, 200], [452, 180]], '#d23a3a', 4);
      label('그물 덮개', 150, 48, '#2f6fd0'); label('줄', 455, 140, '#d23a3a');
    } },
    null,
    { note: '바람 구멍이 뚫린 건조 상자: 지붕은 투명 비닐, 아래에서 바람이 들어와요', draw: (g, line, label) => {
      line([[90, 120], [390, 120], [390, 270], [90, 270], [90, 120]], '#221d45', 5);
      line([[70, 125], [240, 60], [410, 125]], '#7aa7d8', 6); label('투명 비닐 지붕', 160, 46, '#2f6fd0');
      for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(130 + k * 55, 250, 9, 0, Math.PI * 2); g.strokeStyle = '#221d45'; g.lineWidth = 3; g.stroke(); }
      for (let k = 0; k < 3; k++) line([[40, 230 + k * 18], [80, 230 + k * 18]], '#e08a12', 4);
      label('바람', 20, 214, '#e08a12');
      line([[120, 180], [360, 180]], '#3d9a4a', 4); label('잎 선반', 200, 170, '#3d9a4a');
    } },
    null,
  ];
  const plan = plans[n];
  if (!plan) { doodleCache.set(n, null); return null; }
  const c = document.createElement('canvas');
  c.width = 480; c.height = 300;
  const g = c.getContext('2d');
  if (!g) return null;
  let seed = 11 + n;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2.4;
  const line = (pts, color = '#221d45', w = 4) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x + rnd(), y + rnd()) : g.moveTo(x + rnd(), y + rnd()))); g.stroke(); };
  const label = (t, x, y, color = '#221d45') => { g.fillStyle = color; g.font = '700 26px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif'; g.fillText(t, x, y); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, 480, 300);
  plan.draw(g, line, label);
  const small = document.createElement('canvas');
  small.width = 240; small.height = 150;
  const s2 = small.getContext('2d');
  if (!s2) return null;
  s2.imageSmoothingQuality = 'high';
  s2.drawImage(c, 0, 0, 240, 150);
  let url = '';
  for (const q of [0.78, 0.6, 0.45]) { url = small.toDataURL('image/jpeg', q); if (url.length <= LIMITS.sk) break; }
  const out = okThumb(url) ? { sk: url, skn: plan.note } : null;
  doodleCache.set(n, out);
  return out;
}
