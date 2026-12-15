// @ts-check
/**
 * 체험판(제출용 Demo HTML)인가 — `npm run build:demo`가 <meta name="sd-demo">를 넣는다.
 * 체험판은 학번·이름 없이 모든 단계에 들어갈 수 있고, 예시 학생의 탐험이 미리 채워져 있다.
 * 저장 키도 따로 써서(someones-day:demo:…) 같은 브라우저의 수업용 기록과 섞이지 않는다.
 */
export const DEMO = typeof document !== 'undefined' && !!document.querySelector?.('meta[name="sd-demo"]');

/** 저장 키 앞부분 */
export const NS = DEMO ? 'someones-day:demo' : 'someones-day';
