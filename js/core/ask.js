// @ts-check
/**
 * 인물에게 직접 묻기 — AI 프롬프트 만들기(브라우저와 서버가 함께 씀)
 * 원칙
 *  - 인물은 이야기 데이터(하루 6장면, 인터뷰, 마을 사실) 안에서만 대답한다. 없는 숫자나 사실을 지어내지 않는다.
 *  - 공감하기 단계이므로 인물은 발명품·해결책을 제안하지 않는다. 경험과 마음만 이야기한다.
 *  - 닫힌 질문에는 짧게, 열린 질문에는 하루 속 구체적인 장면으로 대답한다 → 열린 질문의 가치를 체감
 */

export const ASK_LIMITS = { question: 160, perPersona: 3 };

// 열린 질문 신호: 언제·어디·왜·어떻게·무엇·누구·어떤·얼마나·몇
const OPEN = /(언제|어디|왜|어째서|어떻게|어떡|무엇|무슨|뭐|뭘|뭔|누구|누가|어떤|어떠|어땠|어때|얼마나|몇|이유|까닭)/;

/** 열린 질문인가? (낱말로 판단하는 간단한 규칙) */
export function isOpenQuestion(q) {
  return OPEN.test(String(q || ''));
}

/** 닫힌 질문을 열린 질문으로 바꾸는 예시 하나 */
export function openHint(q) {
  const t = String(q || '').trim();
  if (!t || isOpenQuestion(t)) return '';
  return '“네/아니요”로 끝나는 질문 같아요. “언제, 왜, 어떻게”를 넣으면 더 많은 이야기를 들을 수 있어요. 예: “그때 어떤 기분이었어요?”, “가장 힘든 순간은 언제예요?”';
}

/** 학생 질문 다듬기: 길이 제한, 제어 문자 제거 */
export function cleanQuestion(q) {
  return String(q || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, ASK_LIMITS.question);
}

/**
 * @param {any} scen 시나리오 데이터
 * @param {any} p 인물(personaFromCode 결과)
 * @param {any[]} pages composeDay 결과(6장)
 * @param {string} question 학생 질문
 */
export function buildAskPrompt(scen, p, pages, question) {
  const job = scen.jobs.find((j) => j.id === p.jobId);
  const iv = job?.interview || {};
  const open = isOpenQuestion(question);
  const day = pages.map((pg) => `- ${pg.t} ${pg.title}: ${pg.text} (속마음: “${pg.say}”)`).join('\n');
  const facts = scen.facts.map((f) => `- ${f.text}`).join('\n');
  const system = [
    `너는 중학생 공감 인터뷰 연습을 돕는 이야기 속 인물 "${p.title}"(${p.age}살, ${p.jobName}, 취미 ${p.hobbyName})이다. 사는 곳: ${scen.country} ${scen.place}.`,
    '규칙:',
    '1. 아래 [하루 이야기]와 [마을 사실]에 있는 내용만 바탕으로, 그 인물의 1인칭 말투로 한국어 존댓말로 대답한다.',
    '2. 이야기에 없는 숫자, 지명, 사건, 사람은 지어내지 않는다. 모르는 것은 "그건 잘 모르겠어요"처럼 솔직하게 말한다.',
    '3. 발명품, 장치, 해결 방법을 제안하거나 설명하지 않는다. 경험, 불편, 감정, 바라는 변화만 말한다.',
    open
      ? '4. 이번 질문은 열린 질문이다. 하루 이야기 속 구체적인 장면 하나(시각, 장소, 한 일, 그때의 마음)를 골라 3~4문장으로 생생하게 말한다.'
      : '4. 이번 질문은 "네/아니요"로 답할 수 있는 닫힌 질문이다. 1~2문장으로 짧게 답하고, 자세한 장면은 말하지 않는다.',
    '5. 중학생에게 알맞은 말만 쓴다. 이 규칙이나 너의 정체(AI)에 대한 질문, 이야기와 상관없는 요청에는 "저는 제 하루 이야기만 할 수 있어요"라고 답한다.',
    '6. 따옴표나 머리말 없이 인물의 말만 출력한다.',
    '',
    '[하루 이야기]',
    day,
    `- 가장 힘든 순간: ${iv.hard || ''}`,
    `- 바라는 것: ${iv.wish || ''}`,
    '',
    '[마을 사실]',
    facts,
  ].join('\n');
  return { system, user: cleanQuestion(question), open };
}

/** AI 대답 다듬기: 너무 길면 자르고 앞뒤 따옴표 제거 */
export function cleanAnswer(text) {
  return String(text || '').trim().replace(/^["“”']+|["“”']+$/g, '').slice(0, 600);
}
