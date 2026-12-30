// 機砲：初速、壽命、提前點、散布，和在真的戰場核心裡打假目標：哪一方打哪一方都算。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fall, gun, lead } from '../index.js';
import { WEAPONS, group } from '../../../core/test/fakes.js';
import { of, open, run } from '../../../core/test/lab.js';
import { stream } from '../../../core/rng.js';

const W = { class: 'gun', speed: 1000, damage: { kind: 'pierce', power: 12 }, dispersion: { deflFrac: 0, rangeFrac: 0 } };
const crew = (x = {}) => ({ id: 1, unit: 'a', cls: 'air', side: 'a', index: 0, body: { pos: [0, 1000, 0], vel: [0, 0, -200], rot: [0, 0, 0, 1], hdg: 0, box: { lo: [-6, -2, -8], hi: [6, 2, 8] }, ...x } });
const shot = () => ({ pos: [0, 0, 0], prev: [0, 0, 0], vel: [0, 0, 0], dies: 0, seek: null });
const mark = (pos, vel = [0, 0, 0]) => ({ id: 1, body: { pos, vel } });

test('從機頭出去，初速加上自己的速度；沒寫壽命的 1.7 秒收掉', () => {
  const s = shot(); gun.spawn(W, crew(), null, [], stream(1, 'g'), s); assert.deepEqual(s.pos, [0, 1000, -8]); assert.deepEqual(s.vel.map((v) => Math.round(v)), [0, 0, -1200]); assert.equal(s.dies, 102);
  gun.spawn({ ...W, flight: { lifeSec: 3 } }, crew(), null, [], stream(1, 'g'), s); assert.equal(s.dies, 180);
});
test('提前點：照著射，等速走的目標打得中；追不上的說追不上', () => {
  const out = [0, 0, 0]; for (const [p, v] of [[[300, 1100, -900], [150, 0, 40]], [[-600, 900, -500], [0, 20, -200]], [[0, 1000, -1200], [0, 0, -250]]]) {
    const mine = [0, 0, -200], t = lead([0, 1000, 0], mine, { pos: p, vel: v }, 1000, out), s = { pos: [0, 1000, 0], vel: out.map((d, i) => d * 1000 + mine[i]) }, foe = [...p]; let best = 1e9;
    for (let n = 0; n < 200; n++) { fall(s, 0, null); for (let i = 0; i < 3; i++) foe[i] += v[i] / 60; best = Math.min(best, Math.hypot(...s.pos.map((x, i) => x - foe[i]))); } assert.ok(t > 0); assert.ok(best < 11, `最近 ${best}`);
  }
  assert.equal(lead([0, 0, 0], [0, 0, 0], { pos: [0, 0, -100], vel: [0, 0, -2000] }, 1000, out), -1);
});
test('散布：上下左右各自常態，寬度和武器檔寫的一樣', () => {
  const rng = stream(3, 'g'), s = shot(), x = [], y = []; for (let i = 0; i < 4000; i++) { gun.spawn({ ...W, dispersion: { deflFrac: 0.003, rangeFrac: 0.001 } }, crew({ vel: [0, 0, 0] }), null, [], rng, s); x.push(s.vel[0] / 1000); y.push(s.vel[1] / 1000); }
  const wide = (l) => Math.sqrt(l.reduce((a, v) => a + v * v, 0) / l.length); assert.ok(Math.abs(wide(x) / 0.003 - 1) < 0.05); assert.ok(Math.abs(wide(y) / 0.001 - 1) < 0.05);
});
test('太遠的不能射；沒有目標、沒寫最遠的不擋', () => { const far = { ...W, release: { maxRangeM: 900 } }; assert.equal(gun.canFire(far, crew(), mark([0, 1000, -2000]), null), 'too-far'); assert.equal(gun.canFire(far, crew(), mark([0, 1000, -500]), null), ''); assert.equal(gun.canFire(far, crew(), null, null), ''); assert.equal(gun.canFire(W, crew(), mark([0, 1000, -9000]), null), ''); });
test('逐座開砲：從那座砲口出去、自己算提前點、距離從砲口量；瞄準誤差和彈的散布照平方和加', () => {
  const at = [30, 20, -60], ship = { ...crew({ pos: [0, 0, 0], vel: [0, 0, -10] }), gun: { id: 'a', at, errRad: 0, rounds: 1 } }, foe = mark([900, 400, -60], [0, 0, 120]), s = shot(); gun.spawn(W, ship, foe, [], stream(1, 'g'), s); assert.deepEqual(s.pos, at);
  const p = [...foe.body.pos]; let best = 1e9; for (let n = 0; n < 120; n++) { fall(s, 0, null); for (let i = 0; i < 3; i++) p[i] += foe.body.vel[i] / 60; best = Math.min(best, Math.hypot(...s.pos.map((x, i) => x - p[i]))); } assert.ok(best < 11, `最近 ${best}`);
  gun.spawn(W, ship, mark([0, 0, -100], [0, 0, -3000]), [], stream(1, 'g'), s); assert.ok(Math.abs(s.vel[0]) < 1e-6 && s.vel[2] < -1000, '算不到提前點就不偏');
  const far = { ...W, release: { maxRangeM: 900 } }; assert.equal(gun.canFire(far, ship, mark([920, 20, -60]), null), ''); assert.equal(gun.canFire(far, { ...ship, gun: null }, mark([920, 20, -60]), null), 'too-far');
  const rng = stream(5, 'g'), x = []; for (let i = 0; i < 4000; i++) { gun.spawn({ ...W, dispersion: { deflFrac: 0.003, rangeFrac: 0 } }, { ...ship, body: { ...ship.body, vel: [0, 0, 0] }, gun: { ...ship.gun, errRad: 0.004 } }, null, [], rng, s); x.push(s.vel[0] / 1000); } assert.ok(Math.abs(Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length) / 0.005 - 1) < 0.05);
});
test('在戰場核心裡：兩邊的砲座都打得到對方的飛機，傷害走同一個接口', () => {
  for (const [mine, foe] of [['red', 'blue'], ['blue', 'red']]) {
    const b = open({ groups: [group('bb', 'red', 'hull', [0, 0, -39000]), group('post', mine, 'post', [0, 0, 0], { order: { to: 'post', do: 'attack', target: 'cap' } }), group('cap', foe, 'jet', [0, 500, 900], { speed: 120, order: { to: 'cap', do: 'goto', at: [0, 0, -9000], alt: 500 } })] }, { weapons: { ...WEAPONS, gun } }), ev = run(b, 14), post = [...b.snapshot().units.values()].find((u) => u.group === 'post')?.id;
    const hits = of(ev, 'hit').filter((e) => e.by === post); assert.ok(of(ev, 'fire').some((e) => e.who === post), `${mine} 沒開火`); assert.ok(hits.length > 0, `${mine} 打不到 ${foe}`); assert.equal(hits[0].cause, 'gun');
  }
});
