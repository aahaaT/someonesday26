// @ts-check
/**
 * 룰렛 인물(페르소나) 생성 — 시드만 같으면 언제나 같은 사람들이 나온다.
 * 규칙
 *  1. 룰렛 칸 수 = 그 문제의 직업 수(6~8). 한 룰렛의 사람들은 모두 직업이 다르다.
 *  2. 취미는 직업마다 어울리는 것(job.hobbies)에서만 고르고, 한 룰렛 안에서 겹치지 않게 짝짓는다.
 *  3. 나이는 직업의 나이 범위(job.ageRange, 없으면 나이대 기본값) 안에서 정한다.
 *  4. 이름도 겹치지 않고, 이름의 성별과 인물의 성별이 맞는다.
 *  5. 룰렛은 아직 나오지 않은 직업의 사람에게 먼저 멈춘다(spinTarget).
 */
import { mulberry32, hash32, pick, intIn, shuffle, encodeSeed, decodeSeed } from './rng.js';

export const AGE = { child: [10, 15], teen: [16, 19], adult: [24, 55], elder: [62, 81] };
export const GROUP_LABEL = { child: '어린이·청소년', teen: '청소년', adult: '어른', elder: '어르신' };
/** 룰렛 칸 수의 최댓값(인물 코드 끝자리 1~8) */
export const MAX_CAST = 8;
/** 이 문제의 룰렛 칸 수 */
export const castSize = (scen) => Math.min(scen.jobs.length, MAX_CAST);

/**
 * @typedef {{ code:string, scenId:string, idx:number, name:string, g:'f'|'m', group:'child'|'teen'|'adult'|'elder',
 *   age:number, jobId:string, jobName:string, hobbyId:string, hobbyName:string,
 *   hat:string, item:string, coat:boolean, title:string }} Persona
 */

/** 이름 + 호칭 (어린이·청소년: 이름, 어른: ○○ 씨, 어르신: ○○ 할머니/할아버지) */
function titled(name, group, g) {
  if (group === 'adult') return `${name} 씨`;
  if (group === 'elder') return `${name} ${g === 'f' ? '할머니' : '할아버지'}`;
  return name;
}

/** 이 직업의 사람이 가질 수 있는 취미인가(직업마다 그 사람의 하루에 어울리는 취미만 묶어 둔다) */
export function hobbyAllowed(h, job) {
  return !job.hobbies || job.hobbies.includes(h.id);
}

/** 취미를 겹치지 않게 짝짓기 — 고를 수 있는 취미가 적은 사람부터 정한다 */
function matchHobbies(rnd, scen, jobs) {
  const pool = shuffle(rnd, scen.hobbies);
  const order = jobs.map((j, i) => i).sort((a, b) => pool.filter((h) => hobbyAllowed(h, jobs[a])).length - pool.filter((h) => hobbyAllowed(h, jobs[b])).length);
  const used = new Set();
  const out = new Array(jobs.length);
  for (const i of order) {
    const ok = pool.filter((h) => hobbyAllowed(h, jobs[i]));
    const free = ok.filter((h) => !used.has(h.id));
    const h = free.length ? free[0] : ok[0];
    used.add(h.id);
    out[i] = h;
  }
  return out;
}

/**
 * @param {any} scen 시나리오 데이터
 * @param {number} seed 32비트 시드
 * @returns {Persona[]}
 */
export function generateCast(scen, seed) {
  const rnd = mulberry32((hash32(scen.id) ^ seed) >>> 0);
  const jobs = shuffle(rnd, scen.jobs).slice(0, castSize(scen));
  const hobbies = matchHobbies(rnd, scen, jobs);
  const avail = { f: scen.names.filter(([, g]) => g === 'f').length, m: scen.names.filter(([, g]) => g === 'm').length };
  const count = { f: 0, m: 0 };
  jobs.forEach((j) => { if (j.g) count[j.g]++; });
  const usedNames = new Set();
  return jobs.map((job, idx) => {
    const group = job.group;
    let g = job.g;
    if (!g) {
      g = rnd() < 0.5 ? 'f' : 'm';
      if (count[g] >= avail[g]) g = g === 'f' ? 'm' : 'f'; // 이름이 모자라지 않게 성별 균형
      count[g]++;
    }
    const pool = scen.names.filter(([n, ng]) => ng === g && !usedNames.has(n));
    const [name] = pick(rnd, pool.length ? pool : scen.names.filter(([n]) => !usedNames.has(n)));
    usedNames.add(name);
    const [a0, a1] = job.ageRange || AGE[group];
    const hobby = hobbies[idx];
    return {
      code: `${scen.code}-${encodeSeed(seed)}-${idx + 1}`,
      scenId: scen.id, idx, name, g, group,
      age: intIn(rnd, a0, a1),
      jobId: job.id, jobName: job.name,
      hobbyId: hobby.id, hobbyName: hobby.name,
      hat: job.attire?.hat || 'none', item: job.attire?.item || 'none', coat: !!job.attire?.coat,
      title: titled(name, group, g),
    };
  });
}

/**
 * 룰렛이 멈출 칸 — 시드와 '몇 번째 돌림'으로 정해져 재현할 수 있다.
 * cast와 seen(이미 나온 직업 id 목록)을 주면 아직 안 나온 직업의 사람에게만 멈춘다.
 * 모두 한 번씩 나왔으면 다시 전체에서 고르되, 바로 전에 나온 사람은 피한다.
 * @param {number} seed
 * @param {number} spinNo
 * @param {Persona[]} [cast]
 * @param {string[]} [seen]
 */
export function spinTarget(seed, spinNo, cast, seen = []) {
  const r = mulberry32(hash32(`${seed}:${spinNo}`))();
  if (!cast) return Math.floor(r * MAX_CAST);
  const all = cast.map((_, i) => i);
  let cand = all.filter((i) => !seen.includes(cast[i].jobId));
  if (!cand.length) {
    const last = seen.at(-1);
    cand = all.filter((i) => cast[i].jobId !== last);
  }
  return cand[Math.floor(r * cand.length)];
}

/** 룰렛이 멈춘 뒤 '나온 직업' 목록 갱신 — 한 바퀴(total명)를 다 돌면 새로 시작 */
export function markSeen(seen = [], jobId, total = MAX_CAST) {
  const uniq = [...new Set(seen)];
  if (uniq.length >= total) return [jobId];
  return uniq.includes(jobId) ? uniq : [...uniq, jobId];
}

/**
 * 인물 코드('LA-K7Q3MZ2-3') → Persona
 * @param {string} code
 * @param {(id:string)=>any} getScenario
 */
export function personaFromCode(code, getScenario) {
  const m = String(code).trim().toUpperCase().match(/^([A-Z]{2})-([0-9A-Z]+)-([1-8])$/);
  if (!m) return null;
  const scen = getScenario(m[1]);
  const seed = decodeSeed(m[2]);
  if (!scen || seed === null) return null;
  return generateCast(scen, seed)[+m[3] - 1] || null;
}
