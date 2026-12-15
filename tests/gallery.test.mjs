// 갤러리 순수 로직 테스트 — 반응 세기, 내 글 보호, 믿을 수 없는 데이터 정리
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../data/index.js';
import { generateCast } from '../js/core/persona.js';
import { REACTIONS, entryFromSession, entryProblems, cleanGalleryDoc, cleanReactionDoc, toggleReaction, buildCards, viewCards, upsertEntry, removeEntry, pruneReactions, cardKey, docFromShare } from '../js/core/gallery.js';

const scen = SCENARIOS[0];
const p = generateCast(scen, 7)[0];
const def = { user: '우기에 혼자 잎을 말리는 농부', need: '비가 와도 잎을 말리는 것', insight: '소나기가 잦아 잎이 썩기' };

test('보고서 → 갤러리 항목: POV 문장을 만들고 빈칸을 잡는다', () => {
  const e = entryFromSession(scen, p, def, 1000);
  assert.equal(e.scen, scen.code);
  assert.match(e.pov, /필요하다\. 왜냐하면 .*때문이다\.$/);
  assert.equal(e.at, 1000);
  assert.deepEqual(entryProblems(e), []);
  assert.equal(entryProblems(entryFromSession(scen, p, { user: '', need: 'x', insight: '' })).length, 2);
});

test('반응: 켜고 끄기, 내 글에는 못 단다, 모르는 반응은 무시', () => {
  let m = {};
  m = toggleReaction(m, 'bob|LA', 'feel', 'me');
  m = toggleReaction(m, 'bob|LA', 'idea', 'me');
  assert.deepEqual(m['bob|LA'], ['feel', 'idea']);
  m = toggleReaction(m, 'bob|LA', 'feel', 'me');
  assert.deepEqual(m['bob|LA'], ['idea']);
  m = toggleReaction(m, 'bob|LA', 'idea', 'me');
  assert.equal(m['bob|LA'], undefined, '다 끄면 키도 지운다');
  assert.deepEqual(toggleReaction({}, 'me|LA', 'feel', 'me'), {}, '내 글');
  assert.deepEqual(toggleReaction({}, 'bob|LA', 'like', 'me'), {}, '정해진 이모티콘만');
});

test('카드 만들기: 사람마다 한 번씩만 세고, 자기 글에 단 반응은 세지 않는다', () => {
  const e = entryFromSession(scen, p, def, 10);
  const gdocs = [{ id: 'bob', data: { nick: '밥', room: '3-1', entries: { LA: e } } }, { id: 'me', data: { nick: '나', entries: { LA: { ...e, at: 20 } } } }];
  const rdocs = [
    { id: 'amy', data: { r: { 'bob|LA': ['feel', 'feel', 'idea', 'hack'], 'me|LA': ['fire'] } } },
    { id: 'bob', data: { r: { 'bob|LA': ['feel'], 'me|LA': ['feel'] } } }, // 자기 글 반응은 무시
    { id: 'me', data: { r: { 'bob|LA': ['ask'] } } }, // 내 문서는 myReact로 대체
  ];
  const cards = buildCards(gdocs, rdocs, 'me', { 'bob|LA': ['feel'] });
  const bob = cards.find((c) => c.uid === 'bob'), mine = cards.find((c) => c.mine);
  assert.deepEqual(bob.counts, { feel: 2, idea: 1 });
  assert.equal(bob.total, 3);
  assert.deepEqual(bob.my, ['feel']);
  assert.deepEqual(mine.counts, { fire: 1, feel: 1 });
  assert.equal(viewCards(cards, { sort: 'react' })[0].uid, 'bob');
  assert.equal(viewCards(cards, { sort: 'new' })[0].uid, 'me');
  assert.equal(viewCards(cards, { room: '3-1' }).length, 1);
  assert.equal(viewCards(cards, { scen: 'MN' }).length, 0);
});

test('다른 사람이 쓴 데이터는 정리해서 쓴다(이상한 키·긴 글·잘못된 형식)', () => {
  const long = '가'.repeat(500);
  const d = cleanGalleryDoc({ nick: long, room: 7, entries: { LA: { u: long, nd: '물', i: '이유' }, bad: { u: 'x' }, MN: 'nope', SE: { pov: '' } }, extra: 1 });
  assert.equal(d.nick.length, 12);
  assert.equal(d.room, '');
  assert.deepEqual(Object.keys(d.entries), ['LA']);
  assert.ok(d.entries.LA.u.length <= 90);
  assert.deepEqual(cleanGalleryDoc(null).entries, {});
  assert.deepEqual(cleanReactionDoc({ r: { 'a|LA': ['feel', 'x'], nokey: ['feel'], 'b|LA': 'feel' } }), { 'a|LA': ['feel'] });
});

test('내 문서: 고쳐도 처음 올린 시각은 지키고, 내리면 그 항목만 빠진다', () => {
  const e = entryFromSession(scen, p, def, 100);
  let doc = upsertEntry(null, e, { nick: '지민', room: '3-2' }, 100);
  doc = upsertEntry(doc, { ...e, nd: '비가 와도 잎을 빨리 말리는 것' }, { nick: '지민', room: '3-2' }, 900);
  assert.equal(doc.entries.LA.at, 100);
  assert.equal(doc.entries.LA.up, 900);
  assert.match(doc.entries.LA.pov, /빨리 말리는 것이 필요하다/);
  assert.deepEqual(Object.keys(removeEntry(doc, 'LA').entries), []);
});

test('지워진 글의 반응은 정리하고, 공유 코드로 읽기 전용 문서를 만든다', () => {
  assert.deepEqual(pruneReactions({ 'a|LA': ['feel'], 'b|LA': ['idea'] }, new Set([cardKey('a', 'LA')])), { 'a|LA': ['feel'] });
  const doc = docFromShare({ n: '예시 학생 A', u: def.user, nd: def.need, i: def.insight, t: 5 }, scen, p);
  assert.equal(doc.nick, '예시 학생 A');
  assert.ok(doc.entries[scen.code].pov);
  assert.equal(docFromShare({ n: 'x', u: '', nd: '', i: '' }, scen, p), null);
  assert.equal(REACTIONS.length, 6);
  assert.ok(!REACTIONS.some((r) => r.id === 'like'), '좋아요 대신 여러 감정 이모티콘');
});
