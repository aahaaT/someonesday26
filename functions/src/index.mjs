// Firebase Cloud Functions 진입점 — /api/** 요청을 server/handle.mjs로 넘긴다.
// 배포할 때 scripts/build-functions.mjs가 이 파일과 서버·데이터 코드를 functions/lib/index.js 한 파일로 묶는다
// (Firebase는 functions 폴더만 올리므로 바깥 폴더 코드를 미리 묶어 둔다).
//
// 비밀값(Secret Manager, 처음 한 번 firebase functions:secrets:set 으로 넣기)
//   TEACHER_PASSWORD  교사 화면 비밀번호
//   AI_API_KEY        AI 키 (AI를 안 쓰면 none)
// 그 밖의 설정은 functions/.env (AI_PROVIDER, AI_MODEL, CLASS_CODES, AI_DAILY_LIMIT, AI_CLASS_DAILY_LIMIT)
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { handle } from '../../server/handle.mjs';
import { firestoreStore } from '../../server/store-firestore.mjs';

initializeApp();
const store = firestoreStore(getFirestore());
const TEACHER_PASSWORD = defineSecret('TEACHER_PASSWORD');
const AI_API_KEY = defineSecret('AI_API_KEY');

export const api = onRequest(
  { region: 'asia-northeast3', secrets: [TEACHER_PASSWORD, AI_API_KEY], timeoutSec: 30, memory: '256MiB', maxInstances: 10, invoker: 'public' },
  async (req, res) => {
    const method = req.method.toUpperCase();
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === 'string') headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(', '));
    }
    const body = method === 'GET' || method === 'HEAD' ? undefined : req.rawBody;
    const url = `https://${req.get('host') || 'localhost'}${req.originalUrl || req.url}`;
    const r = await handle(new Request(url, { method, headers, body }), process.env, store);
    res.status(r.status);
    r.headers.forEach((v, k) => res.set(k, v));
    res.send(Buffer.from(await r.arrayBuffer()));
  },
);
