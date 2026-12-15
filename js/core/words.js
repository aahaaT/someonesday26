// @ts-check
/**
 * 모둠 분석용 한국어 낱말 다루기 — 형태소 분석기 없이 규칙으로
 *  - extractWords: 문장에서 조사·어미를 떼고 낱말 원형을 뽑는다 (잎이 → 잎, 옮길 → 옮기다, 건조하는 → 건조)
 *  - teamWords: 모둠원마다 뽑은 낱말을 '몇 명이 썼는지'로 센다
 *  - needCore: 필요 문장에서 조건(비가 와도, 집에 없을 때도)을 뺀 핵심 구절을 찾는다
 * 완벽하지 않으므로 모르는 모양은 버리는 쪽으로 정했다(엉뚱한 낱말보다 빠진 낱말이 낫다).
 */

const SYL0 = 0xac00, SYL1 = 0xd7a3;
const isSyl = (ch) => { const c = ch.charCodeAt(0); return c >= SYL0 && c <= SYL1; };
/** 마지막 글자의 받침 번호(0: 받침 없음, 4: ㄴ, 8: ㄹ, 20: ㅆ) */
function jongOf(word) {
  const ch = word[word.length - 1];
  return ch && isSyl(ch) ? (ch.charCodeAt(0) - SYL0) % 28 : -1;
}
function parts(ch) { const x = ch.charCodeAt(0) - SYL0; return { cho: Math.floor(x / 588), jung: Math.floor((x % 588) / 28), jong: x % 28 }; }
function join(cho, jung, jong) { return String.fromCharCode(SYL0 + cho * 588 + jung * 28 + jong); }
/** 마지막 글자만 바꾸기 */
function setLast(word, fn) {
  const ch = word[word.length - 1];
  if (!ch || !isSyl(ch)) return word;
  const p = parts(ch);
  const out = fn(p);
  return out == null ? word : word.slice(0, -1) + out;
}

// ── 조사: 받침 조건이 맞을 때만 뗀다 (아이 → '이'를 떼지 않음, 잎이 → 잎)
const JOSA_ANY = ['만큼', '에서라도', '이라도', '씩', '일수록', '에게서', '에서는', '에서도', '으로는', '으로도', '까지도', '에서', '에게', '한테', '까지', '부터', '마다', '처럼', '보다', '조차', '마저', '에는', '에도', '에선', '께서', '의', '에', '엔', '도', '만', '께', '뿐'];
const JOSA_CONS = ['이라도', '이나', '이랑', '으로', '이', '을', '은', '과']; // 받침 있는 말 뒤
const JOSA_VOW = ['라도', '나', '랑', '로', '가', '를', '는', '와'];          // 받침 없는 말 뒤('로'는 ㄹ받침 뒤도)
const JOSA_ALL = [...JOSA_ANY, ...JOSA_CONS, ...JOSA_VOW].sort((a, b) => b.length - a.length);
// 받침 조건 때문에 잘못 떼이기 쉬운 '이'로 끝나는 낱말
const NOUN_I = new Set(['곰팡이', '고양이', '어린이', '종이', '나이', '사이', '길이', '높이', '놀이', '먹이', '오이', '차이', '아이', '거름이']);

// '나·도·는' 따위는 동사 어미와 모양이 같다 → 명사로 확인된 말일 때만 조사로 본다
const AMBIG = new Set(['는', '은', '나', '도', '랑']);
const NOUN_SURE = new Set(['이', '가', '을', '를', '의', '에', '에서', '에게', '한테', '으로', '로', '와', '과', '까지', '부터', '마다', '처럼', '만', '조차', '보다', '께', '에는', '에도', '엔', '에선', '에서도', '에서는', '뿐']);

/** 문장들에서 '확실한 조사'가 붙은 말을 모아 명사 목록을 만든다(잎이, 채반을 → 잎, 채반) */
export function nounSetFrom(texts) {
  const set = new Set(COMMON_NOUNS);
  for (const t of texts) {
    for (const tok of String(t || '').split(/[^가-힣]+/)) {
      if (!tok || NOUN_I.has(tok)) { if (tok) set.add(tok); continue; }
      const { stem, josa } = stripJosa(tok);
      if (josa && NOUN_SURE.has(josa) && (stem.length > 1 || ONE.has(stem)) && !ADVERB.has(tok)) set.add(stem.replace(/(.)들$/, '$1'));
    }
  }
  return set;
}
const COMMON_NOUNS = '고민 일반 불편 대신 어르신 할머니 할아버지 선생님 학생 손님 아이 우리 나 저 비 자리 학교 기계 장치 마을 사람 주민 시간 순간 하루 마음 처음 동네 주변 바다 하늘 겨울 여름 가을 오늘 그늘 빗물 우유 채소 기기 전기 교실 부엌 화덕 짐칸'.split(' ');

function stripJosa(w) {
  if (NOUN_I.has(w)) return { stem: w, josa: '' };
  for (const j of JOSA_ALL) {
    if (!w.endsWith(j) || w.length <= j.length) continue;
    const stem = w.slice(0, -j.length);
    const jong = jongOf(stem);
    if (JOSA_CONS.includes(j) && !(jong > 0)) continue;
    if (j === '으로' && jong === 8) continue;
    if (JOSA_VOW.includes(j) && !(jong === 0 || (j === '로' && jong === 8))) continue;
    return { stem, josa: j };
  }
  return { stem: w, josa: '' };
}

// ── 어미
const HADA = ['하였다', '했었다', '했다가', '하도록', '하려고', '하면서', '하는데', '한데', '하지만', '하느라', '한다', '했다', '하는', '하고', '하기', '하게', '하며', '하면', '하지', '하여', '해서', '해야', '해도', '하다', '할', '한', '해', '했', '하'];
const DOEDA = ['되도록', '된다', '됐다', '되는', '되고', '되기', '되게', '되면', '되어', '돼서', '되지', '되다', '될', '된', '돼'];
const IDA = ['이야', '이라서', '이어서', '이지만', '이라', '이다', '이고', '이며', '이기', '이면', '인데', '인지', '인가'];
const ENDINGS = ['는다면', '다면', '려다가', '다가', '느라', '는지', '은지', '는가', '을까', '을지', '으려고', '으면서', '으니까', '었다', '았다', '였다', '는다', '어서', '아서', '여서', '어도', '아도', '여도', '어야', '아야', '여야', '으면', '으며', '려고', '도록', '지만', '는데', '은데', '니까', '면서', '고도', '기에', '기도', '기는', '기가', '기를', '기', '고', '게', '지', '며', '면', '서', '도', '야', '어', '아', '는', '은', '던', '을', '다'];
const ENDINGS_SORTED = [...ENDINGS].sort((a, b) => b.length - a.length);
const TENSE = new Set([1, 4, 8, 10, 13, 15, 17]); // ㄲ ㄸ ㅃ ㅆ ㅉ ㅋ ㅍ — 바빠→바쁘, 써→쓰처럼 'ㅡ'가 빠진 꼴

/** 줄어든 모음을 되돌린다: 말려→말리, 와→오, 줘→주, 돼→되, 해→하, 더워→덥, 바빠→바쁘 */
function undoContraction(stem) {
  if (!stem) return stem;
  let s = setLast(stem, (p) => (p.jong === 20 ? join(p.cho, p.jung, 0) : null)); // 과거 ㅆ 받침
  const last = s[s.length - 1];
  if (!last || !isSyl(last)) return s;
  const p = parts(last);
  if (p.jong !== 0) return s;
  if (p.jung === 6) return s.slice(0, -1) + join(p.cho, 20, 0);  // ㅕ → ㅣ
  if (p.jung === 9) return s.slice(0, -1) + join(p.cho, 8, 0);   // ㅘ → ㅗ
  if (p.jung === 10) return s.slice(0, -1) + join(p.cho, 11, 0); // ㅙ → ㅚ
  if (p.jung === 14) {                                           // ㅝ
    if (p.cho === 11 && s.length >= 2 && isSyl(s[s.length - 2])) {
      const b = bieup(s.slice(0, -1));                             // 더워 → 덥 (ㅂ 불규칙)
      if (b) return b;
    }
    return s.slice(0, -1) + join(p.cho, 13, 0);                  // 줘 → 주, 비워 → 비우
  }
  if (isReu(s)) { const a = parts(s[s.length - 2]); return s.slice(0, -2) + join(a.cho, a.jung, 0) + '르'; }
  if (s.length >= 2 && p.cho === 11 && [0, 4, 6].includes(p.jung)) return s.slice(0, -1); // 시들어 → 시들, 먹어 → 먹
  if (last === '해') return s.slice(0, -1) + '하';
  if ((p.jung === 0 || p.jung === 4) && TENSE.has(p.cho)) return s.slice(0, -1) + join(p.cho, 18, 0); // ㅏ/ㅓ → ㅡ
  return s;
}

const DEP = new Set(['것', '거', '수', '데', '줄', '동안', '만큼', '때', '뿐', '듯', '채', '적', '걸', '게']);
const VERB_NEXT = new Set(['사람', '곳', '방법', '시간', '틈', '여유', '힘', '생각', '준비', '필요']);

/**
 * 한 어절 → { w: 원형, kind: 'n'(명사) | 'h'(~하다 뿌리) | 'v'(동사·형용사 줄기) } 또는 null
 * @param {string} tok
 * @param {string} [next] 다음 어절(것·수 앞이면 꾸미는 말로 본다)
 * @param {Set<string>} [nouns] 명사로 확인된 말
 */
function analyzeToken(tok, next = '', nouns = new Set(COMMON_NOUNS)) {
  const w = tok.replace(/[^가-힣A-Za-z]/g, '');
  if (!w) return null;
  if (/^[A-Za-z]+$/.test(w)) return w.length >= 2 ? { w: w.toUpperCase(), kind: 'n' } : null;
  if (!/^[가-힣]+$/.test(w)) return null;
  if (STOP_N.has(w) || ADVERB.has(w)) return null;
  const nextBase = politeless(stripJosa(String(next).replace(/[^가-힣]/g, '')).stem);
  // 말투 정리: 거예요·필요해요·없거든요 → 거·필요해·없
  const cop = w.match(/^(.+?)(?:이에요|예요|에요|이었어요|였어요)$/);
  if (cop) return analyzeToken(cop[1], next, nouns);
  const pol = politeless(w);
  if (pol !== w) return pol.length ? analyzeTokenPlain(pol, nextBase, nouns, next, true) : null;
  // 인용: 끄라고·쓰자고·불편하다고 → 끄·쓰·불편하
  const quo = w.match(/^(.+?)(?:라고|다고|자고|냐고|라는|다는|라며|다며|라니)$/);
  if (quo && quo[1].length) {
    const base = quo[1].replace(/으$/, '') || quo[1];
    if (nouns.has(base)) return { w: base, kind: 'n' };
    return analyzeTokenPlain(base, nextBase, nouns, next, true);
  }
  return analyzeTokenPlain(w, nextBase, nouns, next, false);
}

/** 해요체 끝을 떼어 반말 꼴로: 말려요 → 말려, 없거든요 → 없, 좋겠어요 → 좋겠어 */
function politeless(w) {
  const m = w.match(/^(.+?)(?:거든요|거든|잖아요|잖아|네요|군요|지요|죠|세요|요)$/);
  return m ? m[1] : w;
}

/**
 * @param {string} w 정리된 어절
 * @param {string} nextBase 다음 어절의 바탕
 * @param {Set<string>} nouns
 * @param {string} next
 * @param {boolean} verbish 말투·인용을 떼어 낸 꼴이면 동사로 먼저 본다
 */
function analyzeTokenPlain(w, nextBase, nouns, next, verbish) {

  // 1) 명사+하다 / 되다 / 이다 → 명사 뿌리
  const seo = w.match(/^(아래|위|밖|안|옆|뒤|앞|여기|거기|저기)서$/); // 아래서 = 아래에서
  if (seo) return { w: seo[1], kind: 'n' };
  for (const [list, kind] of [[HADA, 'h'], [DOEDA, 'n'], [IDA, 'n']]) {
    for (const e of /** @type {string[]} */ (list)) {
      if (w.endsWith(e) && w.length > e.length) return { w: w.slice(0, -e.length), kind: /** @type {'h'|'n'} */ (kind) };
    }
  }
  // 2) 것·수·사람 앞의 꾸미는 말(말리는 것, 옮길 수, 지킬 사람) → 동사. 말투를 뗀 꼴도 동사로 먼저
  if (verbish && !nouns.has(w)) {
    const v = verbStem(w, next) || (jongOf(w) === 0 && w.length >= 1 ? undoContraction(w) : null);
    if (v) return { w: v, kind: 'v' };
  }
  if ((DEP.has(nextBase) || VERB_NEXT.has(nextBase)) && !nouns.has(w)) {
    const v = verbStem(w);
    if (v) return { w: v, kind: 'v' };
  }
  // 3) 조사가 붙은 명사
  const { stem, josa } = stripJosa(w);
  if (josa) {
    const base = stem.length > 1 ? stem.replace(/들$/, '') : stem;
    if (!AMBIG.has(josa) || nouns.has(base)) return { w: base, kind: 'n' };
    if (josa === '은') return { w: base, kind: 'v' };            // 알맞은, 작은 → 형용사
    if (josa === '도' && !verbishBeforeDo(stem)) return null;    // 아무도 → 모르는 말은 버림
    const v = verbStem(w); // 있어도, 비워도, 나누는 → 동사
    return v ? { w: v, kind: 'v' } : null;
  }
  // 4) 받침 없이 끝난 줄어든 꼴(켜져, 섞여, 고쳐) 또는 어미가 붙은 동사·형용사
  if (!nouns.has(w)) {
    const v = verbStem(w, next);
    if (v) return { w: v, kind: 'v' };
  }
  // 5) 그대로 명사(부사일 수도 있음 → 불용어로 거른다)
  return { w, kind: 'n' };
}

const CONTRACT_OK = new Set(['어서', '아서', '여서', '어도', '아도', '여도', '어야', '아야', '여야', '었다', '았다', '였다', '서', '도', '야']);
const LIEUL = { 만드: '만들', 흔드: '흔들', 떠드: '떠들', 이끄: '이끌' }; // ㄹ이 빠지는 동사

/** 어미를 떼고 줄기를 돌려준다(못 찾으면 null) */
function verbStem(w, next) {
  for (const e of ENDINGS_SORTED) {
    if (!w.endsWith(e) || w.length <= e.length) continue;
    let st = w.slice(0, -e.length);
    st = st.replace(/겠$/, '') || st;
    if (e === '다' && jongOf(st) === 4) st = setLast(st, (q) => join(q.cho, q.jung, 0)); // 쓴다 → 쓰
    if ((e === '지' || e === '까') && jongOf(st) === 8 && parts(st[st.length - 1]).jung === 20) st = setLast(st, (q) => join(q.cho, q.jung, 0)); // 버릴지 → 버리
    st = st.replace(/재밌$/, '재미있').replace(/맛있$/, '맛있');
    if (CONTRACT_OK.has(e) || (jongOf(st) === 20 && !st.endsWith('있'))) st = undoContraction(st);
    return LIEUL[st] || st;
  }
  const last = w[w.length - 1];
  const p = parts(last);
  // 어미 없이 줄어든 꼴로 끝남: 켜져, 섞여, 나눠, 고쳐, 서둘러
  if (p.jong === 0 && ([6, 9, 10, 14].includes(p.jung) || last === '해' || last === '돼' || isReu(w))) return undoContraction(w);
  const jong = p.jong;
  if (jong === 20 && !w.endsWith('있')) return undoContraction(w.replace(/재밌$/, '재미있')); // 망가졌, 버렸 → 망가지, 버리
  if (jong === 8 && !next && w.length >= 2) { const st = setLast(w, (q) => join(q.cho, q.jung, 0)); return LIEUL[st] || st; } // HMW 끝: 말릴 → 말리
  if ((jong === 4 || jong === 8) && next) { // 꾸미는 말: 말린, 옮길, 바쁜, 짠
    const stem = setLast(w, (q) => join(q.cho, q.jung, 0));
    if (w.length === 1) return stem;
    if (last === '운' || last === '울') return bieup(w.slice(0, -1)) || stem;
    const q = parts(stem[stem.length - 1]);
    const verbish = (q.jung === 20 && q.cho !== 11) || (q.jung === 18 && (TENSE.has(q.cho) || q.cho === 5)); // ~리·기·쁘·르 (종일·원인 같은 '일·인'은 명사)
    const beforeNoun = w.length === 2 && NOUNISH_NEXT(next); // 비싼 물, 맑은 날
    if ((verbish || beforeNoun) && w.length <= 3) return LIEUL[stem] || stem;
  }
  return null;
}

let nounsForNext = new Set();
const NOUNISH_NEXT = (next) => { const b = stripJosa(String(next || '').replace(/[^가-힣]/g, '')).stem; return !!b && (nounsForNext.has(b) || ONE.has(b)); };

/** '~도' 앞이 동사 꼴인가: 있어도, 비워도, 바빠도, 않고도 */
function verbishBeforeDo(stem) {
  const last = stem[stem.length - 1];
  if (!last || !isSyl(last)) return false;
  const p = parts(last);
  if (last === '고' || last === '해' || last === '돼') return true;
  if (p.jong !== 0) return false;
  return (p.cho === 11 && [0, 4, 6].includes(p.jung)) || [6, 9, 10, 14].includes(p.jung) || ((p.jung === 0 || p.jung === 4) && TENSE.has(p.cho)) || isReu(stem);
}

/** 르 불규칙: 서둘러 → 서두르, 말라 → 마르 */
function isReu(w) {
  if (w.length < 2) return false;
  const a = parts(w[w.length - 2]), b = parts(w[w.length - 1]);
  return a.jong === 8 && b.cho === 5 && (b.jung === 0 || b.jung === 4) && b.jong === 0;
}
/** ㅂ 불규칙인지 보고 줄기를 돌려준다(어려우 → 어렵). 비우·키우 같은 '우' 동사면 null */
function bieup(prefix) {
  if (!prefix) return null;
  const q = parts(prefix[prefix.length - 1]);
  if (q.jong !== 0 || [20, 1, 5, 11].includes(q.jung)) return null; // ㅣ ㅐ ㅔ ㅚ 뒤의 '우'는 비우다·채우다
  return prefix.slice(0, -1) + join(q.cho, q.jung, 17);
}

// ── 거를 말
const STOP_N = new Set(('것 거 수 때 때문 등 중 데 듯 줄 뿐 채 적 걸 게 위 위해 우리 어떻게 하면 필요 왜냐하면 그 이 저 그것 이것 더 잘 못 안 다 또 늘 꼭 '
  + '너무 매우 아주 많이 조금 조금씩 모두 다시 그냥 그대로 결국 이미 아직 바로 자꾸 정말 진짜 이렇게 그렇게 무엇 누구 어디 언제 왜 대부분 여러 모든 '
  + '각 한 두 세 몇 만큼 동안 경우 정도 문제 생각 하나 가장 제일 그만큼 여전히 같이 함께 때마다 오늘 매일 언제든 저절로 알아서 스스로 '
  + '모 및 또는 그리고 하지만 그래서 그런데 혹은 있음 없음 어떡 그러 이제 예전 보니').split(' '));
const ADVERB = new Set(('그대로 저절로 제대로 스스로 새로 별로 주로 서로 따로 함부로 실제로 대체로 정말로 진짜로 멀리 멀리서 가까이 '
  + '갑자기 대신 관계없이 상관없이 없이 없이도 같이 많이 아무 아무도 종일 하루종일 밤새 따라 다들 매일 대충 이렇게 저렇게 어쩌다 마침내 겨우 오래 미리 금방 곧 직접 혹시 아마 꾸준히 계속').split(' '));
const STOP_V = new Set('하 되 있 없 같 않 싶 이 아니 오 가 나 보 주 아 지 말 드 들 대 두 놓 내 해 그러 어디 어떠 이러 저러'.split(' '));
// 한 글자라도 뜻이 분명한 낱말만 남긴다
const ONE = new Set('비 잎 물 불 빛 밤 낮 땅 흙 집 밥 열 약 김 숲 병 컵 돈 길 밭 논 벽 해 눈 몸 손 키 옷 차 솥 통 칸 날 강 산 쌀 콩 꿀 소 닭 벌 짐 값 볕 철 밑 줄 판 앱 창 문 빵 국 양 표'.split(' '));
const ONE_V = new Set('젖 피 쓰 끄 켜 얼 타 새 닳 썩 식 덥 춥 짜 싸 쉬 씻 붓 녹 막 덮 열 닫 꺼 데 늦 젖'.split(' '));

/**
 * 문장에서 낱말 원형 목록(겹치면 여러 번)
 * @param {string} text
 * @param {Set<string>} [nouns] 명사로 확인된 말(없으면 이 문장에서 모은다)
 * @returns {string[]}
 */
export function extractWords(text, nouns) {
  const toks = String(text || '').split(/[\s,.!?·…"'“”‘’()\[\]/]+/).filter(Boolean);
  const known = nouns || nounSetFrom([text]);
  nounsForNext = known;
  const raw = [];
  toks.forEach((t, i) => {
    const a = analyzeToken(t, toks[i + 1], known);
    if (!a || !a.w) return;
    if (STOP_N.has(a.w) || ADVERB.has(a.w)) return;
    if (a.kind === 'v') {
      if (STOP_V.has(a.w) || (a.w.length === 1 && !ONE_V.has(a.w))) return;
      raw.push({ key: `v:${a.w}`, show: `${a.w}다` });
      return;
    }
    if (STOP_N.has(a.w) || (a.w.length === 1 && !ONE.has(a.w))) return;
    raw.push({ key: `n:${a.w}`, show: a.w, h: a.kind === 'h' });
  });
  return raw.map((r) => (r.h ? `${r.show}하다` : r.show));
}

/**
 * 모둠원마다 낱말을 모아 '쓴 사람 수'로 센다. ~하다 뿌리는 명사로도 쓰였으면 명사 하나로 합친다.
 * @param {string[][]} textsByMember 모둠원별 문장 묶음
 * @param {{top?:number, corpus?:string[]}} [opt] corpus: 명사 목록을 넓힐 글(예: 그 문제의 이야기)
 * @returns {Array<{w:string, members:number, count:number}>}
 */
export function teamWords(textsByMember, opt = {}) {
  const top = opt.top || 12;
  const nouns = nounSetFrom([...textsByMember.flat(), ...(opt.corpus || [])]);
  const seenNoun = new Set();
  const per = textsByMember.map((texts) => texts.flatMap((t) => extractWords(t, nouns)));
  per.flat().forEach((w) => { if (!w.endsWith('하다') && !w.endsWith('다')) seenNoun.add(w); });
  const norm = (w) => (w.endsWith('하다') && seenNoun.has(w.slice(0, -2)) ? w.slice(0, -2) : w);
  const stat = new Map();
  per.forEach((words) => {
    const mine = new Set();
    words.map(norm).forEach((w) => {
      const s = stat.get(w) || { w, members: 0, count: 0 };
      s.count++;
      if (!mine.has(w)) { s.members++; mine.add(w); }
      stat.set(w, s);
    });
  });
  return [...stat.values()]
    .sort((a, b) => b.members - a.members || b.count - a.count || a.w.localeCompare(b.w, 'ko'))
    .slice(0, top);
}

// ── 필요 문장의 핵심 구절
const TIME_BOUND = new Set(['때', '때는', '때도', '때에도', '때마다', '동안', '동안에도', '동안은', '뒤에도', '후에도', '뒤에', '후에', '사이에도']);
const NOT_CONCESSIVE = ['에도', '에서도', '로도', '으로도', '까지도', '처럼도', '보다도', '부터도', '과도', '이라도', '라도'];

/** 조건을 나타내는 어절인가: 비가 와도 / 없을 때도 / 집을 비워도 / 비가 오면 */
function isCondition(tok, next = '') {
  const w = tok.replace(/[^가-힣]/g, '');
  if (!w) return false;
  if (TIME_BOUND.has(w)) return true;
  if (/(지만|는데|은데|니까)$/.test(w)) return true;
  if (/^(상관|관계)없이$/.test(w)) return true; // 날씨와 상관없이
  if (/면서$/.test(w) && w.length >= 3) return true;
  if (/(으면|면)$/.test(w) && w.length >= 2 && !/^(앞|옆|뒷|겉|윗|아랫|화)면$/.test(w)) return true;
  if (w.endsWith('도') && w.length >= 2 && !NOT_CONCESSIVE.some((x) => w.endsWith(x))) {
    if (/^(되|돼|될|된)/.test(String(next))) return false; // 써도 될 만큼 → 허락이지 조건이 아님
    return true;
  }
  return false;
}
const OBJ = /(을|를)$/;
const ARG = /(을|를|이|가|은|는)$/;

/**
 * 필요 문장에서 핵심 구절. need = pre + (pre ? ' ' : '') + core
 * 예) '비가 와도 잎을 그 자리에서 계속 말리는 것' → core '그 자리에서 계속 말리는 것'
 * @param {string} need
 * @returns {{pre:string, core:string}}
 */
export function needCore(need) {
  const text = String(need || '').trim().replace(/[.。]+$/, '');
  const toks = text.split(/\s+/).filter(Boolean);
  if (toks.length < 3) return { pre: '', core: text };
  let start = 0;
  for (let i = toks.length - 3; i >= 0; i--) { // 조건 뒤에 두 어절 이상 남을 때만
    if (isCondition(toks[i], toks[i + 1])) { start = i + 1; break; }
  }
  // 앞의 목적어 뒤에 꾸미는 말이 두 어절 이상 오면 목적어는 빼고 '어떻게'를 강조
  const lastIsDep = DEP.has(stripJosa(toks[toks.length - 1].replace(/[^가-힣]/g, '')).stem);
  const verbAt = toks.length - (lastIsDep ? 2 : 1);
  if (OBJ.test(toks[start]) && verbAt - (start + 1) >= 2) {
    const between = toks.slice(start + 1, verbAt);
    if (!between.some((t) => ARG.test(t))) start += 1;
  }
  if (start === 0) return { pre: '', core: text };
  return { pre: toks.slice(0, start).join(' '), core: toks.slice(start).join(' ') };
}
