// @ts-check
/**
 * 아이디어를 그림으로 — 스케치 칸(캔버스)에 그리거나, 종이에 그린 그림을 사진으로 올린다.
 *  - 그림은 인물마다 이 기기(브라우저)에만 저장한다(키 someones-day:sketch:<인물 코드>).
 *    상태(someones-day:v1)와 따로 두어서, 글자를 칠 때마다 큰 그림을 다시 저장하지 않게 했다.
 *  - 원본은 보고서(인쇄)와 JSON 파일에만 들어간다. 갤러리에는 긴 변 240픽셀의 작은 그림(thumb)만 익명 문장과 함께 올라가고,
 *    학생이 갤러리의 '고치기'에서 빼면(gal: false) 다시 올리지 않는다. 공유 코드·교사 화면으로는 보내지 않는다.
 *  - 마우스·손가락·펜으로 그린다. 그리기가 어려운 학생은 종이 그림 사진이나 아이디어 글로 대신할 수 있다.
 */
import { esc, $, toast, announce, ICON } from './dom.js';
import { NS } from '../core/mode.js';
import { okThumb, LIMITS } from '../core/gallery.js';

const PREFIX = `${NS}:sketch:`;
const CW = 800, CH = 500; // 캔버스 크기(16:10)
export const SKETCH_LIMITS = { note: 80, photo: 1000, bytes: 1_400_000 };

/** @typedef {{ draw?: string, photo?: string, thumb?: string, gal?: boolean, idea: number, note: string, at: number }} Sketch */

const okImg = (s) => typeof s === 'string' && s.length < SKETCH_LIMITS.bytes && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s);

/** 저장된 그림 정리(손상되었거나 너무 큰 것은 버린다) */
export function cleanSketch(o) {
  if (!o || typeof o !== 'object') return null;
  /** @type {Sketch} */
  const out = { idea: Number.isInteger(o.idea) && o.idea >= 0 && o.idea < 12 ? o.idea : -1, note: typeof o.note === 'string' ? o.note.trim().slice(0, SKETCH_LIMITS.note) : '', at: typeof o.at === 'number' ? o.at : 0 };
  if (okImg(o.draw)) out.draw = o.draw;
  if (okImg(o.photo)) out.photo = o.photo;
  if (okThumb(o.thumb)) out.thumb = o.thumb;
  if (o.gal === false) out.gal = false;
  return out.draw || out.photo ? out : null;
}

/** @param {string} code 인물 코드 @returns {Sketch|null} */
export function loadSketch(code) {
  try { return cleanSketch(JSON.parse(localStorage.getItem(PREFIX + code) || 'null')); } catch { return null; }
}

/** 저장(그림이 없으면 지운다). 성공하면 true */
export function saveSketch(code, sk) {
  try {
    const c = sk && cleanSketch(sk);
    if (c) localStorage.setItem(PREFIX + code, JSON.stringify(c)); else localStorage.removeItem(PREFIX + code);
    return true;
  } catch { return false; }
}

/** 모둠 스케치(모둠 분석 화면의 '구체화')를 두는 칸 이름 */
export const TEAM_SKETCH = 'team';

/** 남길 인물 코드만 두고 지운다(keep이 없으면 모둠 스케치까지 모두) */
export function clearSketches(keep) {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PREFIX)) keys.push(k); }
    for (const k of keys) { const c = k.slice(PREFIX.length); if (!keep || !(keep.has(c) || c === TEAM_SKETCH)) localStorage.removeItem(k); }
  } catch { /* 저장소 없음 */ }
}

/** 갤러리에 함께 보일 작은 그림과 그림 설명(없거나 학생이 뺐으면 null) */
export function galleryThumb(code) {
  const sk = loadSketch(code);
  if (!sk || sk.gal === false || !sk.thumb) return null;
  return { sk: sk.thumb, skn: sk.note };
}

/** 갤러리에 스케치를 보일지(학생이 고침 화면에서 고른 것) */
export function setSketchGallery(code, on) {
  const sk = loadSketch(code);
  if (!sk) return;
  const next = { ...sk };
  if (on) delete next.gal; else next.gal = false;
  saveSketch(code, next);
}

/** 작은 그림이 없으면 만든다(직접 그린 스케치가 있으면 그것, 없으면 사진). 그림을 새로 저장할 때 예전 작은 그림은 지워 둔다 */
export async function ensureThumb(code) {
  const sk = loadSketch(code);
  if (!sk) return null;
  if (sk.thumb) return sk.thumb;
  const thumb = await makeThumb(sk.draw || sk.photo || '', !!sk.draw);
  const now = loadSketch(code); // 만드는 사이에 바뀌었을 수 있다
  if (!thumb || !now || (now.draw || now.photo) !== (sk.draw || sk.photo)) return null;
  saveSketch(code, { ...now, thumb });
  return thumb;
}

/**
 * 그림 → 긴 변 240픽셀 JPEG(갤러리 문서에 넣을 만큼 작게)
 * @param {string} url
 * @param {boolean} [bold] 직접 그린 선 그림: 줄이면 가는 펜 선이 흐려져서, 살짝 겹쳐 그려 선을 굵게 한다(사진에는 쓰지 않음)
 */
export async function makeThumb(url, bold = false) {
  if (!url) return null;
  try {
    const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = rej; x.src = url; });
    const k = Math.min(1, 240 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k));
    c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, c.width, c.height);
    if (bold) {
      g.globalCompositeOperation = 'multiply'; // 흰 바탕은 그대로, 선만 진하고 굵게
      for (const [dx, dy] of [[0.7, 0], [0, 0.7], [0.7, 0.7]]) g.drawImage(im, dx, dy, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
    }
    for (const q of [0.78, 0.62, 0.45, 0.3]) { const u = c.toDataURL('image/jpeg', q); if (u.length <= LIMITS.sk && okThumb(u)) return u; }
    return null;
  } catch { return null; }
}

/** 보고서에 넣을 그림 HTML(없으면 빈 글) */
export function sketchFigures(sk, ideas) {
  if (!sk) return '';
  const one = ideas.length === 1; // 개인 단계는 아이디어가 1가지라 고르지 않아도 그 아이디어
  const at = sk.idea >= 0 ? sk.idea : one ? 0 : -1;
  const idea = at >= 0 && ideas[at] ? ideas[at].t : '';
  const cap = [idea ? (one ? `아이디어: ${idea}` : `아이디어 ${at + 1}: ${idea}`) : '', sk.note].filter(Boolean).join(' — ');
  const alt = (kind) => `${kind}${cap ? `: ${cap}` : ''}`;
  return `<div class="sk-figs">
    ${sk.draw ? `<figure><img src="${sk.draw}" alt="${esc(alt('직접 그린 아이디어 스케치'))}"><figcaption>직접 그린 스케치</figcaption></figure>` : ''}
    ${sk.photo ? `<figure><img src="${sk.photo}" alt="${esc(alt('종이에 그린 아이디어 그림 사진'))}"><figcaption>종이에 그린 그림</figcaption></figure>` : ''}
  </div>${cap ? `<p class="sk-cap">${esc(cap)}</p>` : ''}`;
}

// ───────────────────────── 문제 찾기 화면의 '아이디어를 그림으로' 칸(모둠 분석 화면의 '모둠 스케치'도 같은 칸을 쓴다)
const PENS = [{ k: 'ink', label: '검정 펜', color: '#221d45' }, { k: 'red', label: '빨강 펜', color: '#d23a3a' }, { k: 'blue', label: '파랑 펜', color: '#2f6fd0' }];
const SIZES = [{ k: 3, label: '가는 선' }, { k: 7, label: '굵은 선' }];
/** 그리는 중인 상태(화면이 다시 그려져도 그리던 선이 사라지지 않게 모듈에 둔다) */
const pad = { code: '', open: false, pen: 'ink', size: 3, erase: false, base: '', strokes: /** @type {{ color:string, w:number, pts:[number,number][] }[]} */ ([]) };

/**
 * @param {{ code:string, ideas:{t:string}[] }} o
 */
/**
 * @param {{ code:string, ideas:{t:string}[], num?:number|string, title?:string, need?:boolean, help?:string, ph?:string }} o
 *  need: 꼭 해야 하는 칸(개인 스케치는 보고서 완성 조건), help: 설명 글을 바꿀 때
 */
export function sketchBlock(o) {
  const sk = loadSketch(o.code);
  const has = !!sk;
  if (pad.code !== o.code) Object.assign(pad, { code: o.code, open: false, base: '', strokes: [] });
  const help = o.help || '글로 설명하기 어려운 생김새나 구조는 그림이 더 잘 보여 줘요. 여기에 직접 그리거나, 종이에 그린 그림을 사진으로 올려요. 그림은 보고서에 들어가고, 갤러리에는 내 문장 옆에 작게 함께 보여요(이름 없이). 종이 사진에는 이름이나 얼굴이 찍히지 않게 해 주세요.';
  return `<div class="step-block card sk-block" id="sk-block">
    <h3><i>${esc(String(o.num ?? 3))}</i>${esc(o.title || '아이디어를 그림으로')} ${o.need ? `<small class="sk-need ${has ? 'done' : ''}">${has ? '했어요' : '꼭 해요'}</small>` : '<small class="muted sk-opt">(선택)</small>'}</h3>
    <p class="muted">${esc(help)}</p>
    ${has ? `<div class="sk-have">${sketchFigures(sk, o.ideas)}</div>` : ''}
    <div class="row sk-acts">
      <button type="button" class="btn ghost" id="sk-draw" aria-expanded="${pad.open}" aria-controls="sk-pad">${ICON.pen}<span>${sk?.draw ? '스케치 고치기' : '여기에 그리기'}</span></button>
      <button type="button" class="btn ghost" id="sk-photo">${ICON.camera}<span>${sk?.photo ? '사진 바꾸기' : '종이 그림 사진 올리기'}</span></button>
      <input type="file" id="sk-file" accept="image/*" hidden>
      ${sk?.draw ? '<button type="button" class="link" data-sk-del="draw">스케치 지우기</button>' : ''}
      ${sk?.photo ? '<button type="button" class="link" data-sk-del="photo">사진 지우기</button>' : ''}
    </div>
    <div class="sk-pad" id="sk-pad" ${pad.open ? '' : 'hidden'}>
      <div class="sk-tools" role="toolbar" aria-label="스케치 도구">
        <span class="sk-group" role="group" aria-label="펜 색">${PENS.map((p) => `<button type="button" class="sk-tool" data-pen="${p.k}" aria-pressed="${!pad.erase && pad.pen === p.k}"><i style="--c:${p.color}" aria-hidden="true"></i>${p.label}</button>`).join('')}</span>
        <span class="sk-group" role="group" aria-label="선 굵기">${SIZES.map((x) => `<button type="button" class="sk-tool" data-size="${x.k}" aria-pressed="${pad.size === x.k}"><i class="sz" style="--w:${x.k * 1.6}px" aria-hidden="true"></i>${x.label}</button>`).join('')}</span>
        <span class="sk-group"><button type="button" class="sk-tool" data-erase aria-pressed="${pad.erase}">지우개</button><button type="button" class="sk-tool" id="sk-undo">되돌리기</button><button type="button" class="sk-tool" id="sk-clear">모두 지우기</button></span>
      </div>
      <canvas id="sk-canvas" width="${CW}" height="${CH}" role="img" aria-label="스케치 칸. 마우스, 손가락, 펜으로 그려요. 그리기 어려우면 종이에 그려 사진으로 올려도 돼요."></canvas>
      <div class="row"><button type="button" class="btn primary" id="sk-save">스케치 저장</button><button type="button" class="btn ghost" id="sk-cancel">그만두기</button></div>
    </div>
    ${has ? `<div class="sk-meta">
      ${o.ideas.length > 1 ? `<label class="field"><span>어떤 아이디어를 그렸나요?</span><select id="sk-idea"><option value="-1">고르지 않음</option>${o.ideas.map((x, i) => `<option value="${i}" ${sk.idea === i ? 'selected' : ''}>아이디어 ${i + 1}: ${esc(x.t.slice(0, 40))}</option>`).join('')}</select></label>` : ''}
      <label class="field"><span>그림 설명 (선택)</span><input type="text" id="sk-note" maxlength="${SKETCH_LIMITS.note}" value="${esc(sk.note)}" placeholder="${esc(o.ph || '예: 비가 오면 채반이 레일을 따라 처마 밑으로 들어가요')}"></label>
    </div>` : ''}
  </div>`;
}

/**
 * @param {HTMLElement} root
 * @param {{ code:string, rerender:()=>void, where?:string }} o where: 그림이 들어가는 곳(알림 글)
 */
export function mountSketch(root, o) {
  const where = o.where || '보고서';
  const block = $('#sk-block', root);
  if (!block) return;
  const cur = () => loadSketch(o.code);
  const store = (patch, msg) => {
    const next = { idea: -1, note: '', ...(cur() || {}), ...patch, at: Date.now() };
    for (const k of /** @type {const} */ (['draw', 'photo'])) if (next[k] === '') delete next[k];
    if (!saveSketch(o.code, next)) { toast('기기 저장 공간이 부족해서 그림을 저장하지 못했어요. 다른 인물의 그림을 지우거나 사진 대신 스케치를 써 보세요.'); return false; }
    if ('draw' in patch || 'photo' in patch) { delete next.thumb; saveSketch(o.code, next); ensureThumb(o.code); } // 갤러리용 작은 그림도 새로
    if (msg) { toast(msg); announce(msg); }
    return true;
  };

  // 사진 올리기
  const file = /** @type {HTMLInputElement} */ ($('#sk-file', block));
  $('#sk-photo', block).addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name)) { toast('사진(그림 파일)만 올릴 수 있어요.'); return; }
    if (f.size > 25e6) { toast('사진이 너무 커요. 25MB보다 작은 사진을 골라 주세요.'); return; }
    const url = await shrinkPhoto(f);
    if (!url) { toast('사진을 읽지 못했어요. JPG나 PNG 사진으로 다시 올려 주세요.'); return; }
    if (store({ photo: url }, `종이 그림 사진을 올렸어요. ${where}에 들어가요.`)) o.rerender();
  });
  block.querySelectorAll('[data-sk-del]').forEach((b) => b.addEventListener('click', () => {
    const k = /** @type {HTMLElement} */ (b).dataset.skDel;
    if (store({ [k || 'draw']: '' }, k === 'photo' ? '사진을 지웠어요.' : '스케치를 지웠어요.')) o.rerender();
  }));
  $('#sk-idea', block)?.addEventListener('change', (e) => store({ idea: +(/** @type {HTMLSelectElement} */ (e.target).value) }));
  let noteTimer = 0;
  $('#sk-note', block)?.addEventListener('input', (e) => {
    const v = /** @type {HTMLInputElement} */ (e.target).value.slice(0, SKETCH_LIMITS.note);
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => store({ note: v }), 350);
  });

  // 그리기
  const padEl = $('#sk-pad', block);
  const drawBtn = $('#sk-draw', block);
  const canvas = /** @type {HTMLCanvasElement} */ ($('#sk-canvas', block));
  const g = canvas.getContext('2d');
  if (!g) { drawBtn.hidden = true; return; }
  /** @type {HTMLImageElement|null} */
  let baseImg = null;
  const repaint = () => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, CW, CH);
    if (baseImg) g.drawImage(baseImg, 0, 0, CW, CH);
    for (const s of pad.strokes) line(s);
  };
  const line = (s, from = 0) => {
    g.strokeStyle = s.color;
    g.lineWidth = s.w;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    const p0 = s.pts[Math.max(0, from - 1)];
    g.moveTo(p0[0], p0[1]);
    if (s.pts.length === 1) g.lineTo(p0[0] + 0.01, p0[1]);
    for (let i = Math.max(1, from); i < s.pts.length; i++) g.lineTo(s.pts[i][0], s.pts[i][1]);
    g.stroke();
  };
  const loadBase = () => {
    baseImg = null;
    repaint();
    if (!pad.base) return;
    const im = new Image();
    im.onload = () => { baseImg = im; repaint(); };
    im.src = pad.base;
  };
  /** @param {boolean} fresh 단추로 새로 열 때(저장된 스케치에서 시작) */
  const openPad = (fresh) => {
    if (fresh) { pad.strokes = []; pad.base = cur()?.draw || ''; }
    pad.open = true;
    padEl.hidden = false;
    drawBtn.setAttribute('aria-expanded', 'true');
    loadBase();
    if (fresh) canvas.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const closePad = () => { pad.open = false; pad.strokes = []; padEl.hidden = true; drawBtn.setAttribute('aria-expanded', 'false'); drawBtn.focus(); };
  drawBtn.addEventListener('click', () => (pad.open ? closePad() : openPad(true)));
  if (pad.open) openPad(false); // 다른 칸을 눌러 화면이 다시 그려져도 그리던 그림을 이어서

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return /** @type {[number, number]} */ ([((e.clientX - r.left) / r.width) * CW, ((e.clientY - r.top) / r.height) * CH]);
  };
  let drawing = /** @type {null|{ color:string, w:number, pts:[number,number][] }} */ (null);
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const color = pad.erase ? '#ffffff' : (PENS.find((p) => p.k === pad.pen) || PENS[0]).color;
    const w = pad.erase ? pad.size * 4 : pad.size * (e.pointerType === 'pen' && e.pressure ? 0.6 + e.pressure : 1);
    drawing = { color, w, pts: [pos(e)] };
    pad.strokes.push(drawing);
    line(drawing);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const from = drawing.pts.length;
    for (const x of evs.length ? evs : [e]) drawing.pts.push(pos(x));
    line(drawing, from);
  });
  const end = () => { drawing = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  block.querySelectorAll('[data-pen]').forEach((b) => b.addEventListener('click', () => { pad.pen = /** @type {HTMLElement} */ (b).dataset.pen || 'ink'; pad.erase = false; pressTools(); }));
  block.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => { pad.size = +(/** @type {HTMLElement} */ (b).dataset.size || 3); pressTools(); }));
  $('[data-erase]', block).addEventListener('click', () => { pad.erase = !pad.erase; pressTools(); });
  const pressTools = () => {
    block.querySelectorAll('[data-pen]').forEach((b) => b.setAttribute('aria-pressed', String(!pad.erase && /** @type {HTMLElement} */ (b).dataset.pen === pad.pen)));
    block.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', String(+(/** @type {HTMLElement} */ (b).dataset.size) === pad.size)));
    $('[data-erase]', block).setAttribute('aria-pressed', String(pad.erase));
  };
  $('#sk-undo', block).addEventListener('click', () => { if (pad.strokes.length) { pad.strokes.pop(); repaint(); } else toast('되돌릴 선이 없어요.'); });
  $('#sk-clear', block).addEventListener('click', () => { pad.strokes = []; pad.base = ''; baseImg = null; repaint(); announce('스케치 칸을 비웠어요.'); });
  $('#sk-cancel', block).addEventListener('click', closePad);
  $('#sk-save', block).addEventListener('click', () => {
    if (!pad.strokes.length && !pad.base) {
      if (cur()?.draw && store({ draw: '' }, '스케치를 지웠어요.')) { pad.open = false; o.rerender(); return; }
      toast('먼저 그림을 그려 주세요.');
      return;
    }
    let url = canvas.toDataURL('image/png');
    if (url.length > SKETCH_LIMITS.bytes) url = canvas.toDataURL('image/jpeg', 0.85);
    if (store({ draw: url }, `스케치를 저장했어요. ${where}에 들어가요.`)) { pad.open = false; pad.strokes = []; o.rerender(); }
  });
}

/** 사진을 긴 변 SKETCH_LIMITS.photo 픽셀 이하의 JPEG로 줄인다(실패하면 null) */
async function shrinkPhoto(f) {
  try {
    /** @type {any} */
    let src;
    if (typeof createImageBitmap === 'function') {
      try { src = await createImageBitmap(f, /** @type {any} */ ({ imageOrientation: 'from-image' })); } catch { src = null; }
    }
    if (!src) {
      const url = URL.createObjectURL(f);
      src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; }).finally(() => URL.revokeObjectURL(url));
    }
    const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
    if (!w0 || !h0) return null;
    const k = Math.min(1, SKETCH_LIMITS.photo / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.round(w0 * k);
    c.height = Math.round(h0 * k);
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, 0, c.width, c.height);
    src.close?.();
    for (const q of [0.78, 0.65, 0.5]) { const url = c.toDataURL('image/jpeg', q); if (url.length < SKETCH_LIMITS.bytes) return url; }
    return null;
  } catch { return null; }
}
