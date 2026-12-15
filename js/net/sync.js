// @ts-check
/** 학생 진행 요약을 서버로 보내기(수업 코드가 있고 서버가 있을 때만). 잦은 저장은 3초씩 모아서 한 번에. */
import { health, api } from './api.js';
import { studentSnapshot } from '../core/progress.js';

let timer = 0;
let last = '';

/**
 * @param {() => any} getS 앱 상태
 * @param {() => any} getCur 지금 탐험 중인 인물 정보 {scen, persona, pages, sess} 또는 null
 */
export function scheduleSync(getS, getCur) {
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    const S = getS();
    if (!S.classCode) return;
    const h = await health();
    if (!h) return;
    const snap = studentSnapshot(S, getCur());
    const key = JSON.stringify({ ...snap, at: 0 });
    if (key === last) return; // 바뀐 게 없으면 보내지 않음
    const res = await api.progress(S.classCode, snap);
    if (!res.error) last = key;
  }, 3000);
}
