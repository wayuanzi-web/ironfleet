// 段落與帶入（CAP-03）：三態、彈坑、數量帶到下一段；沒玩前段用預設；段間進水。
import test from 'node:test';
import assert from 'node:assert/strict';
import { carryIn, applyCarry, howMany, lookup } from '../carry.js';
import { open, run, named } from './lab.js';
import { group, setup, settle } from './fakes.js';
const Z = (o = {}) => Object.fromEntries(['turret-a', 'turret-b', 'aa-1', 'aa-2', 'engine', 'rudder', 'bridge', 'magazine'].map(k => [k, { state: o[k] ?? 'ok', hp: o[k] ? 0.2 : 1 }]));
const ship = (o = {}) => ({ id: 1, group: 'bb', unit: 'hull', life: 'ok', rest: null, left: null, cause: null, by: null, credit: null, pos: [0, 0, 0], hdg: 0, speed: 9, zones: Z(), flood: 0, heel: 0, fires: [], ammo: { shell: 200 }, fuel: 1, hangar: null, sinkClass: null, also: [], ...o });
const WORLD = { props: [{ id: 3, state: 'destroyed', hp: 0 }], marks: Array.from({ length: 9 }, (_, i) => ({ id: i + 1, kind: 'crater', at: [i * 50, 0, 0], radiusM: 5, depthM: 2 })), fires: [], slicks: [], wrecks: [], areas: [], grids: {}, networks: {} };
const SEGS = (carry, x = {}) => ({ segments: [{ id: 'a', roles: { pilot: {} } }, { id: 'b', roles: { pilot: {} }, carry, ...x }] });
const chain = (units, more = {}) => ({ ...setup().run, path: [...(units ? [{ kind: 'seg', step: 'a', seg: 'a', role: 'pilot', result: { units, worldState: WORLD, ...more } }] : []), { kind: 'seg', step: 'b', seg: 'b', role: 'pilot', result: null }] });
const ALL = ['alive', 'zones', 'flood', 'heel', 'fires', 'ammo', 'fuel'];

test('三態、火、彈、油、彈坑、數量都帶到，下一段真的長那樣', () => {
  const hurt = ship({ zones: Z({ 'turret-a': 'destroyed', 'aa-1': 'suppressed' }), fires: [{ zone: 'bridge', size: 0.6 }], ammo: { shell: 12 }, fuel: 0.4 }), us = chain([hurt, ship({ id: 2, life: 'gone', rest: 'settled' }), ship({ id: 3 })]);
  const c = carryIn(us, SEGS([{ from: 'a', group: 'bb', fields: ALL }, { from: 'a', world: ['marks', 'props'], max: 5 }, { from: 'a', count: { group: 'bb', state: 'alive' }, as: 'left' }, { from: 'a', count: { group: 'bb', state: 'sunk' }, as: 'sunk' }]));
  assert.deepEqual(c.numbers, { left: 2, sunk: 1 }); assert.equal(c.world.marks.length, 5); assert.equal(c.world.marks[0].id, 5, '留最新的'); assert.deepEqual(c.world.props, WORLD.props);
  const b = open({ player: null, roles: [], worldState: { ...WORLD, ...c.world }, groups: [applyCarry(group('bb', 'red', 'hull', [0, 0, 0], { count: 3 }), c.groups.bb)], endWhen: { t: 5 } }), l = named(b, 'bb'), u = l[0];
  assert.deepEqual([u.zones['turret-a'].state, u.zones['aa-1'].state, u.zones['turret-b'].state, u.zones.bridge.fire], ['destroyed', 'suppressed', 'ok', 0.6]); assert.equal(l.length, 2, '沉了的不進場'); run(b, 6); const r = b.result(); assert.deepEqual([r.units[0].ammo.shell, r.units[0].fuel, r.units[1].life, r.worldState.marks.length], [12, 0.4, 'gone', 5]);
});
test('沒玩前段：用 ifSkipped 的；沒寫就擋下', () => {
  const list = [{ from: 'a', group: 'bb', fields: ALL }, { from: 'a', count: { group: 'bb', state: 'alive' }, as: 'left' }], c = carryIn(chain(null), SEGS(list, { ifSkipped: { bb: { zones: { 'aa-1': 'destroyed' } }, left: 3 } }));
  assert.equal(c.groups.bb.skipped, true); assert.equal(c.numbers.left, 3); const b = open({ player: null, roles: [], groups: [applyCarry(group('bb', 'red', 'hull', [0, 0, 0]), c.groups.bb)] }); assert.equal(named(b, 'bb')[0].zones['aa-1'].state, 'destroyed'); assert.throws(() => carryIn(chain(null), SEGS(list)), /ifSkipped/);
});
test('受損的船段間進水：0 秒完全不變，60、1,800 秒依序增加；沉得了的真的會沉', () => {
  const go = (sec, flood = 100) => carryIn(chain([ship({ flood, heel: -0.02 })]), SEGS([{ from: 'a', group: 'bb', fields: ALL, between: { floodSec: sec } }]), { settle }).groups.bb.units[0], zero = go(0), min = go(60), half = go(1800);
  assert.deepEqual([zero.flood, zero.heel, zero.life, zero.zones], [100, -0.02, 'ok', Z()]); assert.ok(min.flood > 100 && half.flood > min.flood, `${min.flood} ${half.flood}`); assert.equal(go(1800, 900).life, 'gone'); assert.throws(() => carryIn(chain([ship()]), SEGS([{ from: 'a', group: 'bb', fields: ALL, between: { floodSec: 9 } }])), /settle/);
});
test('玩家那一架：活著的帶現況，沒了的換一架新的，不帶殘骸', () => { const go = life => carryIn(chain([ship({ group: 'pilot', unit: 'jet', life, fuel: 0.3 })]), SEGS([{ from: 'a', group: 'pilot', fields: ALL }])).groups.pilot.units; assert.equal(go('ok')[0].fuel, 0.3); assert.deepEqual(go('gone'), [{}]); });
test('最差只到這樣：前段打太爛，油、傾斜、三態、彈有下限', () => { const u = carryIn(chain([ship({ zones: Z({ engine: 'destroyed', rudder: 'suppressed' }), fuel: 0.05, heel: 0.5, ammo: { shell: 1 } })]), SEGS([{ from: 'a', group: 'bb', fields: ALL, worst: { fuel: 0.3, heelDeg: 5, zones: { engine: 'suppressed' }, ammo: { shell: 20 } } }])).groups.bb.units[0]; assert.deepEqual([u.fuel, +u.heel.toFixed(4), u.zones.engine.state, u.zones.rudder.state, u.ammo.shell], [0.3, 0.0873, 'suppressed', 'suppressed', 20]); });
test('同一格好幾筆：用最晚走過的那一段；數量換成分隊的數目', () => {
  const run2 = chain([ship({ fuel: 0.9 })]); run2.path.splice(1, 0, { kind: 'seg', step: 'a2', seg: 'a', role: 'pilot', result: { units: [ship({ fuel: 0.2 })], worldState: WORLD } });
  const c = carryIn(run2, SEGS([{ from: 'a2', group: 'bb', fields: ['fuel'] }, { from: 'a', group: 'bb', fields: ['fuel'] }])); assert.equal(c.groups.bb.units[0].fuel, 0.2); assert.equal(c.from.bb, 'a2');
  assert.deepEqual([howMany(4, {}), howMany({ by: 'left', table: [[0, 0], [2, 4], [6, 6]] }, { left: 4 }), howMany({ by: 'left', table: [[0, 0], [2, 4], [6, 6]] }, { left: 9 }), lookup([[1, 10], [2, 20]], 0)], [4, 5, 6, 10]); assert.throws(() => howMany({ by: 'x', table: [] }, {}), /x/);
});
test('帶入不改到前一段的結果', () => { const us = chain([ship({ fires: [{ zone: 'bridge', size: 1 }] })]), was = structuredClone(us); const c = carryIn(us, SEGS([{ from: 'a', group: 'bb', fields: ALL }, { from: 'a', world: ['marks'] }])); c.groups.bb.units[0].fires[0].size = 9; c.world.marks[0].at[0] = 999; assert.deepEqual(us, was); });
