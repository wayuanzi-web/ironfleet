// 炸彈：投放條件每一個原因、不會爆的，和在真的戰場核心裡炸假目標：哪一方炸哪一方都算。落點和公式的比較在 test/weapons/。
import test from 'node:test';
import assert from 'node:assert/strict';
import { bomb, impact } from '../index.js';
import { limits } from '../release.js';
import { ARMS, SPECS, WEAPONS, group } from '../../../core/test/fakes.js';
import { of, open, run } from '../../../core/test/lab.js';

const DEG = Math.PI / 180, W = { class: 'bomb', damage: { kind: 'blast', power: 400, radiusM: 45 }, release: { minM: 200, maxM: 3000, maxSpeed: 280, dive: [0, 60 * DEG] } };
const crew = (alt, vel) => ({ id: 1, unit: 'a', cls: 'air', side: 'a', index: 0, body: { pos: [0, alt, 0], vel, rot: [0, 0, 0, 1], hdg: 0 } }), sea = { height: () => -200, wind: (_x, _y, _z, o) => { o.x = o.y = o.z = 0; } };

test('不能投的原因：太低、太高、太快、角度不對；數字說得出來', () => {
  const go = (alt, vel, w = W) => bomb.canFire(w, crew(alt, vel), null, sea); assert.equal(go(1000, [0, 0, -200]), ''); assert.equal(go(150, [0, 0, -200]), 'release-low'); assert.equal(go(4000, [0, 0, -200]), 'release-high'); assert.equal(go(1000, [0, 0, -300]), 'release-fast'); assert.equal(go(1000, [0, -200, -50]), 'release-angle'); assert.equal(go(1000, [0, 60, -200]), 'release-angle');
  assert.deepEqual(limits(W, 'release-low'), { min: 200 }); assert.deepEqual(limits(W, 'release-high'), { max: 3000 }); assert.deepEqual(limits(W, 'release-fast'), { max: 280 }); assert.deepEqual(limits(W, 'release-angle'), { min: 0, max: 60 }); assert.equal(limits(W, 'no-target'), null); assert.equal(go(5, [0, 0, -400], { ...W, release: null }), '');
  assert.equal(bomb.canFire(W, crew(1000, [0, 0, -200]), null, { ...sea, height: () => 900 }), 'release-low', '離地算，不是離海面');
});
test('條件沒過還是投得下去的那一種：會落地，但不會爆', () => {
  const one = (alt, onFail) => { const w = { ...W, release: { ...W.release, onFail } }, s = { pos: [0, 0, 0], prev: [0, 0, 0], vel: [0, 0, 0], dies: 0, seek: null }; assert.equal(bomb.canFire(w, crew(alt, [0, 0, -200]), null, sea), ''); bomb.spawn(w, crew(alt, [0, 0, -200]), null, [], [], s); s.prev = [...s.pos]; bomb.step(w, s, null, sea); return bomb.onHit(w, s, {}, null, []); };
  assert.equal(one(150, 'dud').dud, true); assert.equal(one(1000, 'dud').dud, undefined); assert.equal(one(1000, 'dud').power, 400);
});
test('落點圈：太久落不了地的說 −1', () => { const out = [0, 0, 0]; assert.equal(impact(W, { pos: [0, 90000, 0], vel: [0, 0, 0] }, sea, out), -1); assert.ok(impact(W, { pos: [0, 1000, 0], vel: [0, 0, -200] }, sea, out) > 14); assert.ok(out[2] < -2700 && out[2] > -3000, `${out}`); });
test('在戰場核心裡：兩邊的飛機都炸得到對方的船，傷害走同一個接口', () => {
  for (const [mine, foe] of [['red', 'blue'], ['blue', 'red']]) {
    // 真的彈道會往前飛一段，要在照高度與速度算的距離投
    const early = { ...SPECS.jet, weapons: [{ weapon: 'egg', range: 1580 }] }, at = [0, 300, 4000], b = open({ tables: { units: { ...SPECS, early }, weapons: ARMS, mode: { strike: {} } }, groups: [group('bb', foe, 'hull', [0, 0, 0]), group('far', 'red', 'hull', [0, 0, -39000]), group('wing', mine, 'early', at, { count: 3, speed: 150, more: { ammo: { egg: 4 } }, order: { to: 'wing', do: 'attack', target: 'bb' } })] }, { weapons: { ...WEAPONS, bomb } }), ev = run(b, 90);
    const wing = new Set(of(ev, 'fire').filter((e) => e.weapon === 'egg').map((e) => e.who)), hits = of(ev, 'hit').filter((e) => e.weapon === 'egg'); assert.ok(wing.size > 0, `${mine} 沒投`); assert.ok(hits.length > 0, `${mine} 炸不到 ${foe}`); assert.equal(hits[0].cause, 'bomb');
  }
});
