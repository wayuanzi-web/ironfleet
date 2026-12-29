// 沉沒情境（sink.json 的 cases）：只有新增算小改；改舊的、刪舊的、同時動到別格，照舊要沉沒驗收。用 repo 裡翔鶴的真資料。
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const DIR = path.resolve(__dirname, '../../../packs/pacific/units/shokaku-1944-06');
const sink = () => JSON.parse(fs.readFileSync(path.join(DIR, 'sink.json'), 'utf8'));
const NEW = { name: '新情境', o: { tMax: 240 }, hits: [['tf', 0, 'torp', 1, 0, 12]] };
const judge = async (fn, was = () => {}) => { const { classify } = await import('../../models/lib/classify.mjs'); const a = sink(); was(a); const b = structuredClone(a); fn(b); return classify({ sink: a }, { sink: b }); };
const old = Object.keys(sink().cases);

test('只新增情境：小改，不必沉沒驗收，也不必簽收', async () => {
  assert.ok(old.length >= 2); const c = await judge((s) => { s.cases.extra1 = NEW; s.cases.extra2 = NEW; });
  assert.deepEqual([c.kind, c.sink, c.code], ['minor', false, null]); assert.deepEqual(c.items.map((i) => i.text), ['沉沒情境多了 extra1', '沉沒情境多了 extra2']);
  // 原本一個都沒有（大和）：空的，或整格沒寫
  for (const was of [(s) => { s.cases = {}; }, (s) => { delete s.cases; }]) assert.deepEqual([(await judge((s) => { s.cases = { first: NEW }; }, was))].map((x) => [x.kind, x.sink]), [['minor', false]]);
  // 只換先後順序：沒有變
  assert.equal((await judge((s) => { s.cases = Object.fromEntries(Object.entries(s.cases).reverse()); })).kind, 'look');
});
test('改了舊情境的任何一格：約定變更，要沉沒驗收；同時有新增也一樣', async () => {
  const last = (s) => s.cases[old[0]].hits.at(-1); const edits = [(s) => { s.cases[old[0]].name += '。'; }, (s) => { last(s)[last(s).length - 1] += 1; }, (s) => { s.cases[old[0]].more = 1; }, (s) => { s.cases[old[0]] = null; }];
  for (const edit of edits) for (const more of [() => {}, (s) => { s.cases.extra = NEW; }]) { const c = await judge((s) => { edit(s); more(s); }); assert.deepEqual([c.kind, c.sink], ['contract', true]); assert.match(c.items.map((i) => i.text).join(), new RegExp(`沉沒情境 ${old[0]} 改了`)); assert.match(c.code, /^C-/); }
  // 改得不一樣，簽收的代碼就不一樣
  assert.notEqual((await judge(edits[0])).code, (await judge(edits[1])).code);
});
test('刪掉、改名、整格不見、換成別的寫法：約定變更，要沉沒驗收', async () => {
  const [id] = old; for (const edit of [(s) => { delete s.cases[id]; }, (s) => { s.cases.renamed = s.cases[id]; delete s.cases[id]; }, (s) => { s.cases = {}; }, (s) => { delete s.cases; }, (s) => { s.cases = []; }, (s) => { s.cases = null; }]) { const c = await judge(edit); assert.deepEqual([c.kind, c.sink], ['contract', true]); }
  const none = await judge((s) => { delete s.cases; }, (s) => { s.cases = {}; }); assert.equal(none.kind, 'contract');
});
test('新增情境，同時動到沉沒資料的別格：照舊擋。每一格都試', async () => {
  const PROFILE = ['stations', 'levels', 'lengthM', 'beamWlM', 'draftM', 'z0', 'z1', 'deckMap']; const skip = ['id', 'generated', 'schema', 'cases', 'from', ...PROFILE]; let n = 0;
  for (const k of Object.keys(sink()).filter((q) => !skip.includes(q))) { const c = await judge((s) => { s.cases.extra = NEW; delete s[k]; if (k === 'compartments') s[k] = sink()[k].slice(1); if (k === 'turrets') s[k] = [{ id: 'T9', at: [0, 9, 0], tons: 900, r: 5 }]; }); assert.deepEqual([c.kind, c.sink], ['contract', true], k); n++; }
  assert.ok(n >= 15, String(n)); for (const edit of [(s) => { s.massT += 1; }, (s) => { s.draftM += 1; }, (s) => { s.from.kind = 'generic'; }, (s) => { s.compartments[0].to = []; }]) { const c = await judge((s) => { s.cases.extra = NEW; edit(s); }); assert.deepEqual([c.kind, c.sink], ['contract', true]); }
});
