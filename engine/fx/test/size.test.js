// 大小算式：給多少炸藥、多深，算出多大。數字照效果的大小表。
import test from 'node:test';
import assert from 'node:assert/strict';
import { blaze, capped, fireLevel, measure, plume, shakeOf, under } from '../director/size.js';
/** 只給測試用的倍數表：值和正式的那一份分開，那一份由 test/fx/ 對 */
const K = { all: 1, own: 1.6, ball: { radiusS: 1.5, sec: 0.3, secPerS: 0.03, maxSec: 1.2 }, powder: { radiusS: 1.3, sec: 1, columnR: 10, columnMaxM: 400 }, fuel: { diameter: 5.8, sec: 0.45, burn: { air: 0.5, ground: 0.3 } }, wave: { radiusS: 6, sec: [0.1, 0.4], seaS: 4 }, crater: { widthS: 0.8, buried: 1.5, buriedM: 1 }, smokeTopS: 12, chips: { rangeS: 40, maxM: 400 }, calMmPerS: 60, shakeR: 25,
  water: { airM: 10, bubbleR: 3.4, bubbleT: 2.1, refKg: 270, heightM: 60, heightPow: 0.3, rootM: 9, bands: [{ name: 'shallow', to: 0.3, h: 0.8, w: 1.2 }, { name: 'best', to: 1.2, h: 1, w: 1 }, { name: 'deep', to: 3, h: 0.3, w: 1.6, wait: 0.5 }] }, falling: { mjPerKg: 4.2, share: 0.3, h: 1.4, w: 0.6 }, medium: { surface: 0.5, concrete: 0.8 } };
const spec = /** @type {any} */ ({ id: 'blast.x', drive: { by: 'chargeKg', def: 100, min: 0.05, max: 5000 }, lenS: 10 }), near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);

test('炸藥八倍，火球、煙、焦痕兩倍', () => { const a = measure(spec, { chargeKg: 10 }, K), b = measure(spec, { chargeKg: 80 }, K); for (const k of /** @type {const} */ (['S', 'ballM', 'topM', 'craterM', 'waveM', 'L'])) near(b[k] / a[k], 2); assert.ok(b.ballSec > a.ballSec); });
test('沒給、給 0、給負的都用預設；超過上下限就夾住', () => { const d = measure(spec, {}, K).kg; assert.equal(d, 100); for (const chargeKg of [0, -5, NaN]) assert.equal(measure(spec, { chargeKg }, K).kg, 100); assert.equal(measure(spec, { chargeKg: 1e9 }, K).kg, 5000); assert.equal(measure(spec, { chargeKg: 1e-6 }, K).kg, 0.05); });
test('每一種大小來源都算得出有限的正數', () => {
  for (const by of ['chargeKg', 'powder', 'fuelKg', 'massKg', 'calMm', 'sizeM', 'fixed']) for (const medium of /** @type {const} */ (['air', 'surface', 'under', 'ground', 'skin', 'inside'])) {
    const z = measure({ ...spec, drive: { by, def: 40 } }, { medium, depthM: 12, vel: [0, -200, 0], massKg: 300, fuelKg: 50 }, K); for (const [k, v] of Object.entries(z)) if (typeof v === 'number') assert.ok(Number.isFinite(v) && v >= 0, `${by} ${medium} ${k}＝${v}`); assert.ok(z.ballM > 0 && z.L > 0);
  }
});
test('水裡：越深氣泡越小、縮得越快；太深的水柱矮、晚一點才冒出來', () => {
  const a = under(100, 2, K), b = under(100, 60, K); assert.ok(a.bubbleM > b.bubbleM && a.periodSec > b.periodSec); assert.equal(a.band.name, 'shallow'); assert.equal(b.band.name, 'deep');
  const p = plume(270, 5, K), q = plume(270, 60, K); assert.ok(p.heightM > q.heightM * 2); assert.equal(p.waitSec, 0); assert.ok(q.waitSec > 0); assert.ok(plume(800, 5, K).heightM > p.heightM);
});
test('天上掉下來的彈，水柱比較瘦高；沒有炸藥的也濺得起水', () => {
  const a = plume(50, 0, K), b = plume(50, 0, K, true); assert.ok(b.heightM > a.heightM && b.rootM < a.rootM);
  const z = measure({ ...spec, drive: { by: 'massKg', def: 400 } }, { massKg: 400, vel: [0, -200, 0], medium: 'surface' }, K); assert.ok(z.plumeM > 5);
});
test('給玩家加強過的彈，畫面最多大到原來的 1.6 倍；沒說原來多少就照實', () => { near(capped(1e6, 100, K), 100 * 1.6 ** 3); assert.equal(capped(200, 100, K), 200); assert.equal(capped(200, undefined, K), 200); });
test('油還很多的時候，多一團大的火', () => { const a = measure(spec, { chargeKg: 100 }, K), b = measure(spec, { chargeKg: 100, fuelKg: 2000 }, K); assert.ok(b.ballM > a.ballM * 2 && b.fuel > 0.9 && a.fuel === 0); });
test('震動：越遠越小，25 倍火球半徑以外沒有', () => { assert.equal(shakeOf(0, 7, K), 1); assert.ok(shakeOf(50, 7, K) > shakeOf(100, 7, K)); assert.equal(shakeOf(25 * 7, 7, K), 0); assert.equal(shakeOf(10, 0, K), 0); });
test('火勢分五級，級和級之間不跳', () => { assert.deepEqual([0, 0.1, 0.3, 0.5, 0.8, 1].map(fireLevel), [0, 1, 2, 3, 4, 5]); let was = blaze(0); for (let f = 0.001; f <= 1; f += 0.001) { const b = blaze(f); b.forEach((v, i) => { assert.ok(v >= was[i] - 1e-9); assert.ok(v - was[i] < [0.05, 4, 0.02][i]); }); was = b; } });
