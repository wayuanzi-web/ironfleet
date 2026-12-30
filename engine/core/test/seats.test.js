// 換座位（規定 21）：場上任何一個有座位的自己人都坐得進去；兵器表寫 `takeover: false` 的先不開放，接口一樣做完、測完。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of, unit, named, finish } from './lab.js';
import { SPECS, SIT, group, setup, BEHAVIORS } from './fakes.js';

const T = setup().tables, quiet = { more: { ammo: {} } };
/** 船的替身也接上座位：核心不管是哪一種 */
const B = { ...BEHAVIORS, surface: { ...BEHAVIORS.surface, fromActions: BEHAVIORS['fixed-wing'].fromActions }, tracked: { ...BEHAVIORS.tracked, fromActions: BEHAVIORS['fixed-wing'].fromActions } };
const seat = (s, takeover = true) => [{ seat: s, preset: s === 'ship' ? 'captain' : 'commander', takeover }];
const units = { ...SPECS, hull: { ...SPECS.hull, seats: seat('ship') }, shut: { ...SPECS.hull, seats: seat('ship', false) }, deck: { ...SPECS.deck, seats: seat('ship'), carries: [{ what: 'jet', count: 4, intervalSec: 3, exit: 'deck' }] } };
/** 藍方一艘船、一輛車、一艘不開放的、一艘載兩架飛機的，玩家是第 7 個 */
const mixed = (y = {}) => open({ tables: { ...T, units }, groups: [group('ship', 'blue', 'hull', [0, 0, 2000], { speed: 10 }), group('car', 'blue', 'track', [900, 0, 0], quiet), group('shut', 'blue', 'shut', [-3000, 0, 0]), group('cv', 'blue', 'deck', [3000, 0, 0], { speed: 8 }), group('air', 'blue', 'jet', [0, 0, 0], { count: 2, enter: 'event', speed: 120, more: { aboard: 'cv' } }), group('foe', 'red', 'post', [0, 0, -30000], quiet)], role: { start: { at: [0, 600, 9000], hdg: 0, speed: 160 } }, ...y }, { behaviors: B });
const ME = 8, SHIP = { unit: 1, seat: 'ship', preset: 'captain' }, CAR = { unit: 2, seat: 'tank', preset: 'commander' };

test('坐得進去的條件：開放的坐得進，不開放的說得出原因，和難度、哪一種單位無關', () => {
  const b = mixed(), at = o => b.sit({ ...SIT, ...o }); b.step(1); assert.equal(named(b, 'pilot')[0].id, ME); assert.deepEqual([at(SHIP), at(CAR), at({ unit: ME })], ['', '', '']);
  assert.equal(at({ ...SHIP, unit: 3 }), 'no-takeover'); assert.equal(at({ ...SHIP, unit: 1, seat: 'air' }), 'no-seat'); assert.equal(at({ unit: 5 }), 'gone', '還收在船上的坐不進去'); assert.equal(at({ unit: 7 }), 'not-ours'); assert.equal(b.snapshot().player.unit, ME, '被擋的不影響現在坐的');
});
test('自己這一隊的不看 takeover', () => { const b = open({ tables: { ...T, units: { ...units, jet: { ...SPECS.jet, seats: [{ seat: 'air', preset: 'fighter', takeover: false }] } } }, groups: [group('foe', 'red', 'post', [0, 0, 0], quiet), group('mate', 'blue', 'jet', [0, 500, 5000])] }); b.step(1); assert.equal(b.sit({ ...SIT, unit: 3 }), ''); assert.equal(b.sit({ ...SIT, unit: 2 }), 'no-takeover'); });
test('船、車、飛機輪流坐 21 次：每一個的位置速度都連續，沒坐的由電腦照原來的命令開，存了還原也一樣', () => {
  const b = mixed(), who = [{ unit: ME }, SHIP, CAR]; b.step(30); const was = new Map(), far = {}, jump = {};
  for (let i = 0; i < 21; i++) {
    const want = { ...SIT, ...who[i % 3] }; assert.equal(b.sit(want), ''); b.act('steer', { as: 'stick', x: i % 2 ? 90 : -90, y: 20 });
    for (let k = 0; k < 40; k++) { b.step(1); for (const u of b.snapshot().units.values()) { const p = was.get(u.id), v = Math.hypot(...u.vel); if (p) { far[u.id] = Math.max(far[u.id] ?? 0, Math.hypot(...u.pos.map((q, j) => q - p.pos[j])) - Math.max(v, p.v) / 60); jump[u.id] = Math.max(jump[u.id] ?? 0, Math.abs(v - p.v)); } was.set(u.id, { pos: [...u.pos], v }); } }
    assert.equal(b.snapshot().player.unit, want.unit); if (i === 10) { const c = b.core.restoreBattle(b.save(), b.rules); assert.equal(c.snapshot().player.unit, want.unit); c.step(60); const d = b.core.restoreBattle(b.save(), b.rules); d.step(60); assert.equal(c.hash(), d.hash()); }
  }
  for (const [id, d] of Object.entries(far)) assert.ok(d < 0.05, `${id} 位置跳了 ${d}`); for (const [id, d] of Object.entries(jump)) assert.ok(d <= 0.51, `${id} 速度跳了 ${d}`); const ev = b.drain(); assert.equal(of(ev, 'seat-in').length, 21); assert.equal(of(ev, 'seat-out').length, 20);
});
test('換走以後手上按著的不留給下一個，也不留在原來那一個', () => { const b = mixed(); b.sit({ ...SIT, unit: ME }); b.act('steer', { as: 'stick', x: 127, y: 0 }); b.act('fire.main'); b.step(90); b.sit({ ...SIT, ...SHIP }); b.drain(); const h = b.snapshot().units.get(1).vel, was = Math.atan2(h[0], -h[2]); b.step(120); const v = unit(b, 1).vel; assert.ok(Math.abs(Math.atan2(v[0], -v[2]) - was) < 0.01, '船沒有跟著上一個的舵轉'); assert.equal(of(b.drain(), 'fire').filter(e => e.who === ME && e.hand).length, 0); });
test('從船上放出來的，出來以後坐得進去；坐著的那一架，叫整隊回船不會被收走，離座以後才收', () => {
  const b = mixed({ endWhen: { t: 900 } }); b.command({ to: 'cv', do: 'launch', group: 'air', then: { do: 'hold', at: [3000, 500, -1500] } }); run(b, 20); assert.equal(b.sit({ ...SIT, unit: 5 }), ''); b.command({ to: 'air', do: 'withdraw' });
  const home = () => { const cv = unit(b, 4).pos, u = unit(b, 5); if (!u) return; const a = Math.atan2(cv[0] - u.pos[0], -(cv[2] - u.pos[2])), h = Math.atan2(u.vel[0], -u.vel[2]), d = Math.atan2(Math.sin(a - h), Math.cos(a - h)); b.act('steer', { as: 'stick', x: Math.max(-127, Math.min(127, Math.round(d * 200))), y: 0 }); };
  let near = Infinity; run(b, 120, () => { home(); const u = unit(b, 5), cv = unit(b, 4); near = Math.min(near, Math.hypot(u.pos[0] - cv.pos[0], u.pos[2] - cv.pos[2])); }); assert.ok(near < 400, `飛到船邊 ${near}`); assert.equal(b.hold(4)[0].items[0].state, 'out'); assert.equal(b.sit({ ...SIT, unit: ME }), ''); run(b, 120); assert.equal(b.hold(4)[0].items[0].state, 'stowed');
});
test('換座位不影響功勞：坐船打的、坐飛機打的都算玩家的，換走以後還在飛的彈也算', () => {
  const b = open({ tables: { ...T, units, weapons: { ...T.weapons, shell: { ...T.weapons.shell, spread: 0, damage: { kind: 'blast', power: 99, radiusM: 5 } } } }, groups: [group('ship', 'blue', 'hull', [0, 0, 4000], { more: { ammo: { shell: 3 } } }), group('foe', 'red', 'post', [0, 0, 0], quiet)], role: { start: { at: [0, 600, 9000], hdg: 0, speed: 160 } }, goal: { win: { cleared: { group: 'foe', by: 'player', atLeast: 1 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false } }, { behaviors: B });
  b.sit({ ...SIT, ...SHIP }); b.step(1); b.act('target.pick', { unit: 2 }); b.act('fire.main'); b.step(30); assert.equal(b.sit({ ...SIT, unit: 3 }), ''); const { ev, r } = finish(b, 60); const l = of(ev, 'life').find(e => e.target === 2); assert.deepEqual([l.credit, l.hand], [1, true]); assert.equal(r.outcome, 'win');
});
