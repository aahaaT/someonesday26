// 메모리 저장소 — 내 컴퓨터(npm run dev)와 테스트에서 쓴다. Firebase에서는 store-firestore.mjs.
// 저장소는 get/setJSON/delete/list 네 가지만 같은 모양으로 맞춘다.

/** @typedef {{ get(key:string, opt?:{type:'json'}):Promise<any>, setJSON(key:string, v:any):Promise<any>, delete(key:string):Promise<any>, list(opt?:{prefix?:string}):Promise<{blobs:{key:string}[]}>, listJSON?(prefix:string):Promise<{key:string, data:any}[]> }} KV */

/** @returns {KV} */
function memoryStore() {
  const m = new Map();
  return {
    async get(key) { return m.has(key) ? structuredClone(m.get(key)) : null; },
    async setJSON(key, v) { m.set(key, structuredClone(v)); return { modified: true }; },
    async delete(key) { m.delete(key); },
    async list({ prefix = '' } = {}) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).sort().map((key) => ({ key })) }; },
  };
}

let mem = null;
/** 개발 서버·테스트가 함께 쓰는 하나의 메모리 저장소 */
export const sharedMemoryStore = () => (mem ||= memoryStore());
/** 테스트에서 저장소를 비울 때 */
export function resetMemoryStore() { mem = null; }
