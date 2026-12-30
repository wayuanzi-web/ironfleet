// 艦砲彈、高射砲彈：打得到等速走的目標、引信在對的那一刻、不能射的原因、從哪一座砲射。
import test from 'node:test';
import assert from 'node:assert/strict';
import { shell, flak } from '../../../../engine/weapons/shell/index.js';
const W = { class: 'shell', speed: 780, damage: { kind: 'pierce', power: 100 } }, calm = { wind: (_x, _y, _z, o) => { o.x = o.y = o.z = 0; } };
const ship = (gun = null) => ({ id: 1, cls: 'ship', gun, body: { pos: [0, 0, 0], vel: [0, 0, -10], rot: [0, 0, 0, 1], box: { lo: [-10, -5, -100], hi: [10, 20, 100] } } }), foe = (pos, vel, cls = 'ship') => ({ id: 2, type: '', cls, errM: 0, bearingOnly: false, body: { pos, vel } });
/** 飛到收掉為止，回離目標最近幾公尺、那時是第幾步、一共幾步 */
function fly(mod, w, from, to) { const s = { pos: [0, 0, 0], vel: [0, 0, 0], dies: 0 }; mod.spawn(w, from, to, [], [1, 2, 3, 4], s); let near = Infinity, at = 0; const first = [...s.pos]; for (let i = 1; i <= s.dies; i++) { mod.step(w, s, null, calm); const d = Math.hypot(...s.pos.map((v, k) => v - to.body.pos[k] - to.body.vel[k] * i / 60)); if (d < near) { near = d; at = i; } } return { near, at, dies: s.dies, first }; }
test('打等速走的船與飛機：近的、遠的都落在目標旁邊', () => {
  for (const to of [foe([5000, 0, -3000], [0, 0, 15]), foe([-18000, 0, 9000], [12, 0, 0]), foe([3000, 1500, 2000], [-150, 0, 80], 'air')]) { const r = fly(shell, W, ship(), to); assert.ok(r.near < 15, `${to.body.pos} 差 ${r.near.toFixed(1)}`); }
});
test('高射砲彈在最靠近的那一刻炸', () => { const r = fly(flak, { ...W, class: 'flak' }, ship(), foe([3000, 1500, 2000], [-150, 0, 80], 'air')); assert.ok(Math.abs(r.dies - r.at) <= 3, `${r.dies} ${r.at}`); });
test('從那一座砲口射，誤差照那一座的', () => {
  const g = errRad => ({ id: 'T1', at: [5, 12, -40], errRad, rounds: 1 }), to = foe([4000, 0, 0], [0, 0, 0]), a = fly(shell, W, ship(g(0)), to), b = fly(shell, W, ship(g(0.05)), to); assert.deepEqual(a.first, [5, 12, -40]); assert.ok(a.near < 15 && b.near > 30, `${a.near} ${b.near}`);
});
test('不能射的原因', () => {
  const w = { ...W, floorM: 150, release: { minRangeM: 1000, maxRangeM: 9000 } }, say = to => shell.canFire(w, ship(), to, null); assert.equal(say(foe([20000, 0, 0], [0, 0, 0])), 'too-far'); assert.equal(say(foe([500, 0, 0], [0, 0, 0])), 'too-close'); assert.equal(say(foe([5000, 100, 0], [0, 0, 0], 'air')), 'release-low'); assert.equal(say(foe([5000, 0, 0], [0, 0, 0])), ''); assert.equal(say(null), '');
});
