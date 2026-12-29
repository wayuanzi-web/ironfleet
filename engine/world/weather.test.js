// 雲、洞、雨、煙：種子、雲量、兩邊都看不穿、鎖不到。
import test from 'node:test';
import assert from 'node:assert/strict';
import { bake, cloudAt, makeClouds, N, setClouds, TILE } from './clouds.js';
import { dense } from './areas.js';
import { dice } from './num.js';
import { makeWorld } from './index.js';
import { battle } from './test/island.js';

const cloud = { cover: .5, baseM: 1000, topM: 2200, holes: 0 }, KINDS = /** @type {const} */ (['eye', 'lock', 'radar', 'sound']);
const map = bake(7), field = (/** @type {any} */ c, t = 0, seed = 7) => { const f = makeClouds({ map, seed, radiusKm: 40, env: { cloud: c, wind: [[0, Math.PI / 2, 10]] } }); setClouds(f, c, t); return f; };
const open = (/** @type {any} */ x = {}) => { const b = battle(x); return { b, w: makeWorld().create(b) }; };
const rain = (/** @type {any} */ x = {}) => ({ id: 'r', kind: 'rain', at: [0, 0, 0], radiusM: 1000, topM: 1500, drift: [0, 0], blocks: ['eye', 'lock'], until: null, ...x });

test('雲圖：同種子同一張，不同種子不同；每個值出現得一樣多；四邊接得起來', () => {
  assert.deepEqual(bake(7), map); assert.notDeepEqual(bake(8), map); assert.equal(map.length, N * N);
  const bin = new Array(8).fill(0); for (const v of map) bin[v >> 5]++; for (const c of bin) assert.ok(Math.abs(c / map.length - .125) < .004, String(bin));
  let seam = 0, mid = 0; for (let i = 0; i < N; i++) { seam += Math.abs(map[i * N] - map[i * N + N - 1]) + Math.abs(map[i] - map[(N - 1) * N + i]); mid += Math.abs(map[i * N + 200] - map[i * N + 201]) + Math.abs(map[200 * N + i] - map[201 * N + i]); }
  assert.ok(seam < mid * 1.6, `接縫 ${seam}，中間 ${mid}`);
});
test('雲量：寫幾成就是幾成；1 沒有縫，0 沒有雲', () => {
  for (const cover of [.1, .3, .5, .8]) { const f = field({ ...cloud, cover }); let n = 0; for (let j = 0; j < 200; j++) for (let i = 0; i < 200; i++) if (cloudAt(f, [], i * TILE / 200 + 11, j * TILE / 200 + 7) > 0) n++; assert.ok(Math.abs(n / 4e4 - cover) < .02, `${cover} ${n / 4e4}`); }
  const full = field({ ...cloud, cover: 1 }), r = dice(1, 'a'); for (let i = 0; i < 5000; i++) assert.ok(cloudAt(full, [], r() * TILE, r() * TILE) > .1); assert.equal(cloudAt(field({ ...cloud, cover: 0 }), [], 0, 0), 0); assert.equal(cloudAt(field(null), [], 0, 0), 0);
});
test('破洞：寫幾個就有幾個，裡面沒有雲、從上面看得到海；洞和雲一起漂；讀回那一刻位置相同', () => {
  const c = { ...cloud, cover: 1, holes: 3 }, f = field(c); assert.equal(f.count, 3); for (const h of f.holes.slice(0, 3)) { assert.equal(cloudAt(f, [], h.x, h.z), 0); assert.ok(h.r >= 750 && Math.hypot(h.x, h.z) <= 12000); }
  const g = field(c, 600); assert.ok(Math.abs(g.ox + 6000) < 1e-6, '東風 10 公尺／秒，十分鐘往西六公里'); assert.equal(cloudAt(g, [], f.holes[0].x - 6000, f.holes[0].z), 0);
  assert.deepEqual(field({ ...c, holes: 1 }).holes[0], f.holes[0]); assert.notDeepEqual(field(c, 0, 9).holes[0], f.holes[0]);
  const { w } = open({ env: { cloud: c } }), h = f.holes[0]; assert.equal(w.sight([h.x, 4000, h.z], [h.x + 100, 0, h.z], 'eye'), 1); let shut = 0; for (let i = 0; i < 40; i++) shut += w.sight([20000 + i * 300, 4000, 20000], [20000 + i * 300, 0, 20100], 'eye') === 0 ? 1 : 0; assert.equal(shut, 40);
});
test('雲：肉眼與鎖定都看不穿，雷達與聲音不受影響；雲底下、雲頂上照樣看得到', () => {
  const { w } = open({ env: { cloud: { ...cloud, cover: 1 } } }), a = [0, 3000, 0], b = [2000, 5, 0];
  assert.deepEqual(KINDS.map(k => w.sight(a, b, k)), [0, 0, 1, 1]); assert.equal(w.sight([0, 900, 0], b, 'eye'), 1); assert.equal(w.sight(a, [2000, 2300, 0], 'eye'), 1);
  assert.equal(w.sight([0, 1300, 0], [900, 1300, 0], 'eye'), 0, '兩架都在雲裡'); assert.ok(w.sight([0, 1300, 0], [20, 1300, 0], 'eye') > .3, '貼在一起還看得到');
});
test('時間表放的雲洞：洞裡看得到，走到哪裡開到哪裡', () => {
  const x = open({ env: { cloud: { ...cloud, cover: 1 } }, live: { areas: [rain({ kind: 'cloud-hole', radiusM: 1500, blocks: [] })] } }), see = (/** @type {number} */ e) => x.w.sight([e, 4000, 0], [e, 5, 0], 'lock');
  assert.equal(see(0), 1); assert.equal(see(5000), 0); x.b.live.areas[0].at[0] = 5000; assert.equal(see(0), 0); assert.equal(see(5000), 1);
});
test('雨區與煙幕：雙方都看不穿、鎖不到；雨讓雷達剩六成；上面飛過去不擋；離開了就看得到', () => {
  const x = open({ live: { areas: [rain()] } }), a = [-3000, 20, 0], b = [3000, 20, 0];
  for (const [p, q] of [[a, b], [b, a], [a, [0, 5, 0]], [[0, 5, 0], a]]) { assert.equal(x.w.sight(p, q, 'eye'), 0); assert.equal(x.w.sight(p, q, 'lock'), 0); }
  assert.equal(x.w.sight(a, b, 'radar'), .6); assert.equal(x.w.sight(a, b, 'sound'), 1); assert.equal(x.w.sight([-3000, 1600, 0], [3000, 1600, 0], 'eye'), 1);
  x.b.live.areas[0].at[2] = 1500; assert.equal(x.w.sight(a, b, 'eye'), 1); x.b.live.areas[0] = rain({ kind: 'smoke', topM: 400 }); assert.equal(x.w.sight(a, b, 'radar'), 1); assert.equal(x.w.sight(a, b, 'eye'), 0); x.b.live.areas[0].blocks = ['eye', 'lock', 'radar']; assert.equal(x.w.sight(a, b, 'radar'), 0);
});
test('遮蔽區的邊：50 公尺內由淡變濃，不會一步就從看得到變成看不到', () => {
  const c = rain(); let was = 0; for (let e = 1050; e >= 900; e--) { const d = dense(c, [e, 10, -5000], [e, 10, 5000]); assert.ok(d - was < .03 && d >= was, String(e)); was = d; } assert.equal(was, 1);
  assert.equal(dense(c, [0, 1600, 0], [0, 3000, 0]), 0); assert.equal(dense(c, [0, 3000, 0], [0, 0, 0]), 1); assert.equal(dense(c, [5000, 3000, 0], [5000, 0, 0]), 0);
});
test('能見度：超過就看不到也鎖不到，雷達不管；最後 5% 慢慢看不見；時間表改了馬上算新的', () => {
  const { b, w } = open({ env: { visibilityKm: 10 } }), at = (/** @type {number} */ d, /** @type {any} */ k) => w.sight([0, 20, 0], [d, 20, 0], k);
  assert.equal(at(9000, 'eye'), 1); assert.equal(at(10001, 'eye'), 0); assert.equal(at(10001, 'lock'), 0); assert.equal(at(30000, 'radar'), 1); assert.ok(at(9750, 'eye') > .4 && at(9750, 'eye') < .6); b.env.visibilityKm = 4; assert.equal(at(5000, 'eye'), 0);
});
test('水裡：淺淺一層看得到影子，深了看不到；雷達與鎖定都不行', () => {
  const { w } = open(); assert.ok(w.sight([0, 500, 0], [0, -10, 0], 'eye') > .4); assert.equal(w.sight([0, 500, 0], [0, -60, 0], 'eye'), 0); assert.equal(w.sight([0, 500, 0], [0, -10, 0], 'radar'), 0); assert.equal(w.sight([0, 500, 0], [0, -10, 0], 'lock'), 0); assert.equal(w.sight([0, 0, 0], [3000, -60, 0], 'sound'), 1);
});
