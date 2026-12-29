import test from 'node:test';
import assert from 'node:assert/strict';
import { applyLayers, applyOne, look } from './patch.js';

const base = () => ({ list: [{ id: 'a', n: 1 }, { id: 'b', n: 2 }], sky: { sea: 1 } });

test('同一格被四層改，結果是最後一層；蓋掉的都列出來', () => {
  const root = base();
  const r = applyLayers(root, [2, 3, 4, 5].map((to, i) => ({ name: `L${i + 1}`, patch: [{ set: 'sky.sea', to }] })));
  assert.equal(root.sky.sea, 5);
  assert.deepEqual(r.bad, []);
  assert.deepEqual(r.covers.filter((c) => c.by === 'L4').map((c) => c.over), ['L1', 'L2', 'L3']);
});
test('同一層兩筆改到同一格會擋，說出是第幾筆；一個在另一個裡面也算', () => {
  const twice = (p) => applyLayers(base(), [{ name: 'L', patch: p }]).bad;
  assert.match(twice([{ set: 'sky.sea', to: 2 }, { set: 'sky.sea', to: 3 }])[0].say, /第 1 筆/);
  assert.equal(twice([{ set: 'sky', to: {} }, { set: 'sky.sea', to: 3 }])[0].path, 'L.1');
  assert.equal(twice([{ add: 'list', item: { id: 'c' } }, { add: 'list', item: { id: 'd' } }]).length, 0);
  assert.equal(twice([{ add: 'list', item: { id: 'c' } }, { set: 'list.c.n', to: 1 }]).length, 1);
});
test('清單用名字找，不看位置', () => {
  const root = base();
  assert.equal(applyOne(root, { remove: 'list.a' }), null);
  assert.equal(applyOne(root, { set: 'list.b.n', to: 9 }), null);
  assert.equal(look(root, 'list.b.n'), 9);
});
test('做不到的說原因，不丟例外', () => {
  assert.match(applyOne(base(), { set: 'nope.sea', to: 1 }), /走不到/);
  assert.match(applyOne(base(), { remove: 'sky.wind' }), /沒有/);
  assert.match(applyOne(base(), { add: 'sky', item: 1 }), /不是清單/);
  assert.match(applyOne(base(), { add: 'list', item: { id: 'a' } }), /已經有/);
});
