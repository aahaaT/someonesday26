// @ts-check
/**
 * 말로 입력하기 — Web Speech API 음성 인식(한국어). 손으로 쓰기 어려운 학생도 문제 정의와 아이디어를 적을 수 있게.
 *  - 지원하지 않는 브라우저(파이어폭스 등)나 마이크를 막아 둔 화면(일부 미리보기 창)에서는 단추를 아예 그리지 않는다.
 *  - 말한 내용은 칸의 글 뒤에 이어 붙고, 칸을 고칠 때처럼 input 이벤트를 보내 저장·점검이 그대로 돈다.
 *  - 크롬의 음성 인식은 소리를 인터넷 서버로 보내 글자로 바꾼다(교사용 안내에 적어 둠).
 */
import { toast, announce, ICON } from './dom.js';
import { stopSpeak } from './sfx.js';

const Rec = () => /** @type {any} */ (globalThis).SpeechRecognition || /** @type {any} */ (globalThis).webkitSpeechRecognition;

/** 이 화면에서 마이크를 쓸 수 있는가(브라우저 지원 + 페이지가 마이크를 막지 않음) */
export function canListen() {
  if (!Rec()) return false;
  const pp = /** @type {any} */ (document).permissionsPolicy || /** @type {any} */ (document).featurePolicy;
  try { if (pp?.allowsFeature && !pp.allowsFeature('microphone')) return false; } catch { /* 모르면 보여 준다 */ }
  return true;
}

/** @type {{ rec:any, btn:HTMLElement, input:HTMLInputElement|HTMLTextAreaElement }|null} */
let active = null;

/**
 * 입력 칸 옆에 둘 마이크 단추 HTML(쓸 수 없으면 빈 글)
 * @param {string} target 짝이 되는 입력 칸의 id
 * @param {string} what 무엇을 말로 적는지(단추 이름)
 */
export function micButton(target, what) {
  if (!canListen()) return '';
  return `<button type="button" class="mic" data-mic="${target}" aria-pressed="false" aria-label="${what} 말로 입력하기" title="말로 입력하기">${ICON.mic}<span class="mic-t">말하기</span></button>`;
}

/** root 안의 마이크 단추에 동작을 붙인다 */
export function bindMics(root) {
  root.querySelectorAll('[data-mic]').forEach((b) => b.addEventListener('click', () => {
    const btn = /** @type {HTMLElement} */ (b);
    const input = /** @type {HTMLInputElement|null} */ (document.getElementById(btn.dataset.mic || ''));
    if (!input) return;
    if (active && active.btn === btn) { try { active.rec.stop(); } catch { /* noop */ } return; }
    stopListening();
    listen(btn, input);
  }));
}

export function stopListening() {
  if (!active) return;
  try { active.rec.abort(); } catch { /* noop */ }
  active = null;
}

const ERR = {
  'not-allowed': '마이크를 쓸 수 없어요. 주소창 옆에서 마이크를 허용하거나, 키보드로 적어 주세요.',
  'service-not-allowed': '이 브라우저에서는 음성 입력을 쓸 수 없어요. 키보드로 적어 주세요.',
  'audio-capture': '마이크를 찾지 못했어요. 마이크가 연결됐는지 확인해 주세요.',
  'network': '음성 입력은 인터넷 연결이 필요해요.',
  'no-speech': '목소리가 들리지 않았어요. 단추를 다시 누르고 말해 보세요.',
  'language-not-supported': '이 브라우저는 한국어 음성 입력을 지원하지 않아요.',
};

/** 받아 적은 말 다듬기: 빈칸 정리, 문장 끝 마침표 빼기(문제 정의 칸은 이어지는 문장이라) */
export const tidySpeech = (t) => String(t || '').replace(/\s+/g, ' ').trim().replace(/[.。]+$/, '').trim();

function listen(btn, input) {
  const R = Rec();
  if (!R) return;
  stopSpeak(); // 읽어 주기 소리가 마이크로 들어가지 않게
  const rec = new R();
  rec.lang = 'ko-KR';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  const base = input.value.replace(/\s+$/, '');
  const max = input.maxLength > 0 ? input.maxLength : 300;
  let heard = '';
  const put = (t) => {
    if (!input.isConnected) { stopListening(); return; } // 화면이 다시 그려졌으면 그만
    input.value = (base && t ? `${base} ${t}` : base || t).slice(0, max);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const setOn = (on) => {
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('on', on);
    const t = btn.querySelector('.mic-t');
    if (t) t.textContent = on ? '듣는 중…' : '말하기';
    input.classList.toggle('listening', on);
  };
  rec.onstart = () => { setOn(true); announce('듣고 있어요. 말해 보세요. 다 말하면 저절로 멈춰요.'); };
  rec.onresult = (e) => {
    let fin = '', mid = '';
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) fin += r[0].transcript; else mid += r[0].transcript;
    }
    heard = tidySpeech(fin + mid);
    put(heard);
  };
  rec.onerror = (e) => { const m = ERR[e.error]; if (m) toast(m); };
  rec.onend = () => {
    setOn(false);
    if (active && active.rec === rec) active = null;
    if (heard && input.isConnected) { announce(`받아 적었어요: ${heard}`); input.focus(); }
  };
  try {
    rec.start();
    active = { rec, btn, input };
  } catch {
    setOn(false);
    toast('음성 입력을 시작하지 못했어요. 잠시 뒤 다시 눌러 보세요.');
  }
}
