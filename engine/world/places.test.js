// 接點換座標、近處細節一塊一塊載入與釋放、場景開檔記帳。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { terrainKind } from './load.js';
import { makeRegions } from './regions.js';
import { makeWorld } from './index.js';
import { battle, island } from './test/island.js';

const near = createRequire(import.meta.url)('../core/limits.json').view.sceneRings.nearLoad, tick = () => new Promise(ok => setTimeout(ok, 0));
test('接點換成真的座標：地上的加地面、水上的加潮位、海面上空照水面算、走廊自己寫的高不動', () => {
  const kit = makeWorld({ terrain: island() }), g = /** @type {any} */ (kit.ground), spot = kit.spots(battle({ world: { tideM: .8 } }).setup), top = g.bare(150, -120); assert.ok(top > 60);
  assert.deepEqual(spot({ at: [150, 0, -120], up: 0, snap: 'ground', hdg: 1 }), { at: [150, top, -120], up: 0, snap: 'ground', hdg: 1 }); assert.equal(spot({ at: [150, 12, -120], up: 12, snap: 'ground' }).at[1], top + 12);
  assert.equal(spot({ at: [150, 2, -120], up: 2, snap: 'water' }).at[1], 2.8); assert.equal(spot({ at: [4000, 1500, 0], up: 1500, snap: 'ground' }).at[1], 1500.8);
  const l = spot({ line: [[150, 30, -120], [4000, 420, 0]], up: 30 }); assert.deepEqual(l.line, [[150, top + 30, -120], [4000, 420, 0]]); assert.equal(spot({ poly: [[150, 0, -120]] }).poly[0][1], top); assert.deepEqual(makeWorld().spots(battle().setup)({ at: [1, 0, 2] }).at, [1, 0, 2]);
});
/** 假的細節：每一塊 1000 位元組，等到叫 `go` 才載好 */
function rig(auto = true) {
  const live = new Set(), log = /** @type {string[]} */ ([]), wait = /** @type {(() => void)[]} */ ([]), list = /** @type {[number, number][]} */ ([]); for (let j = -10; j < 10; j++) for (let i = -10; i < 10; i++) list.push([i, j]);
  const open = async (/** @type {number} */ i, /** @type {number} */ j) => { const k = `${i},${j}`; log.push(k); if (!auto) await new Promise(ok => wait.push(() => ok(null))); live.add(k); return { bytes: 1000, free: () => { assert.ok(live.delete(k), '放兩次'); } }; };
  return { live, log, wait, r: makeRegions({ near, reachM: 300, list, open }) };
}
const run = async (/** @type {any} */ r, /** @type {any} */ p, n = 40) => { for (let i = 0; i < n; i++) { r.frame(p); await tick(); } };
test('先載腳下、再載往前 20 秒會到的、再由近到遠；一次最多兩塊', async () => {
  const { r, log, wait } = rig(false); const p = { x: 300, z: 300, vx: 100, vz: 0 }; r.frame(p); r.frame(p); await tick(); assert.deepEqual(log, ['0,0', '1,0']); for (let i = 0; i < 30; i++) { wait.shift()?.(); await tick(); r.frame(p); } assert.deepEqual(log.slice(0, 4), ['0,0', '1,0', '2,0', '3,0']); assert.ok(!log.includes('5,0') && log.includes('0,-1'));
});
test('離開不放，記憶體不夠才放；只放 1,500 公尺以外的，遠的先', async () => {
  const { r, live } = rig(); await run(r, { x: 300, z: 300 }); const n = live.size; assert.ok(n >= 5); assert.equal(r.shed(1e9), 0); await run(r, { x: 3300, z: 300 }); assert.ok(live.size > n); assert.equal(r.shed(1500), 2000); assert.equal(r.shed(1e9) + 2000, n * 1000); assert.ok(live.has('5,0')); r.close(); assert.equal(live.size, 0);
});
test('載到一半就收掉：晚到的直接還回去；抓壞的記一次就不再試', async () => {
  const a = rig(false); a.r.frame({ x: 300, z: 300 }); await tick(); a.r.close(); a.wait.forEach(f => f()); await tick(); assert.equal(a.live.size, 0);
  let n = 0; const notes = /** @type {string[]} */ ([]), r = makeRegions({ near, reachM: 100, list: [[0, 0]], open: async () => { n++; throw Error('x'); }, note: w => notes.push(w) }); await run(r, { x: 5, z: 5 }); assert.equal(n, 1); assert.deepEqual(notes, ['region']);
});
test('連續載入釋放 10 次：細節與場景的帳都回到起點', async () => {
  const { r, live } = rig(); for (let k = 0; k < 10; k++) { await run(r, { x: 300, z: 300 }, 12); assert.ok(r.stat.bytes > 0); r.frame({ x: 90000, z: 0 }); r.shed(1e9); assert.deepEqual([r.stat.bytes, live.size], [0, 0]); }
  const f = island(), rows = new Set(), ledger = /** @type {any} */ ({ add: (/** @type {string} */ _k, /** @type {number} */ b) => { const o = { b }; rows.add(o); return () => rows.delete(o); } }), files = /** @type {any} */ ({ 'terrain.json': new TextEncoder().encode(JSON.stringify(f.info)).buffer, 'height.bin': f.height, 'ground.png': null });
  const kind = terrainKind({ url: (id, n) => `${id}/${n}`, get: async u => files[/** @type {string} */ (u.split('/').pop())], ledger });
  for (let k = 0; k < 10; k++) { const t = kind('a', new AbortController().signal), kit = await t.value; assert.equal(t.solo, true); assert.ok(kit.ground && kit.bytes() > 2e5); assert.equal(rows.size, 1); t.free(); assert.equal(rows.size, 0); }
  const late = kind('a', new AbortController().signal); late.free(); await late.value; assert.equal(rows.size, 0, '放掉以後才載好的不記帳');
});
