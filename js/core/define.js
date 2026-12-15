// @ts-check
/**
 * 문제 정의 도우미: POV 문장 만들기 + 자기 점검(린트) + 공유 코드
 * - POV(Point of View): [사용자]는 [필요]가 필요하다. 왜냐하면 [통찰] 때문이다.
 * - HMW(How Might We): 어떻게 하면 ~할 수 있을까? — 학생이 따로 쓰지 않고 필요 문장에서 만든다(아이디어 내기의 질문)
 */
import { josa } from './josa.js';
import { cleanIdeas } from './ideas.js';

// 해결책(만들 물건)을 미리 정해 버리는 단어 — 공감·정의 단계에서는 '필요'를 써야 한다
const SOLUTION_WORDS = ['장치', '기계', '앱', '어플', '로봇', '센서', '발명', '제작', '만들', '설치', '개발', '프로그램', '건조기', '스마트팜', '화덕을', '탱크를', '패널'];
const VAGUE_WORDS = ['불편', '힘들', '어렵', '좋겠'];

/**
 * POV 문장의 조각 — 모둠 분석에서 필요 부분만 강조할 때 쓴다
 * @returns {null|{subj:string, need:string, needJosa:string, why:string}}
 */
export function povParts({ user = '', need = '', insight = '' }) {
  const u = user.trim(), n = need.trim().replace(/[.。]$/, '');
  let s = insight.trim().replace(/^왜냐하면\s*/, '').replace(/[.。]+$/, '');
  if (!u && !n && !s) return null;
  const subj = u ? josa(u, '은') : '______은';
  const needJosa = n ? josa(n, '이').slice(n.length) : '이';
  let why;
  if (!s) why = '______ 때문이다.';
  else if (/때문(이다)?$/.test(s)) why = s.replace(/때문$/, '때문이다') + '.';
  else if (/다$/.test(s)) why = s + '.';
  else why = s + ' 때문이다.';
  return { subj, need: n, needJosa, why };
}

/** POV 문장 조립 — "왜냐하면 ___ 때문이다." (학생이 '~다'로 끝맺으면 그대로 마침표) */
export function povSentence(d) {
  const p = povParts(d);
  if (!p) return '';
  return `${p.subj} ${p.need ? p.need + p.needJosa : '______이'} 필요하다. 왜냐하면 ${p.why}`;
}

/**
 * 필요 문장 → 아이디어를 낼 HMW 질문. '~는 것'으로 끝날 때만 바꾸고, 아니면 빈 글.
 * 예) '비가 와도 잎을 계속 말리는 것' → '우리는 어떻게 하면 비가 와도 잎을 계속 말릴 수 있을까?'
 */
export function needToHmw(need = '') {
  const toks = need.trim().replace(/[.。]+$/, '').split(/\s+/).filter(Boolean);
  if (toks.length < 2 || !['것', '거'].includes(toks[toks.length - 1])) return '';
  const v = toks[toks.length - 2];
  if (!v.endsWith('는') || v.length < 2) return '';
  const stem = v.slice(0, -1);
  const last = stem.charCodeAt(stem.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return '';
  const jong = (last - 0xac00) % 28;
  const verb = jong === 0 ? stem.slice(0, -1) + String.fromCharCode(last + 8) : jong === 8 ? stem : stem + '을'; // 말리→말릴, 만들→만들, 얻→얻을
  return hmwSentence([...toks.slice(0, -2), verb].join(' '));
}

/** HMW 문장 정리 — 어떤 형태로 써도 "우리는 어떻게 하면 ~ 수 있을까?"로 맞춘다 */
export function hmwSentence(raw = '') {
  let t = raw.trim().replace(/^우리는\s*/, '').replace(/^어떻게\s*하면\s*/, '').replace(/[?？.!]+$/, '').trim();
  if (!t) return '';
  if (/수\s*있을까$/.test(t)) return `우리는 어떻게 하면 ${t}?`;
  const last = t.charCodeAt(t.length - 1);
  const rieul = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 === 8; // '말릴', '줄일'처럼 ㄹ로 끝나면
  return `우리는 어떻게 하면 ${t}${rieul ? ' 수 있을까?' : ' 할 수 있을까?'}`;
}

/**
 * 자기 점검 — 피드백 목록(level: ok | warn). 수행평가 기준(문제 정의, 창의성)과 같은 것을 본다.
 * @param {{user:string, need:string, insight:string, clues:string[], ideas?:any[], sketch?:boolean}} d
 */
export function lintDefine(d) {
  const out = [];
  const has = (s, words) => words.find((w) => s.includes(w));
  out.push((d.clues || []).length >= 2 ? { level: 'ok', key: 'clues', msg: `관찰 단서 ${d.clues.length}개를 근거로 골랐어요.` } : { level: 'warn', key: 'clues', msg: '근거가 되는 관찰 단서를 2개 이상 골라 주세요.' });
  if (!d.user.trim()) out.push({ level: 'warn', key: 'user', msg: '누구의 문제인지(사용자)를 구체적으로 적어 주세요.' });
  else if (d.user.trim().length < 6) out.push({ level: 'warn', key: 'user', msg: '사용자를 조금 더 구체적으로! 예: "우기에 혼자 잎을 말리는 40대 농부"' });
  else out.push({ level: 'ok', key: 'user', msg: '사용자가 구체적이에요.' });
  const sol = has(d.need, SOLUTION_WORDS);
  if (!d.need.trim()) out.push({ level: 'warn', key: 'need', msg: '사용자에게 필요한 것을 적어 주세요.' });
  else if (sol) out.push({ level: 'warn', key: 'need', msg: `'${sol}'처럼 해결책을 먼저 정했어요. 만들 물건은 아래 아이디어 칸에 쓰고, 여기에는 사용자가 원하는 변화(필요)를 써 보세요.` });
  else out.push({ level: 'ok', key: 'need', msg: '해결책이 아닌 필요(need)를 썼어요.' });
  const vague = has(d.insight, VAGUE_WORDS);
  if (!d.insight.trim()) out.push({ level: 'warn', key: 'insight', msg: '왜 그런 필요가 생겼는지, 관찰에서 찾은 이유를 적어 주세요.' });
  else if (vague && d.insight.trim().length < 18) out.push({ level: 'warn', key: 'insight', msg: '"불편해서"만으로는 부족해요. 무엇이, 언제, 왜 불편한지 관찰한 사실로 설명해 보세요.' });
  else out.push({ level: 'ok', key: 'insight', msg: '관찰에 근거한 이유를 썼어요.' });
  // 개인 단계: 아이디어 1가지 + 스케치(꼭). 아이디어를 2가지 이상으로 넓히는 것은 모둠 단계(모둠 분석)에서 한다.
  const ideas = cleanIdeas(d.ideas);
  out.push(ideas.length >= 1 ? { level: 'ok', key: 'ideas', msg: '발상 도구로 아이디어 1가지를 냈어요.' } : { level: 'warn', key: 'ideas', msg: '발상 도구로 아이디어 1가지를 내 보세요.' });
  const best = Math.max(0, ...ideas.map((x) => x.c.length));
  out.push(best >= 2 ? { level: 'ok', key: 'cond', msg: '아이디어가 적정기술 조건을 2가지 이상 만족해요.' } : { level: 'warn', key: 'cond', msg: '아이디어가 현지 재료·싼 값·마을에서 고치기·쓰기 쉬움 중 무엇을 만족하는지 눌러 보세요.' });
  out.push(d.sketch ? { level: 'ok', key: 'sketch', msg: '아이디어를 스케치로 나타냈어요.' } : { level: 'warn', key: 'sketch', msg: '아이디어를 스케치 칸에 그리거나 종이에 그린 그림을 사진으로 올려 주세요. 스케치까지 해야 보고서가 완성돼요.' });
  return out;
}

/** 0~100 완성도 */
export function completeness(lint) {
  const ok = lint.filter((l) => l.level === 'ok').length;
  return Math.round((ok / lint.length) * 100);
}

// ── 공유 코드: 결과 JSON → UTF-8 → base64url ('SD1.' 접두사)
export function encodeShare(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return 'SD1.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeShare(code) {
  try {
    const s = String(code).trim();
    if (!s.startsWith('SD1.')) return null;
    const b64 = s.slice(4).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}
