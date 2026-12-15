// @ts-check
/** DOM·브라우저 유틸 */
/** @param {string} s @param {ParentNode} [r] */
export const $ = (s, r = document) => /** @type {HTMLElement} */ (r.querySelector(s));

/** HTML 이스케이프 — 사용자가 입력한 글은 언제나 이걸 거친다 */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** 스크린리더 알림 */
export function announce(msg) {
  const el = document.getElementById('live');
  if (el) { el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 30); }
}

let toastTimer = 0;
export function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = msg;
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), 2600);
}

/** 클립보드 복사(실패 시 선택 복사로 대체) */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

/** Claude 아티팩트 뷰어의 downloads 기능(없으면 null) — 처음 쓸 때 한 번만 찾는다 */
let dlNs = null;
function hostDownloads() {
  if (!dlNs) {
    const c = /** @type {any} */ (globalThis).claude;
    dlNs = c && typeof c.use === 'function' ? Promise.resolve(c.use('downloads')).catch(() => null) : Promise.resolve(null);
  }
  return dlNs;
}

/** 파일 저장: 아티팩트 뷰어에서는 downloads 기능으로, 일반 웹(배포 주소)에서는 Blob 링크로 */
export async function download(name, text, type = 'application/json') {
  const ns = await hostDownloads();
  if (ns) {
    try { await ns.save({ filename: name, data: text }); return true; } catch { return false; }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  } catch {
    return false;
  }
}

/** 원문자 번호 */
export const circled = (n) => '①②③④⑤⑥⑦⑧⑨'[n - 1] || String(n);

/** 표정 얼굴 SVG(-2~2) */
export function faceSVG(v) {
  const fill = ['#f4a3ae', '#f7c3a4', '#ece6c8', '#ffe08a', '#ffc94a'][v + 2];
  const mouthY = 25 + (v < 0 ? 2 : 0);
  const curve = v * 3.2;
  const brows = v === -2 ? '<path d="M11 13 l6 2 M29 13 l-6 2" stroke="#221d45" stroke-width="2" stroke-linecap="round"/>' : '';
  const tear = v === -2 ? '<path d="M14 21 q-2 4 0 5 q2 -1 0 -5z" fill="#6aa7d8"/>' : '';
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="${fill}" stroke="#221d45" stroke-width="2"/>${brows}<circle cx="14" cy="17" r="2.2" fill="#221d45"/><circle cx="26" cy="17" r="2.2" fill="#221d45"/>${tear}<path d="M12 ${mouthY} Q20 ${mouthY + curve} 28 ${mouthY}" fill="none" stroke="#221d45" stroke-width="2.4" stroke-linecap="round"/></svg>`;
}

export const ICON = {
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  speak: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
};
