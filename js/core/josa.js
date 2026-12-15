// @ts-check
/**
 * 한국어 조사 자동 선택.
 * 이름이 랜덤이라 '솜차이는/솜차이가', '바트는/바트가'처럼 받침에 따라 조사가 달라진다.
 * 유니코드 한글 음절의 종성(받침) 인덱스로 판정한다.
 */

const PAIRS = {
  은: ['은', '는'], 는: ['은', '는'],
  이: ['이', '가'], 가: ['이', '가'],
  을: ['을', '를'], 를: ['을', '를'],
  과: ['과', '와'], 와: ['과', '와'],
  아: ['아', '야'], 야: ['아', '야'],
  이에요: ['이에요', '예요'], 예요: ['이에요', '예요'],
  이랑: ['이랑', '랑'], 랑: ['이랑', '랑'],
  으로: ['으로', '로'], 로: ['으로', '로'],
  이나: ['이나', '나'], 나: ['이나', '나'],
};

/** 마지막 글자의 받침 정보 */
function lastJong(word) {
  const s = String(word).replace(/[\s)"'’”\]]+$/u, '');
  const ch = s.charCodeAt(s.length - 1);
  if (ch >= 0xac00 && ch <= 0xd7a3) return (ch - 0xac00) % 28; // 0 = 받침 없음, 8 = ㄹ
  // 영문/숫자: 대략적인 읽기 규칙(1,3,6,7,8,0 → 받침 있음)
  if (/[0-9]$/.test(s)) return '136780'.includes(s.slice(-1)) ? 1 : 0;
  if (/[lmnr]$/i.test(s)) return 1;
  return 0;
}

/**
 * @param {string} word
 * @param {string} particle '은','이','을','과','아','이에요','으로' 등(어느 쪽을 줘도 됨)
 */
export function josa(word, particle) {
  const pair = PAIRS[particle];
  if (!pair) return String(word) + particle;
  const jong = lastJong(word);
  if (pair[0] === '으로') {
    // ㄹ 받침은 '로'(서울로, 물로)
    return String(word) + (jong === 0 || jong === 8 ? '로' : '으로');
  }
  return String(word) + (jong ? pair[0] : pair[1]);
}

