// 同時咬玩家的上限（CAP-14）：每一類幾個、兩群飛機隔幾秒、停火讓出來、只管打玩家的、三種難度只差這裡、存了再讀一樣。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of } from './lab.js';
import { SPECS, BEHAVIORS, WEAPONS, SIT, group, setup, plane } from './fakes.js';

const HELD = new Map();
/** 一直對指定的那一個開火的飛機 */
const biter = who => ({ ...plane, control(s, p, w) { const c = plane.control(s, p, w); return { ...c, fire: s.bite ? [{ weapon: 'dart', target: who }] : [] }; }, create: d => ({ ...plane.create(d), bite: !!d.spec.bite, hold: false, id: d.at[0] }), think(s, q, i, w, skill, ...r) { s.hold = !!skill.hold; if (s.bite) HELD.set(s.id, s.hold); return plane.think(s, q, i, w, skill, ...r); } });
const units = { ...SPECS, biter: { ...SPECS.jet, bite: true } }, D = setup().difficulty, foe = (id, x) => group(id, 'red', 'biter', [x, 9000, 0], { unit: 'biter', count: 6, speed: 160, more: { ammo: { dart: 9999 } } });
/** 玩家是最後編號的那一架 */
const play = ({ attackers = { air: 2, ship: 3, fixed: 5, vehicle: 2 }, gapSec = 6, groups = [foe('a', 0)], at = groups.reduce((n, g) => n + g.count, 0) + 1 } = {}) => {
  const b = open({ tables: { ...setup().tables, units }, groups, difficulty: { ...D, enemy: { ...D.enemy, attackers, arriveGapSec: gapSec } }, role: { start: { at: [0, 20000, 6000], hdg: 0, speed: 160 } } }, { behaviors: { ...BEHAVIORS, 'fixed-wing': biter(at) }, weapons: { ...WEAPONS, missile: { ...WEAPONS.missile, canFire: () => '' } } }); b.sit(SIT); return b;
};
const who = ev => [...new Set(of(ev, 'fire').map(e => e.who))];

test('同時對玩家開火的不超過難度那一格；同一群的一直是那幾個', () => { for (const air of [1, 2, 3]) { const b = play({ attackers: { air, ship: 3, fixed: 5, vehicle: 2 } }), ev = run(b, 20); assert.equal(who(ev).length, air); } });
test('兩群之間差幾秒：第二群要等，隔夠了才輪到；同一群的不用等', () => {
  const b = play({ attackers: { air: 6, ship: 3, fixed: 5, vehicle: 2 }, groups: [{ ...foe('a', 0), count: 2 }, { ...foe('b', 900), count: 2 }] }), ev = of(run(b, 20), 'fire'), first = id => ev.find(e => e.who === id).step; assert.equal(first(1), first(2)); assert.equal(first(3), first(4)); assert.equal(first(3) - first(1), 360);
});
test('打別人的不受管', () => { const b = play({ at: 1, attackers: { air: 0, ship: 0, fixed: 0, vehicle: 0 }, groups: [group('mate', 'blue', 'hull', [0, 0, -9000]), foe('a', 0)] }), ev = run(b, 5); assert.equal(who(ev).length, 6); });
test('停火一陣子就讓出來；沒輪到的，電腦駕駛看得到', () => {
  const b = play({ attackers: { air: 1, ship: 3, fixed: 5, vehicle: 2 }, groups: [{ ...foe('a', 0), count: 2 }] }); HELD.clear(); run(b, 2); assert.deepEqual([...HELD.values()].sort(), [false, true]);
});
test('存了再讀，接著一樣', () => { const b = play({ groups: [foe('a', 0), foe('b', 900)] }); run(b, 3); const c = b.core.restoreBattle(b.save(), b.rules); assert.deepEqual(run(c, 15), run(b, 15)); assert.equal(c.hash(), b.hash()); });
test('輪到的打光了，停火 8 秒以後換下一架', () => {
  const b = play({ attackers: { air: 1, ship: 3, fixed: 5, vehicle: 2 }, groups: [{ ...foe('a', 0), count: 2, more: { ammo: { dart: 2 } } }] }), ev = of(run(b, 30), 'fire'), a = ev.filter(e => e.who === ev[0].who), c = ev.filter(e => e.who !== ev[0].who); assert.equal(a.length, 2); assert.equal(c.length, 2); assert.equal(c[0].step - a[1].step, 481);
});
