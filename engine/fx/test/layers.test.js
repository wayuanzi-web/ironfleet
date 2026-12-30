// 一個爆炸在每一種距離、每一種介質聽起來是哪幾層；快爆的嘶聲；配方的長短。
import test from 'node:test';
import assert from 'node:assert/strict';
import { cutoff, fuse, layersOf, secOf } from '../audio/layers.js';
import { RECIPES, SETS, SOUNDS, bigger, recipeOf } from '../audio/recipes.js';
const K = { waterMps: 1500, cutHz: [150, 6000], cutM: 1500, dullHz: 250, tailHz: 700, zoneM: [300, 2000], ownBallM: 4, buzzMs: [20, 40, 80], buzzGapSec: 0.3 };
const noise = (o = {}) => /** @type {any} */ ({ name: 'blast', S: 5, wet: false, sunk: false, air: false, mat: 'steel', plumeM: 0, waitSec: 0, periodSec: 0, ...o });
const at = (/** @type {number} */ d, o = {}, wet = false) => layersOf(noise(o), d, wet, K), parts = (/** @type {number} */ d, o = {}) => at(d, o).map(l => l.part).sort(), gain = (/** @type {number} */ d, /** @type {string} */ p, o = {}) => at(d, o).find(l => l.part === p)?.gain ?? 0;

test('近：四層都有；中：沒有屑、裂變弱；遠：沒有裂，尾比體大聲', () => {
  assert.deepEqual(parts(100), ['bits', 'body', 'crack', 'tail']); for (const d of [320, 1000, 1900]) assert.deepEqual(parts(d).filter(p => p !== 'crack'), ['body', 'tail']); assert.ok(gain(1000, 'crack') > 0 && gain(1000, 'crack') < gain(100, 'crack') * 0.6);
  for (const d of [2001, 3000, 9000]) { assert.deepEqual(parts(d), ['body', 'tail']); assert.ok(gain(d, 'tail') > gain(d, 'body')); } assert.ok(gain(100, 'body') > gain(100, 'tail'), '近的體最大聲');
});
test('每一層都不會隨距離突然變大聲或變小聲', () => { for (const part of ['crack', 'body', 'bits', 'tail']) for (let d = 0; d < 8000; d += 5) assert.ok(Math.abs(gain(d, part) - gain(d + 5, part)) < 0.08, `${part} 在 ${d} 公尺跳了一下`); });
test('越遠越悶：門檻＝150＋6,000 × e 的 −距離／1,500 次方', () => { for (const [d, hz] of [[0, 6150], [1500, 150 + 6000 / Math.E], [3000, 962], [9000, 165]]) { assert.ok(Math.abs(cutoff(d, K) - hz) < 1); for (const l of at(d)) assert.ok(l.cut <= cutoff(d, K)); } assert.equal(at(3000)[0].cut, cutoff(3000, K)); });
test('介質不同，屑就不同：水落下、鋼片、土塊、空中沒有', () => {
  const bits = (/** @type {any} */ o) => at(50, o).find(l => l.part === 'bits'); assert.equal(bits({})?.id, 'fx-bits-steel'); assert.equal(bits({ mat: 'soil' })?.id, 'fx-bits-dirt'); assert.equal(bits({ air: true }), undefined);
  const water = bits({ wet: true, mat: 'water', plumeM: 50 }); assert.equal(water?.id, 'fx-bits-water'); assert.ok(Math.abs((water?.late ?? 0) - 1.65 * Math.sqrt(100 / 9.8)) < 0.01, '等水柱塌下來才落');
});
test('水下兩聲：間隔就是氣泡脹縮一次的時間；聽水面上的只剩一聲悶的', () => {
  for (const T of [0.2, 0.7]) { const l = at(400, { sunk: true, wet: true, periodSec: T }, true); assert.deepEqual(l.map(x => x.id), ['fx-click', 'fx-thump']); assert.equal(l[1].late - l[0].late, T); }
  const up = at(400, {}, true); assert.equal(up.length, 1); assert.ok(up[0].cut <= 250);
});
test('小東西只有一聲；大的比小的低、大聲；不認得的沒有', () => { assert.deepEqual(at(20, { name: 'metal' }).map(l => l.part), ['one']); const a = at(100, { S: 4 })[0], b = at(100, { S: 10 })[0]; assert.equal(a.id, b.id); assert.ok(b.pitch < a.pitch && b.gain > a.gain); assert.deepEqual(at(10, { name: 'bang' }), []); assert.equal(bigger('metal', 9), 1); });
test('每一層的長短照規定：裂 0.05–0.15、體 0.5–2、尾 2–6 秒；提示音最長 0.13 秒', () => {
  const sec = (/** @type {string} */ id) => RECIPES[id].sec ?? 0, within = (/** @type {string} */ id, /** @type {number} */ a, /** @type {number} */ b) => assert.ok(sec(id) >= a && sec(id) <= b, `${id} ${sec(id)} 秒`);
  for (const [id, s] of Object.entries(SETS)) { assert.ok(RECIPES[id], id); if (id.startsWith('fx-blast')) within(id, 0.5, 2); within(s.tail, 2, 6); if (s.crack) within(s.crack, 0.05, 0.15); }
  for (const m of ['hit', 'pen', 'no-pen', 'dud']) { const r = RECIPES[`fx-mark-${m}`], n = r.sec ?? /** @type {any} */ (r.hz).length * ((r.on ?? 0) + (r.off ?? 0)); assert.ok(n > 0.03 && n <= 0.13, `${m} ${n}`); assert.equal(r.near, undefined); }
  for (const n of SOUNDS) assert.ok(RECIPES[recipeOf(n, 3)], n); assert.ok(secOf(at(100)[0]) > 1);
});
test('快要爆了：越來越急、越來越高，最後 0.3 秒安靜', () => { const g = [40, 14, 8, 4, 1].map(fuse); for (let i = 1; i < g.length; i++) assert.ok(g[i].gain > g[i - 1].gain && g[i].pitch > g[i - 1].pitch); assert.equal(fuse(0.2).gain, 0); assert.equal(fuse(Infinity).gain, 0.25); });
