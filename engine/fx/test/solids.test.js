// 碎片與水柱的軌跡：純算式，不開畫面。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stream } from '../rand.js';
import { SHAPE, chipAt, makeSolids, toss, towerSec, towerTop } from '../draw/solids.js';
const hill = (/** @type {number} */ x, /** @type {number} */ z) => 3 + 2 * Math.sin(x / 9) + z * 0.05, near = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ d, /** @type {string} */ m) => assert.ok(Math.abs(a - b) <= d, `${m}：${a} 和 ${b}`);
const throwOne = (/** @type {number} */ i, /** @type {any} */ o = {}) => { const rnd = stream(i + 1), a = rnd() * 6.28; return toss({ t: 0, p: [0, hill(0, 0) + 0.5, 0], v: [Math.cos(a) * 20 * rnd(), 5 + 25 * rnd(), Math.sin(a) * 20 * rnd()], wind: [2, 0, 0], drag: 0.2, shape: i % 4, size: 0.3, rgb: [0.1, 0.1, 0.1], rest: 5, wet: false, room: 1, level: hill, rnd, ...o }); };

test('碎片落在地面上：碰到的那一刻就在地面，飛的時候不穿過去，停住以後不動、不浮空', () => {
  for (let i = 0; i < 300; i++) {
    const c = throwOne(i); assert.ok(c.hit !== null && c.hit > 0, `第 ${i} 塊沒落地`); const hit = /** @type {number} */ (c.hit), at = chipAt(c, hit); near(at[1], hill(at[0], at[2]), 0.05, `第 ${i} 塊落點`);
    for (let s = 0; s < hit; s += 0.05) { const q = chipAt(c, s); assert.ok(q[1] > hill(q[0], q[2]) - 0.06, `第 ${i} 塊在 ${s} 秒穿到地下`); }
    for (const s of [c.t2 + 0.01, c.t2 + 1, c.t2 + 4]) { const q = chipAt(c, s); near(q[1], hill(q[0], q[2]), 1e-6, `第 ${i} 塊停住的高度`); assert.deepEqual(q, chipAt(c, c.t2 + 2)); }
  }
});
test('彈一下的那一段接得上：前後 1 毫秒差不到 10 公分', () => { for (let i = 0; i < 100; i++) { const c = throwOne(i); for (const s of [/** @type {number} */ (c.hit), c.t2]) { const a = chipAt(c, s - 5e-4), b = chipAt(c, s + 5e-4); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.1, `第 ${i} 塊在 ${s} 秒跳了一下`); } } });
test('落水：鋼板一下就不見，木頭浮著', () => {
  const go = (/** @type {number} */ shape) => throwOne(5, { shape, wet: true, level: () => 0, p: [0, 1, 0], rest: 40 }), steel = go(SHAPE.plate), wood = go(SHAPE.wood);
  assert.ok(steel.life - /** @type {number} */ (steel.hit) < 0.5); assert.ok(wood.life - /** @type {number} */ (wood.hit) >= 40);
});
test('水柱照重力：最高剛好是 H，到頂的時間是 √(2H/g)，掉下來一樣久', () => { for (const H of [2, 15, 60]) { const up = Math.sqrt(2 * H / 9.8); near(towerTop(H, up), H, H * 1e-9, '頂'); near(towerSec(H), up * 2, 1e-9, '全程'); for (const s of [0.2, 0.7]) near(towerTop(H, up * (1 - s)), towerTop(H, up * (1 + s)), H * 1e-9, '上下對稱'); } });
test('名額滿了先讓不重要的；同一刻問兩次一樣；倒回去也一樣', () => {
  const S = makeSolids({ chips: 40, towers: 4, shells: 4 }); for (let i = 0; i < 30; i++) S.chip({ ...throwOne(i), level: 3 }); for (let i = 0; i < 200; i++) S.chip({ ...throwOne(i), level: 1 });
  const eye = [0, 10, 50], a = S.draw(0.5, eye).chips, first = S.rows.chips.slice(0, a * 16); assert.ok(a <= 40 && a >= 30); S.draw(1, eye); const b = S.draw(0.5, eye).chips; assert.equal(a, b); assert.deepEqual(S.rows.chips.slice(0, b * 16), first); for (const v of first) assert.ok(Number.isFinite(v));
  S.clear(); assert.equal(S.draw(0.6, eye).chips, 0);
});
