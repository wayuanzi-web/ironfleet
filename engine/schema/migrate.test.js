import test from 'node:test';
import assert from 'node:assert/strict';
import { upgrade } from './migrate.js';
import { VERSIONS, STEPS } from './migrate/index.js';

// 假的升級：第 2 版把 speed 改名叫 maxSpeed，第 3 版把一個值改成清單
const opts = { versions: { ...VERSIONS, unit: 3 }, steps: { unit: { 1: ({ speed, ...x }) => ({ ...x, maxSpeed: speed }), 2: (x) => ({ ...x, tags: [x.tags] }) } } };

test('改名的格子，舊檔升得上來；一次升一版，原來那份不動', () => {
  const old = { id: 'a', schema: 1, speed: 9, tags: 'big' };
  const r = upgrade('unit', old, opts);
  assert.equal(JSON.stringify(r.file), JSON.stringify({ id: 'a', schema: 3, tags: ['big'], maxSpeed: 9 }));
  assert.deepEqual([r.from, r.to], [1, 3]);
  assert.deepEqual(old, { id: 'a', schema: 1, speed: 9, tags: 'big' });
});
test('已經是最新版的原樣交回', () => {
  const now = { id: 'a', schema: 3 };
  assert.equal(upgrade('unit', now, opts).file, now);
});
test('比引擎新的、少一段升級程式的，說清楚', () => {
  assert.throws(() => upgrade('unit', { schema: 4 }, opts), /只看得懂到第 3 版/);
  assert.throws(() => upgrade('unit', { schema: 1 }, { ...opts, steps: { unit: { 1: (x) => x } } }), /第 2 版升到第 3 版/);
  assert.throws(() => upgrade('nope', { schema: 1 }), /沒有格式/);
});
test('登記的版本，每一段升級程式都在', () => {
  for (const [f, v] of Object.entries(VERSIONS)) for (let i = 1; i < v; i++) assert.equal(typeof STEPS[f]?.[i], 'function', `${f} ${i}`);
});
