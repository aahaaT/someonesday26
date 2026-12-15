// AI 호출 — API 키는 Firebase 비밀값(Secret Manager)에만 둔다(브라우저 코드와 GitHub에는 절대 넣지 않음)
//   AI_API_KEY   : 키 (AI를 쓰지 않으려면 none)
//   AI_PROVIDER  : anthropic | openai | gemini (생략하면 키 모양으로 짐작)
//   AI_MODEL     : 모델 이름 (생략하면 아래 기본값)
// 테스트·시연용으로 AI_PROVIDER=mock 이면 외부 호출 없이 정해진 대답을 돌려준다.

const DEFAULT_MODEL = { anthropic: 'claude-haiku-5-5', openai: 'gpt-5.4-mini', gemini: 'gemini-flash-latest' };

export function aiConfig(env = process.env) {
  let key = (env.AI_API_KEY || '').trim();
  if (/^(none|off|-)$/i.test(key)) key = '';
  let provider = (env.AI_PROVIDER || '').trim().toLowerCase();
  if (!provider && key) provider = key.startsWith('sk-ant-') ? 'anthropic' : key.startsWith('AIza') ? 'gemini' : key.startsWith('sk-') ? 'openai' : '';
  const ok = provider === 'mock' || (!!key && provider in DEFAULT_MODEL);
  return { ok, provider, key, model: (env.AI_MODEL || '').trim() || DEFAULT_MODEL[provider] || '' };
}

async function post(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`AI ${res.status}: ${data?.error?.message || data?.error?.type || res.statusText}`);
    /** @type {any} */ (err).status = res.status;
    throw err;
  }
  return data;
}

/**
 * @param {{system:string, user:string, open:boolean}} prompt
 * @returns {Promise<string>}
 */
export async function callAI(prompt, cfg = aiConfig()) {
  // 대답 길이는 프롬프트로 정한다. 생각(추론) 토큰을 쓰는 모델이 빈 대답을 내지 않도록 상한은 넉넉히.
  const maxTokens = cfg.provider === 'anthropic' ? (prompt.open ? 400 : 200) : 1200;
  if (cfg.provider === 'mock') {
    const first = (prompt.system.split('\n').find((l) => l.startsWith('- ')) || '').replace(/^- /, '');
    return prompt.open ? `(시험용 대답) 그날이 기억나요. ${first.slice(0, 80)} 그때 마음이 무거웠어요.` : '(시험용 대답) 네, 그래요.';
  }
  if (cfg.provider === 'anthropic') {
    const d = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01' }, {
      model: cfg.model, max_tokens: maxTokens, system: prompt.system, messages: [{ role: 'user', content: prompt.user }],
    });
    return (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  }
  if (cfg.provider === 'openai') {
    const d = await post('https://api.openai.com/v1/chat/completions', { authorization: `Bearer ${cfg.key}` }, {
      model: cfg.model, max_completion_tokens: maxTokens,
      messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
    });
    return d.choices?.[0]?.message?.content || '';
  }
  if (cfg.provider === 'gemini') {
    const d = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, { 'x-goog-api-key': cfg.key }, {
      systemInstruction: { parts: [{ text: prompt.system }] },
      contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
      generationConfig: { maxOutputTokens: maxTokens, temperature: 0.7 },
    });
    return (d.candidates?.[0]?.content?.parts || []).map((x) => x.text || '').join('');
  }
  throw new Error('AI 설정이 없어요.');
}
