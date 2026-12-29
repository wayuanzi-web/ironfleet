// 浪高和經典版（固定版本 3c6898f）同一組點算出來的一樣；大小、海況、靠岸變小。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addRing, BELOW, calm, FULL, lift, rings, RINGS_MAX, scaleOf, shoalAt, SWELL, swell } from './waves.js';

const classic = JSON.parse(readFileSync(new URL('./test/waves-classic.json', import.meta.url), 'utf8'));
test('海浪：和經典版基準的 200 點相同；提煉包寫的四點也對', () => {
  for (const [x, z, t, h] of classic.swell) assert.ok(Math.abs(swell(x, z, t, 1) - h) < 1e-9, `${x},${z},${t}`);
  for (const [x, z, t, h] of [[0, 0, 0, -.936542], [100, 0, 1, -1.233333], [0, 100, 10, -1.842338], [-350, 720, 33.3, -1.313452]]) assert.ok(Math.abs(swell(x, z, t, 1) - h) < 1e-6);
});
test('海浪：20 萬點的最低、最高、平均、標準差和經典版的基準一樣', () => {
  let lo = 9, hi = -9, s = 0, q = 0, k = 1; const n = 2e5, r = () => (k = k * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const h = swell(r() * 4e4 - 2e4, r() * 4e4 - 2e4, r() * 600, 1); lo = Math.min(lo, h); hi = Math.max(hi, h); s += h; q += h * h; }
  const mean = s / n, sd = Math.sqrt(q / n - mean * mean);
  assert.ok(lo > -2.41 && lo < -2.38 && hi <= 0 && hi > -.03, `${lo} ${hi}`); assert.ok(Math.abs(mean + 1.205) < .005 && Math.abs(sd - .476) < .005, `${mean} ${sd}`);
});
test('海浪：對平均水面＝經典版加上固定的一段，平均是 0；每 2048 公尺重複', () => {
  assert.ok(Math.abs(BELOW - 1.205) < 1e-12);
  for (const [x, z, t] of classic.swell.slice(0, 40)) { assert.ok(Math.abs(lift(x, z, t, 1.7) - (swell(x, z, t, 1) + BELOW) * 1.7) < 1e-9); assert.ok(Math.abs(lift(x + SWELL.tile, z - 3 * SWELL.tile, t, 1) - lift(x, z, t, 1)) < 2e-3); }
});
test('水圈：和經典版相同；最多 40 圈，滿了丟最舊的', () => {
  const list = /** @type {any[]} */ ([]); for (const r of classic.ringList) addRing(list, r);
  for (const [x, z, t, h] of classic.rings.slice(4)) assert.ok(Math.abs(rings(list, x, z, t) - h) < 1e-7, `${x},${z},${t}`);
  const one = /** @type {any[]} */ ([]); addRing(one, { t: 0, x: 0, z: 0, amp: 2, R: 10 });
  for (const [x, t, h] of [[0, 1, .363426], [30, 3, .007342], [60, 10, -.069920], [120, 20, .000540]]) assert.ok(Math.abs(rings(one, x, 0, t) - h) < 1e-6);
  for (let i = 1; i <= RINGS_MAX; i++) addRing(one, { t: i, x: 0, z: 0, amp: 1, R: 5 }); assert.equal(one.length, RINGS_MAX); assert.equal(one[0].t, 1);
});
test('海況：4 級就是經典版的海；越高浪越大；中間的小數接得順', () => {
  assert.equal(scaleOf(4), 1); for (let s = 0; s < 6; s += .25) assert.ok(scaleOf(s + .25) > scaleOf(s));
  assert.ok(scaleOf(6) * 1.205 < 3.5 && scaleOf(0) * 1.205 < .05);
});
test('靠岸：越淺浪越小，陸地是 0，8 公尺以上是整個高度；超出方格照邊緣', () => {
  assert.equal(calm(-3), 0); assert.equal(calm(0), 0); assert.equal(calm(FULL), 255); assert.ok(calm(2) < calm(4) && calm(4) < calm(7));
  const s = { n: 2, half: 50, step: 100, v: new Uint8Array([0, 255, 0, 255]) };
  assert.equal(shoalAt(null, 1, 1), 1); assert.equal(shoalAt(s, 0, 0), .5); assert.equal(shoalAt(s, 1e6, 3), 1); assert.equal(shoalAt(s, -1e6, 3), 0);
});
