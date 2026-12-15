// @ts-check
/**
 * 낱말 풀이 — 글에서 풀이할 낱말을 찾는 순수 로직(화면과 상관없음, 테스트 대상)
 * 한국어는 낱말 뒤에 조사가 붙으므로 뒤쪽은 따지지 않고, 앞에 한글이 붙어 있으면 다른 낱말로 본다.
 *   "우기에" ○, "건기·우기를" ○, "지우기" ×(지+우기), "직매립" ≠ "매립"
 */

/** @typedef {{ term:string, def:string }} GlossEntry */

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * @param {[string, string, ...string[]][]} list [낱말, 풀이, 다른 표기…]
 */
export function makeGlossary(list) {
  /** @type {Map<string, GlossEntry>} */
  const byForm = new Map();
  for (const [term, def, ...alts] of list) for (const f of [term, ...alts]) byForm.set(f, { term, def });
  // 긴 낱말부터(겹칠 때 긴 쪽이 이긴다)
  const forms = [...byForm.keys()].sort((a, b) => b.length - a.length);
  const re = new RegExp(`(^|[^가-힣A-Za-z])(${forms.map(reEsc).join('|')})`, 'g');
  return {
    lookup: (form) => byForm.get(form) || null,
    /**
     * 글 속의 풀이 낱말 위치
     * @param {string} text
     * @returns {{ index:number, form:string, term:string, def:string }[]}
     */
    find(text) {
      const out = [];
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text))) {
        const form = m[2];
        const e = /** @type {GlossEntry} */ (byForm.get(form));
        out.push({ index: m.index + m[1].length, form, term: e.term, def: e.def });
        // 앞 글자를 소비했으므로, 바로 붙은 다음 낱말도 찾게 낱말 끝에서 다시 시작
        re.lastIndex = m.index + m[1].length + form.length;
      }
      return out;
    },
  };
}
