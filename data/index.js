// 시나리오 레지스트리 — 새 공학 문제를 추가하려면 파일을 만들고 여기에 한 줄 추가
import laosDryer from './scenarios/laos-dryer.js';
import mongoliaFarm from './scenarios/mongolia-farm.js';
import laosStove from './scenarios/laos-stove.js';
import ugandaRain from './scenarios/uganda-rain.js';
import indiaEnergy from './scenarios/india-energy.js';
import seoulEnergy from './scenarios/seoul-energy.js';
import seoulWaste from './scenarios/seoul-waste.js';

export const SCENARIOS = [laosDryer, mongoliaFarm, laosStove, ugandaRain, indiaEnergy, seoulEnergy, seoulWaste];

/** @param {string} id */
export function getScenario(id) {
  return SCENARIOS.find((s) => s.id === id || s.code === id) || null;
}

/** 공통 출처(앱 하단·보고서에 표시) */
export const COMMON_SOURCES = [
  { title: '적정기술 공학적 문제 예제(문제 상황·탐구 질문 원문) — 2026-2 융합교육을 위한 기초 프로그래밍 수업 자료', url: '' },
  { title: '교육부 고시 제2022-33호 [별책 10] 실과(기술·가정)/정보과 교육과정', url: 'https://ncic.re.kr' },
  { title: 'Stanford d.school — Design Thinking Bootleg (POV·HMW 도구)', url: 'https://dschool.stanford.edu/resources/design-thinking-bootleg' },
];
