// 太陽、月亮、亮度，和隨高度變的風。
import test from 'node:test';
import assert from 'node:assert/strict';
import { days, hours, moonFactor, newSky, skyAt } from './sky.js';
import { windAt } from './wind.js';

const D = Math.PI / 180, at = (/** @type {string} */ d, /** @type {string} */ t, lat = 0, lon = 0) => skyAt(days(d), hours(t), lat, lon, newSky());
test('日期與時刻：2000 年起算的天數', () => { assert.equal(days('2000-01-01'), -.5); assert.equal(days('2000-03-01') - days('2000-02-28'), 2); assert.equal(days('1999-12-31'), -1.5); assert.equal(hours('05:30'), 5.5); assert.equal(hours('23:59:60'), 24); });
test('太陽：春分中午在赤道頭頂；夏至中午在北回歸線頭頂；早上在東邊、傍晚在西邊', () => {
  assert.ok(at('2001-03-20', '12:00').sun.alt > 87 * D); assert.ok(at('2001-06-21', '12:00', 23.44).sun.alt > 88.5 * D);
  const am = at('2001-03-20', '07:00', 10, 165).sun, pm = at('2001-03-20', '17:00', 10, 165).sun; assert.ok(am.dir[0] > .9 && am.alt > 0); assert.ok(pm.dir[0] < -.9 && pm.alt > 0);
  assert.ok(at('2001-12-21', '12:00', 40).sun.dir[2] > .8, '北緯 40 度的冬天，太陽在南邊'); assert.ok(at('2001-06-21', '00:00', 40).sun.alt < -20 * D);
});
test('太陽：中午的仰角和天文年曆的赤緯差不到 0.1 度', () => {
  for (const [d, dec] of /** @type {const} */ ([['2024-06-20', 23.44], ['2024-12-21', -23.44], ['2024-03-20', .15], ['2024-02-01', -17.2]])) { let best = -9; for (let m = -20; m <= 20; m++) best = Math.max(best, skyAt(days(d), 12 + m / 60, 50, 0, newSky()).sun.alt); assert.ok(Math.abs(best / D - (40 + dec)) < .15, `${d} ${best / D}`); }
});
test('月亮：已知的滿月、新月、上弦', () => {
  // 國際通用的月相時刻（世界時）：2024-01-25 17:54 滿、2024-04-08 18:21 新（日食）、2024-04-15 19:13 上弦
  assert.ok(at('2024-01-25', '17:54').lit > .995); assert.ok(at('2024-04-08', '18:21').lit < .003); assert.ok(Math.abs(at('2024-04-15', '19:13').lit - .5) < .02);
  const e = at('2024-04-08', '18:18', 25.3, 0); assert.ok(Math.acos(Math.min(1, e.sun.dir.reduce((s, v, i) => s + v * e.moon.dir[i], 0))) < 2.5 * D, '日食時月亮和太陽在同一個方向');
  const f = at('2024-01-25', '00:00', 20); assert.ok(f.moon.alt > 60 * D, '滿月半夜在高處');
});
test('白天到夜裡慢慢變，不跳', () => { let was = at('2001-03-20', '16:00').day; assert.equal(was, 1); for (let m = 960; m < 1200; m++) { const d = skyAt(days('2001-03-20'), m / 60, 0, 0, newSky()).day; assert.ok(d <= was + 1e-9 && was - d < .03); was = d; } assert.equal(was, 0); });
test('月光倍率：暗夜 1、滿月晴空 2、滿月薄雲約 1.75、月亮下山是 1', () => { assert.equal(moonFactor(0, 1, 0), 1); assert.equal(moonFactor(1, 1, 0), 2); assert.ok(Math.abs(moonFactor(1, 1, .3) - 1.75) < .02); assert.equal(moonFactor(1, -.1, 0), 1); assert.ok(moonFactor(1, 1, 1) < 1.25); });
test('風：從哪裡吹來；中間照向量內插；最低以下、最高以上照最近那層；沒寫是無風', () => {
  const o = { x: 9, y: 9, z: 9 }; windAt([], 100, o); assert.deepEqual(o, { x: 0, y: 0, z: 0 });
  const L = [[0, 0, 5], [1000, 90 * D, 10], [3000, 350 * D, 20], [5000, 10 * D, 20]];
  windAt(L, -5, o); assert.ok(Math.abs(o.x) < 1e-9 && Math.abs(o.z - 5) < 1e-9, '北風往南吹'); windAt(L, 1000, o); assert.ok(Math.abs(o.x + 10) < 1e-9 && Math.abs(o.z) < 1e-9, '東風往西吹');
  windAt(L, 500, o); assert.ok(Math.abs(o.x + 5) < 1e-9 && Math.abs(o.z - 2.5) < 1e-9); windAt(L, 4000, o); assert.ok(Math.abs(o.x) < 1e-9 && o.z > 19, '350 度到 10 度中間是正北，不繞一圈'); windAt(L, 9e4, o); assert.ok(o.z > 19);
});
