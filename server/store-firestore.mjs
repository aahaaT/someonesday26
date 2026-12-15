// Firestore 저장소 — Firebase Cloud Functions에서 쓴다(Admin SDK라서 보안 규칙과 상관없이 서버만 읽고 쓴다).
// 키(c/3-2/g/기기)를 문서 하나로 두고, 값은 JSON 글로 넣는다(Firestore의 배열·undefined 제약을 피하려고).
//   컬렉션: someones-day / 문서 id: 키를 encodeURIComponent 한 것 / 필드: k(키), j(JSON 글), at(저장 시각)
// 앞부분이 같은 키 목록은 k 필드의 범위 검색으로 찾는다(단일 필드 색인은 Firestore가 자동으로 만든다).

const enc = (key) => encodeURIComponent(key).replace(/\./g, '%2E'); // 문서 id에는 '/'와 '.'만으로 된 이름을 못 쓴다
const parse = (j) => { try { return JSON.parse(j); } catch { return null; } };

/**
 * @param {any} db firebase-admin의 getFirestore() 결과
 * @param {string} [name]
 * @returns {import('./store-memory.mjs').KV}
 */
export function firestoreStore(db, name = 'someones-day') {
  const col = db.collection(name);
  const range = (prefix) => col.where('k', '>=', prefix).where('k', '<', prefix + '\uf8ff');
  return {
    async get(key) { const s = await col.doc(enc(key)).get(); return s.exists ? parse(s.get('j')) : null; },
    async setJSON(key, v) { await col.doc(enc(key)).set({ k: key, j: JSON.stringify(v), at: Date.now() }); return { modified: true }; },
    async delete(key) { await col.doc(enc(key)).delete(); },
    async list({ prefix = '' } = {}) { const q = await range(prefix).get(); return { blobs: q.docs.map((d) => ({ key: d.get('k') })) }; },
    async listJSON(prefix) { const q = await range(prefix).get(); return q.docs.map((d) => ({ key: d.get('k'), data: parse(d.get('j')) })); },
  };
}
