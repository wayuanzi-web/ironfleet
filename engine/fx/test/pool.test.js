// 粒子池：裝得下 4,000 片、由遠到近、出生只寫一次、位置照公式。烘好的明暗圖每次一樣。不碰畫面。
import test from 'node:test';
import assert from 'node:assert/strict';
import { F, KIND, SHARE, birth, makePool, where } from '../draw/pool.js';
import { HIGH, WIDE, bake } from '../draw/bake.js';
import { stream } from '../rand.js';
const FULL = 4000, EYE = [3, 12, 90], FWD = [0.28, -0.1, -0.954];
/** 隨便撒滿：前後左右、快慢、輕重都有 */
function filled() {
  const pool = makePool(FULL), r = stream(11), all = /** @type {any[]} */ (new Array(FULL)); pool.at(0);
  for (const [room, { n, from }] of Object.entries(pool.rooms)) for (let i = 0; i < n; i++) {
    const b = birth({ kind: KIND.puff, t: 0, life: 20 + r() * 20, x: r() * 400 - 200, y: r() * 60, z: r() * 400 - 200, vx: r() * 30 - 15, vy: r() * 20, vz: r() * 30 - 15, wx: 5, wz: -3, k: i % 3 ? r() * 2 : 0, g: i % 5 ? 0 : 1, rise: r() * 20, q: 0.3, s0: 1, s1: 4, seed: r() });
    assert.ok(pool.add(b, /** @type {any} */ (room), 2)); all[from + i] = b;
  }
  return { pool, all };
}
test('4,000 片全部排進同一次，一片不多、一片不少', () => {
  const { pool } = filled(); assert.equal(Object.values(SHARE).reduce((a, b) => a + b), FULL); assert.equal(pool.draw(1, EYE, FWD), FULL); assert.equal(new Set(pool.order.subarray(0, FULL)).size, FULL); assert.equal(pool.stat.lost, 0);
});
test('排好的先後由遠到近；片在飛、鏡頭在轉也一樣', () => {
  const { pool, all } = filled();
  for (const [t, fwd] of /** @type {const} */ ([[0.5, FWD], [3, [0, 0, -1]], [9, [0.8, 0, 0.6]]])) {
    const n = pool.draw(t, EYE, fwd); assert.ok(n > 3500); let last = Infinity;
    for (let i = 0; i < n; i++) { const p = where(all[pool.order[i]], t), d = (p[0] - EYE[0]) * fwd[0] + (p[1] - EYE[1]) * fwd[1] + (p[2] - EYE[2]) * fwd[2]; assert.ok(Math.max(0, d) <= last + 0.35, `第 ${i} 片 ${d} 排在 ${last} 後面`); last = Math.max(0, d); }
  }
});
test('出生寫一次，之後一格都不重寫；有新的才送那幾列', () => {
  const { pool } = filled(); pool.draw(0.1, EYE, FWD); assert.ok(pool.takeFresh().length); const wrote = pool.stat.wrote, copy = pool.data.slice();
  for (let i = 1; i < 60; i++) { pool.draw(0.1 + i / 60, EYE, FWD); assert.deepEqual(pool.takeFresh(), []); } assert.equal(pool.stat.wrote, wrote); assert.deepEqual(pool.data, copy);
  const p = makePool(200); p.at(0); p.takeFresh(); p.add(birth({ t: 0, life: 2, s0: 1, s1: 1 }), 'own', 2); assert.deepEqual(p.takeFresh(), [[0, 1]]); assert.equal(p.data[1], 2); assert.equal(p.data.length % F, 0);
});
test('風的方向相反，位置就往相反的方向偏；同樣的時刻不管分幾格走都在同一個地方', () => {
  const go = (/** @type {number} */ w) => where(birth({ t: 0, life: 9, vy: 4, wx: w, k: 1.2, rise: 6 }), 5), [a, b, c] = [go(7), go(-7), go(0)]; assert.ok(a[0] > 20 && Math.abs(a[0] + b[0]) < 1e-9 && c[0] === 0); assert.equal(a[1], b[1]);
});
test('明暗圖：每次算都一樣；朝光的那一面比背光的亮', () => {
  const a = bake(), b = bake(); assert.deepEqual(a, b); assert.equal(a.a.length, WIDE * HIGH * 4); let right = 0, left = 0, n = 0;
  for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) { const i = (y * WIDE + x) * 4; if (a.a[i + 3] < 60 || x % 128 < 80) continue; right += a.a[i]; left += a.b[i]; n++; } assert.ok(n > 5000); assert.ok(right > left * 1.3, `${right / n} ${left / n}`);
});
