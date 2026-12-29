// 整個查詢：同種子相同、存了再讀相同、兩邊看對方一樣、亮度、不碰畫面、算得夠快。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { makeWorld } from './index.js';
import { battle, island } from './test/island.js';

const weather = { env: { cloud: { cover: .5, baseM: 900, topM: 2000, holes: 2 }, wind: [[0, 1, 6], [3000, 2, 20]], sea: 3 }, live: { areas: [{ id: 'a', kind: 'rain', at: [2000, 0, 1500], radiusM: 1200, topM: 1500, drift: [3, 0], blocks: ['eye', 'lock'], until: null }, { id: 'b', kind: 'smoke', at: [-800, 0, 900], radiusM: 200, topM: 400, drift: [0, 1], blocks: ['eye', 'lock'], until: 9000 }], marks: [{ id: 1, kind: 'crater', at: [-300, 0, -50], radiusM: 9, depthM: 3 }], fires: [{ id: 2, at: [100, 5, 300], radiusM: 20, until: null }], props: [{ id: 0, state: 'destroyed', hp: 0 }] } };
const roll = () => { let k = 11; return () => (k = k * 48271 % 2147483647) / 2147483647 * 2 - 1; };
/** 十二支函式各問一遍，全部的答案接成一串 */
function ask(/** @type {any} */ w, /** @type {number} */ n) {
  const r = roll(), out = []; for (let i = 0; i < n; i++) {
    const x = r() * 5000, z = r() * 5000, a = [x, 10 + (r() + 1) * 1500, z], b = [r() * 5000, r() * 20 + 10, r() * 5000], s = { deg: 0, dir: 0 }, h = { hit: false, t: 0, prop: 0 }, v = { x: 0, y: 0, z: 0 }, p = [-1, -1, -1];
    w.slope(x, z, s); w.block(a, b, h); w.wind(x, a[1], z, v); out.push(w.height(x, z), s.deg, s.dir, w.depth(x, z), w.ground(x, z), w.cover(x, z), w.props(x, z, 400, p), ...p, h.hit, h.t, h.prop, w.sight(a, b, 'eye'), w.sight(a, b, 'radar'), w.sight(a, b, 'lock'), w.sight(a, b, 'sound'), w.wave(x, z), v.x, v.y, v.z, w.light(x, a[1], z), w.inArea('area_top', x, z));
  } return out;
}
for (const [name, terrain] of /** @type {const} */ ([['純海面', null], ['有島', island()]])) test(`${name}：同種子、同一步，兩個世界答案相同；存了再讀也相同；換種子就不同`, () => {
  const b = battle(weather), w = makeWorld({ terrain }).create(b); b.clock.n = 4000; w.light(0, 0, 0); w.sight([0, 3000, 0], [9, 0, 9], 'eye'); b.clock.n = 12345; const want = ask(w, 1000);
  const saved = JSON.parse(JSON.stringify({ setup: b.setup, live: b.live, env: b.env })), again = makeWorld({ terrain }).create({ ...saved, step: () => 12345 }); assert.deepEqual(ask(again, 1000), want);
  const other = battle({ ...weather, setup: { seed: 8 } }); other.clock.n = 12345; assert.notDeepEqual(ask(makeWorld({ terrain }).create(other), 1000), want);
});
test('誰看誰都一樣：兩端對調，四種看法的答案完全相同', () => {
  const b = battle(weather), w = makeWorld({ terrain: island() }).create(b), r = roll(); let part = 0;
  for (let i = 0; i < 4000; i++) { const p = [r() * 4000, 8 + (r() + 1) * (i % 2 ? 60 : 1500), r() * 4000], q = [r() * 4000, 8 + (r() + 1) * 40, r() * 4000]; for (const k of /** @type {const} */ (['eye', 'radar', 'lock', 'sound'])) { const s = w.sight(p, q, k); assert.equal(s, w.sight(q, p, k)); assert.ok(s >= 0 && s <= 1); if (s === 0) part++; } } assert.ok(part > 500 && part < 12000, String(part));
});
test('問一次不會改到交進來的東西', () => { const b = battle(weather), was = structuredClone({ s: b.setup, l: b.live, e: b.env }); ask(makeWorld({ terrain: island() }).create(b), 200); assert.deepEqual({ s: b.setup, l: b.live, e: b.env }, was); });
test('亮度：白天 1；暗夜 0.08；滿月亮一倍；火旁邊三倍；寫了月亮就一定照得到', () => {
  const at = (/** @type {any} */ env, /** @type {any} */ live = {}, /** @type {number} */ x = 0) => makeWorld().create(battle({ env, live, world: { latLon: [10, 165] } })).light(x, 0, 0), near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < .004, `${a} ${b}`);
  near(at({}), 1); near(at({ time: '00:00', moon: 0 }), .08); near(at({ time: '00:00', moon: 1 }), .16); near(at({ time: '00:00', moon: 1, cloud: { cover: 1, baseM: 500, topM: 900 } }), .096);
  const fires = [{ id: 1, at: [0, 0, 0], radiusM: 20, until: null }]; near(at({ time: '00:00', moon: 0 }, { fires }), .24); near(at({ time: '00:00', moon: 0 }, { fires }, 2000), .08); near(at({ time: '00:00', moon: 0 }, { slicks: [{ id: 1, at: [0, 0, 0], radiusM: 20, burning: false }] }), .08); near(at({}, { fires }), 1);
});
test('時刻會走：清晨越來越亮，倍率快的走得快', () => { const b = battle({ env: { time: '05:30', clock: 60 }, world: { latLon: [10, 165] } }), w = makeWorld().create(b), a = w.light(0, 0, 0); b.clock.n = 60 * 60; const c = w.light(0, 0, 0); assert.ok(a < .5 && c === 1, `${a} ${c}`); });
test('查詢這一半不碰網頁、時鐘、真亂數，也不引用畫面那一半與別的塊', () => {
  const { impure, refs } = createRequire(import.meta.url)('../../tools/check/syntax.js'), dir = new URL('./', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js') && !f.endsWith('.test.js'))) { const src = readFileSync(new URL(f, dir), 'utf8'); assert.deepEqual(impure(`engine/world/${f}`, src), [], f); for (const r of refs(`engine/world/${f}`, src)) if (!r.type) assert.match(String(r.spec), /^\.\/[a-z]+\.js$/, f); }
});
test('算得夠快：一次視線平均不到 0.2 毫秒（電腦上約 0.005；門檻留很寬，只抓寫壞了）', () => { const w = makeWorld({ terrain: island() }).create(battle(weather)), r = roll(), t = process.hrtime.bigint(); w.sight([0, 9, 0], [9, 9, 9], 'eye'); for (let i = 0; i < 4000; i++) w.sight([r() * 20000, 20 + (r() + 1) * 2000, r() * 20000], [r() * 20000, 10, r() * 20000], 'eye'); assert.ok(Number(process.hrtime.bigint() - t) / 4e9 < .2); });
