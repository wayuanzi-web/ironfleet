// 地面挑格子與算格子：三種看法、蓋滿不重疊、邊對得起來、畫的高度就是模擬的高度、彈坑只重算碰到的、位子不會越用越多。都不用顯示卡。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { makeGround, liveGround } from '../terrain.js';
import { island } from '../test/island.js';
import { CELLS, ease, lookOf, morphOf, newEye, pick, reach, relief, ringOf } from './rings.js';
import { makeBaker, makeSlots, TEXELS, VERTS } from './tiles.js';

const limits = createRequire(import.meta.url)('../../core/limits.json'), O = limits.view.sceneRings, G = makeGround(island()), S = relief(G);
const pits = [{ id: 1, kind: 'crater', at: [120, 0, -80], radiusM: 9, depthM: 3 }, { id: 2, kind: 'crater', at: [128, 0, -76], radiusM: 6, depthM: 2 }, { id: 3, kind: 'mound', at: [90, 0, -60], radiusM: 8, depthM: -2 }];
const liveOf = (/** @type {any[]} */ marks = []) => /** @type {any} */ ({ marks, props: [], wrecks: [], rev: 1 });
/** 四面都看得到的鏡頭；反覆挑到沒有缺的為止 */
function settle(/** @type {any} */ c, /** @type {any} */ x = {}) {
  const eye = newEye(), have = new Set(), out = /** @type {any[]} */ ([]), asks = /** @type {any[]} */ ([]); eye.look = lookOf(O, x.up ?? c.y, null); eye.reach = reach(O, x.tier ?? 'auto', eye.look, x.give); const w = { relief: S, back: O.back, ready: (/** @type {number} */ k) => have.has(k), pitted: x.pitted ?? (() => false) };
  for (let i = 0; i < 40; i++) { pick(w, { planes: [], sink: -Infinity, ...c }, eye, out, asks); if (!asks.length) return { out, eye }; for (const a of asks) have.add(a.tile.key); } throw Error('一直有缺的');
}
const roll = () => { let k = 5; return () => (k = k * 48271 % 2147483647) / 2147483647 * 2 - 1; };

test('貼地、飛越、高空照離地多高自動換；往回要多退一成五，邊界上不會來回跳', () => {
  assert.deepEqual([5, 99, 100, 2999, 3000, 9000].map(u => lookOf(O, u, null)), ['ground', 'ground', 'pass', 'pass', 'high', 'high']);
  let was = /** @type {any} */ ('ground'), flips = 0; for (let i = 0; i < 200; i++) { const n = lookOf(O, 100 + Math.sin(i) * 9, was); if (n !== was) flips++; was = n; } assert.equal(flips, 1); assert.equal(lookOf(O, 80, 'pass'), 'ground'); assert.equal(lookOf(O, 2700, 'high'), 'high'); assert.equal(lookOf(O, 2500, 'high'), 'pass');
});
test('四圈的遠近照上限檔；最細的給了別人，近圈照中圈畫', () => {
  const g = reach(O, 'standard', 'ground'), a = reach(O, 'auto', 'ground'); assert.equal(g[2], 300); assert.equal(g[4], 1000); assert.equal(g[6], 4000); assert.equal(a[2], 600); assert.equal(a[6], 8000);
  assert.deepEqual(reach(O, 'fine', 'pass').slice(0, 4), [0, 0, 0, 600]); assert.deepEqual(reach(O, 'fine', 'high').slice(0, 6), [0, 0, 0, 0, 0, 2000]); assert.deepEqual(reach(O, 'fine', 'ground', { finest: false }).slice(0, 4), [0, 0, 0, 600]);
  const e = newEye(); ease(e, g, 0); ease(e, a, .1); assert.ok(e.reach && e.reach[2] > 300 && e.reach[2] < 600, '慢慢滑過去'); for (let t = .2; t < 1.5; t += .1) ease(e, a, t); assert.deepEqual(e.reach, a);
});
test('每一塊的最低最高包得住真的高度', () => {
  const r = roll(), b = [0, 0]; for (let i = 0; i < 6000; i++) { const x = r() * S.half, z = r() * S.half, k = i % 10, s = CELLS * 2 ** k, h = G.bare(x, z); S.ask(k, Math.floor((x + S.M * 16384) / s), Math.floor((z + S.M * 16384) / s), b); assert.ok(h >= b[0] - 1e-6 && h <= b[1] + 1e-6, `${k} ${h} ${b}`); }
});
test('三種看法都剛好蓋滿：每一點有一格、而且只有一格；相鄰的格子最多差一層', () => {
  for (const [c, up] of /** @type {const} */ ([[{ x: 40, y: 30, z: 90 }, 5], [{ x: -700, y: 900, z: 300 }, 900], [{ x: 0, y: 5200, z: 2600 }, 5200], [{ x: 5990, y: 40, z: -5990 }, 40]])) {
    const { out } = settle(c, { up }), r = roll(), at = (/** @type {number} */ x, /** @type {number} */ z) => out.filter(t => x >= t.x && x < t.x + CELLS * t.step && z >= t.z && z < t.z + CELLS * t.step);
    for (let i = 0; i < 1500; i++) { const l = at(r() * S.half * .999, r() * S.half * .999); assert.equal(l.length, 1, JSON.stringify(l)); }
    for (const t of out) for (let i = 0; i < 8; i++) { const w = CELLS * t.step, u = (i % 4 + .5) / 4 * w, n = at(...(/** @type {[number, number]} */ (i < 4 ? [t.x + w + .01, t.z + u] : [t.x + u, t.z + w + .01])))[0]; if (n) assert.ok(Math.abs(n.level - t.level) <= 1, `${n.level} ${t.level}`); }
  }
});
test('格子的邊對得起來：兩邊算出來的高差，不到裙邊的一半', () => {
  const c = { x: 60, y: 90, z: 120 }, earth = liveGround(G, liveOf(pits), 0), { out, eye } = settle(c, { up: 20, pitted: (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ s) => pits.some(m => m.at[0] + m.radiusM > x && m.at[0] - m.radiusM < x + s && m.at[2] + m.radiusM > z && m.at[2] - m.radiusM < z + s) }), R = /** @type {number[]} */ (eye.reach), half = S.half;
  const clip = (/** @type {number} */ v) => Math.max(-half, Math.min(half, v)), H = (/** @type {number} */ x, /** @type {number} */ z) => earth.height(clip(x), clip(z));
  // 和頂點著色器同一個算式：奇數的頂點往兩邊的中間移
  const vert = (/** @type {any} */ t, /** @type {number} */ i, /** @type {number} */ j) => { const s = t.step, x = t.x + i * s, z = t.z + j * s, h = H(x, z), [a, b] = morphOf(R, t.level), d = Math.hypot(clip(x) - c.x, clip(z) - c.z, Math.max(0, c.y - 3000 - h)), q = Math.max(0, Math.min(1, (d - a) / (b - a))), k = q * q * (3 - 2 * q), p = i & 1, o = j & 1; return p + o && k ? h + (.5 * (H(x - p * s, z - o * s) + H(x + p * s, z + o * s)) - h) * k : h; };
  let worst = 0, edges = 0; for (const t of out) for (const [di, dj] of [[1, 0], [0, 1]]) for (let k = 0; k <= 64; k++) {
    const w = CELLS * t.step, x = t.x + (di ? w : k * w / 64), z = t.z + (dj ? w : k * w / 64), n = out.find(v => x + di * .01 >= v.x && x + di * .01 < v.x + CELLS * v.step && z + dj * .01 >= v.z && z + dj * .01 < v.z + CELLS * v.step); if (!n || Math.abs(x) >= half || Math.abs(z) >= half) continue;
    const along = (/** @type {any} */ v) => { const p = (x - v.x) / v.step, q = (z - v.z) / v.step, i = Math.min(CELLS - 1, Math.floor(p + 1e-9)), j = Math.min(CELLS - 1, Math.floor(q + 1e-9)); return di ? (() => { const i0 = Math.round(p), f = q - j; return vert(v, i0, j) * (1 - f) + vert(v, i0, j + 1) * f; })() : (() => { const j0 = Math.round(q), f = p - i; return vert(v, i, j0) * (1 - f) + vert(v, i + 1, j0) * f; })(); };
    edges++; worst = Math.max(worst, Math.abs(along(t) - along(n)) / Math.max(t.step, n.step));
  } assert.ok(edges > 3000 && worst < 1, `最大的差是格距的 ${worst} 倍，裙邊有 2 倍`);
});
test('畫的高度就是模擬的高度，含彈坑與土堆；存了再讀，一格一格都相同', () => {
  const live = liveOf(pits), earth = liveGround(G, live, 0), bake = makeBaker({ ground: G, height: earth.height, half: S.half, marks: () => live.marks }), t = { key: 0, level: 0, i: 0, j: 0, x: 104, z: -96, step: 1 }, h = new Float32Array(VERTS ** 2), a = new Uint8Array(TEXELS ** 2 * 4), b = new Uint8Array(TEXELS ** 2 * 4), [lo, hi] = bake(t, h, a, b); let dug = 0;
  for (let j = 0; j < VERTS; j++) for (let i = 0; i < VERTS; i++) { const y = earth.height(t.x + i, t.z + j); assert.equal(h[j * VERTS + i], Math.fround(y)); if (y < G.bare(t.x + i, t.z + j) - 1) dug++; assert.ok(y >= lo && y <= hi); } assert.ok(dug > 50);
  const back = JSON.parse(JSON.stringify(live)), again = makeBaker({ ground: G, height: liveGround(G, back, 0).height, half: S.half, marks: () => back.marks }), h2 = new Float32Array(VERTS ** 2), a2 = new Uint8Array(a.length), b2 = new Uint8Array(b.length); again(t, h2, a2, b2); assert.deepEqual([h2, a2, b2], [h, a, b]);
  const flat = makeBaker({ ground: G, height: liveGround(G, liveOf(), 0).height, half: S.half, marks: () => [] }); flat(t, h2, a2, b2); assert.notDeepEqual(b2, b, '坑裡的顏色也不一樣');
});
test('顯示卡上的位子：滿了換最久沒用的，看得到的可以換背後的，正在用的不換；坑只弄髒碰到的', () => {
  const s = makeSlots(3), t = (/** @type {number} */ n) => ({ key: n, level: 0, i: n, j: 0, x: n * 32, z: 0, step: 1 }); s.next(); for (const n of [1, 2, 3]) assert.ok(s.take(t(n))); assert.equal(s.take(t(4)), null, '都在用');
  s.next(); s.ready(1); s.ready(2, false); s.ready(3); const was = s.all.get(2)?.layer; assert.equal(s.take(t(4), false), null, '背後的不能擠掉別人'); assert.equal(s.take(t(4))?.layer, was); assert.deepEqual([...s.all.keys()].sort(), [1, 3, 4]);
  s.touch(3 * 32 + 16, 5, 2); assert.deepEqual(s.dirty().map(v => v.tile.key), [3]); s.clear(); assert.equal(s.used, 0);
});
test('一圈的格子一定在那一圈裡；飛一整圈回來挑到的和第一次一樣', () => {
  const a = settle({ x: 0, y: 40, z: 0 }), n = [0, 0, 0, 0]; for (const t of a.out) n[ringOf(t.level)]++; assert.ok(n[0] > 8 && n[1] > 8 && n[2] > 4, n.join());
  assert.deepEqual(settle({ x: 0, y: 40, z: 0 }).out.map(t => t.key), a.out.map(t => t.key));
});
