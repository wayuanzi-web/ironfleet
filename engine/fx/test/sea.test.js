// 互動海面的排程與算式：純計算。顯示卡上真的跑在 test/fx/water.test.mjs。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stream } from '../rand.js';
import { CATCH, HITS, PULL, STEP, around, makeSteps } from '../sea/steps.js';
const K = { lift: 0.2, waveSec: 22, foamSec: 9, milkSec: 14, minM: 0.6, cell: [0.5, 2.4] }, EYE = [0, 20, 60], P = { x: 0, z: 0, R: 6, lift: 2, foam: 1 };
/** 權重對一道波的反應：該等於波數（每格幾弧度） */
const pull = (/** @type {number} */ kx, /** @type {number} */ ky) => { let s = 0; for (const [a, b, w] of PULL) for (const [x, y] of around(a, b)) s += w * (Math.cos(kx * x + ky * y) - 1); return s; };

test('往回拉的力：平的水面不動；哪一種波都不會越推越高；常用的波長照深水波走', () => {
  assert.equal(pull(0, 0), 0); let low = 9, high = 0; for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) if (i + j) { const v = pull(i / 60 * Math.PI, j / 60 * Math.PI); low = Math.min(low, v); high = Math.max(high, v); }
  assert.ok(low > 0, `有一種波會自己長大 ${low}`); const cell = K.cell[0]; assert.ok(STEP * STEP * 9.8 / cell * high < 2, '一步跨太大會發散');   // 顯式積分的穩定條件是 ω²dt² < 4，留一半
  for (const L of [3, 4, 6, 8]) for (const a of [0, 0.4, 0.785]) { const k = 2 * Math.PI / L, v = pull(k * Math.cos(a), k * Math.sin(a)) / k; assert.ok(Math.abs(v - 1) < 0.1, `波長 ${L} 格、方向 ${a}：${v}`); }
});
test('一格多久都走同樣的步：每秒 60 步，推的那幾下一步不少、不重複', () => {
  const run = (/** @type {() => number} */ dt) => { const s = makeSteps({ cells: 64, k: K }), log = []; let t = 0, n = 0; s.advance(0); s.push({ ...P, t: 0.3, dur: 0.2 }, EYE); s.push({ ...P, t: 1, x: 5 }, EYE); while (t < 3) { t = Math.min(3, t + dt()); for (const hits of s.advance(t).steps) { if (hits.length) log.push([n, ...hits.map(h => [h.x, h.dv])]); n++; } } return { n, log }; };
  const r = stream(9), even = run(() => 1 / 60); assert.equal(even.n, 180); assert.equal(even.log.length, 13);
  for (const dt of [() => 1 / 144, () => 1 / 30, () => 0.004 + 0.2 * r()]) assert.deepEqual(run(dt), even);
});
test('卡住很久：最多補固定的步數，其餘直接淡掉，不會越補越慢', () => { const s = makeSteps({ cells: 64, k: K }); s.advance(0); s.push({ ...P, t: 0 }, EYE); s.advance(0.5); const a = s.advance(15); assert.equal(a.steps.length, CATCH); assert.ok(a.fade > 0 && a.fade < 1); assert.equal(s.advance(15).steps.length, 0); });
test('同一步推太多下：收最大的那幾下，不丟例外', () => { const s = makeSteps({ cells: 64, k: K }); s.advance(0); for (let i = 0; i < 60; i++) s.push({ ...P, t: 0, x: i % 5, lift: i / 30 }, EYE); const h = s.advance(STEP * 1.5).steps[0]; assert.equal(h.length, HITS); assert.ok(h.every(q => q.dv > 0)); });
test('在別的地方炸：遠的小的搶不走；近的大的搶走，原來的泡沫交回來用貼花接著演', () => {
  const s = makeSteps({ cells: 64, k: K }), mark = { t: 0, dur: 20 }; s.advance(0); assert.ok(s.push({ ...P, t: 0, mark }, EYE)); const w = s.win;
  assert.equal(s.push({ ...P, t: 1, x: 900 }, EYE), false); assert.equal(s.push({ ...P, t: 1, x: 900, join: true, hand: true }, EYE), false); assert.equal(s.win, w); assert.deepEqual(s.handed(), []);
  assert.ok(s.push({ ...P, t: 1, x: 900, R: 14, hand: true }, [900, 20, 60])); assert.ok(s.win && Math.abs(s.win.x - 900) < 3); assert.deepEqual(s.handed(), [mark]); assert.deepEqual(s.handed(), []);
});
test('太小、太遠、這一檔沒有互動海面：不收；沒事做就收掉', () => {
  const s = makeSteps({ cells: 64, k: K }); assert.equal(s.push({ ...P, t: 0, R: 0.3 }, EYE), false); assert.equal(s.push({ ...P, t: 0, R: 5 }, [0, 20, 9000]), false); assert.equal(makeSteps({ cells: 0, k: K }).push({ ...P, t: 0 }, EYE), false);
  assert.ok(s.push({ ...P, t: 0 }, EYE)); s.advance(20); assert.ok(s.win); assert.ok(s.show(20) > 0); s.advance(60); assert.equal(s.win, null); assert.equal(s.show(60), 0); assert.equal(s.advance(61).steps.length, 0);
});
test('時間倒回去：先擦乾淨再走，不留下未來的浪', () => { const s = makeSteps({ cells: 64, k: K }); s.advance(5); s.push({ ...P, t: 5 }, EYE); s.advance(6); const r = s.advance(5.5); assert.equal(r.wipe, true); assert.equal(r.steps.length, 0); });
