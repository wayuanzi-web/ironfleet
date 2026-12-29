// 段落與帶入（CAP-03）：三態、彈坑、數量帶到下一段；沒玩前段用預設；段間進水。
import test from 'node:test';
import assert from 'node:assert/strict';
import { carryIn, applyCarry, howMany } from '../carry.js';
import { open, run, finish, unit, named } from './lab.js';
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
test('同一格好幾筆：用最晚走過的那一段', () => {
  const run2 = chain([ship({ fuel: 0.9 })]); run2.path.splice(1, 0, { kind: 'seg', step: 'a2', seg: 'a', role: 'pilot', result: { units: [ship({ fuel: 0.2 })], worldState: WORLD } });
  const c = carryIn(run2, SEGS([{ from: 'a2', group: 'bb', fields: ['fuel'] }, { from: 'a', group: 'bb', fields: ['fuel'] }])); assert.equal(c.groups.bb.units[0].fuel, 0.2); assert.equal(c.from.bb, 'a2');
});
test('帶入不改到前一段的結果', () => { const us = chain([ship({ fires: [{ zone: 'bridge', size: 1 }] })]), was = structuredClone(us); const c = carryIn(us, SEGS([{ from: 'a', group: 'bb', fields: ALL }, { from: 'a', world: ['marks'] }])); c.groups.bb.units[0].fires[0].size = 9; c.world.marks[0].at[0] = 999; assert.deepEqual(us, was); });

// ── 換算表：「大於等於左邊的數，就用右邊的數」（手冊4 3.4）
test('數量換成分隊的數目：手冊的例子逐格對；剛好等於、比第一格小、比最後一格大', () => {
  const ships = { by: 'nShips', table: [[0, 2], [4, 3], [6, 4]] }; assert.deepEqual([0, 1, 3, 4, 5, 6, 9].map(n => howMany(ships, { nShips: n })), [2, 2, 2, 3, 3, 4, 4]);
  const frac = { by: 'left', table: [[0, 1], [0.3, 2]] }; assert.deepEqual([0, 0.2, 0.29, 0.3, 1].map(n => howMany(frac, { left: n })), [1, 1, 1, 2, 2]);
  assert.deepEqual([1, 2, 3].map(n => howMany({ by: 'n', table: [[2, 5], [3, 7]] }, { n })), [5, 5, 7], '比第一格小用第一格'); assert.equal(howMany(4, {}), 4); assert.equal(howMany({ by: 'n', table: [[0, 0], [2, 1]] }, { n: 1 }), 0, '可以是 0'); assert.throws(() => howMany({ by: 'x', table: [] }, {}), /x/);
});
test('前段的彈剩幾成、某件事做到沒，要靠核心告訴它；沒給就擋下，不給假的數字', () => {
  const list = c => SEGS([{ from: 'a', count: c, as: 'n' }]), us = chain([ship({ group: 'pilot', ammo: { egg: 1 } })]);
  assert.throws(() => carryIn(us, list({ ammo: 'pilot' })), /full/); assert.throws(() => carryIn(us, list({ when: { hit: {} } })), /holds/);
  assert.equal(carryIn(us, list({ ammo: 'pilot' }), { full: (unit, ammo) => unit === 'hull' ? ammo.egg / 4 : 9 }).numbers.n, 0.25); assert.deepEqual([true, false].map(ok => carryIn(us, list({ when: { hit: {} } }), { holds: () => ok }).numbers.n), [1, 0]);
});

// ── `worst`：帶進來的狀態比這裡好時，改用這裡的（手冊4 3.4）
const WORST = { speedFrac: 0.45, rudder: 'jam-right', fuel: 0.3, heelDeg: 10, zones: { engine: 'suppressed' }, fires: [{ zone: 'bridge', size: 0.5 }], ammo: { shell: 20 } }, WITH = [...ALL, 'speed'];
const cap = (u, w = WORST, fields = WITH) => carryIn(chain([u].flat()), SEGS([{ from: 'a', group: 'bb', fields, worst: w }])).groups.bb.units;
/** 把帶進來的那一艘真的開起來 */
const sail = (u, w, fields, x = {}) => open({ player: null, roles: [], groups: [group('bb', 'red', 'hull', [0, 0, 0], { speed: 15, ...x, more: { ...x.more, carried: cap(u, w, fields) } })], endWhen: { t: 200 } });
/** 開場第一步的速度 */
const fast = b => { b.step(1); return Math.hypot(...unit(b, 1).vel); }, about = (v, want) => assert.ok(Math.abs(v - want) < 0.02, `${v}，要 ${want}`);
test('worst：完好的船帶進來，每一格都壓到這裡寫的', () => {
  const [u] = cap(ship({ fuel: 0.9, ammo: { shell: 80 }, speed: 15 })); assert.deepEqual([u.fuel, +u.heel.toFixed(4), u.zones.engine.state, u.zones.rudder.state, u.fires, u.ammo.shell], [0.3, 0.1745, 'suppressed', 'ok', [{ zone: 'bridge', size: 0.5 }], 20]);
  const b = sail(ship({ fuel: 0.9, ammo: { shell: 80 }, speed: 15 })), v = fast(b), at = unit(b, 1); about(v, 6.75); assert.deepEqual([at.zones.engine.state, at.zones.bridge.fire], ['suppressed', 0.5]);
  b.command({ to: 'bb', do: 'goto', at: [0, 0, -30000] }); run(b, 60); const r = named(b, 'bb')[0]; assert.ok(Math.hypot(...r.vel) <= 6.75 + 1e-9, '之後也開不快'); assert.ok(r.pos[0] > 50, '舵卡在右邊，一直往右轉');
});
test('worst：帶進來的本來就更糟，照帶進來的，不會變好', () => {
  const bad = ship({ fuel: 0.1, ammo: { shell: 0 }, heel: 0.5, speed: 2, zones: Z({ engine: 'destroyed' }), fires: [{ zone: 'bridge', size: 0.9 }, { zone: 'aa-1', size: 0.2 }] }), [u] = cap(bad);
  assert.deepEqual([u.fuel, u.heel, u.zones, u.fires, u.ammo], [bad.fuel, bad.heel, bad.zones, bad.fires, bad.ammo]); about(fast(sail(bad)), 2); assert.equal(cap(ship({ heel: -0.5 }))[0].heel, -0.5, '往另一邊斜得更多也是更糟');
});
test('worst：壓掉的分區照原本剩的血，摧毀的歸零；沒寫的不動', () => {
  const [u] = cap(ship({ zones: Z({ 'aa-1': 'suppressed' }) }), { zones: { 'aa-1': 'destroyed', 'aa-2': 'ok', engine: 'suppressed' } }); assert.deepEqual([u.zones['aa-1'], u.zones['aa-2'], u.zones.engine, u.zones.bridge], [{ state: 'destroyed', hp: 0 }, { state: 'ok', hp: 1 }, { state: 'suppressed', hp: 1 }, { state: 'ok', hp: 1 }]); assert.deepEqual([u.fuel, u.ammo], [1, { shell: 200 }]);
});
test('worst：彈寫幾成的照兵器表滿載算；停電、前幾個開場就壞，都有作用', () => {
  const left = (n, w) => { const b = sail(ship({ ammo: { shell: n } }), w); return finish(b, 300).r.units[0].ammo.shell; }; assert.deepEqual([left(200, { ammo: 0.25 }), left(30, { ammo: 0.25 }), left(200, { ammo: 1 })], [50, 30, 200]);
  const off = sail(ship({ speed: 9 }), { power: 'off' }); run(off, 40); assert.equal(Math.hypot(...unit(off, 1).vel), 0, '停電的船停下來'); about(fast(sail(ship({ speed: 9 }), { power: 'on' })), 9);
  const two = cap([ship(), ship({ id: 2 }), ship({ id: 3 }), ship({ id: 4 })], { members: { destroyed: 1, suppressed: 2 } }).map(u => u.zones.engine.state); assert.deepEqual(two, ['destroyed', 'suppressed', 'suppressed', 'ok']);
});
test('worst：每一格不是有作用，就是組開場時丟例外；沒走過前段也一樣先擋', () => {
  const FIELDS = { flood: [{ zone: 'a', frac: 0.5 }], heelDeg: 5, trimDeg: 5, speedFrac: 0.5, unstable: true, rudder: 'jam-left', power: 'off', zones: { engine: 'destroyed' }, fires: [{ zone: 'engine', size: 1 }], members: { destroyed: 1 }, hangar: 'armed', parked: 3, ammo: 0.5, fuel: 0.5 }, CANNOT = ['flood', 'trimDeg', 'unstable', 'hangar', 'parked'];
  const plain = JSON.stringify(cap(ship(), null)); for (const [k, v] of Object.entries(FIELDS)) if (CANNOT.includes(k)) assert.throws(() => cap(ship(), { [k]: v }), new RegExp('worst.*' + k)); else assert.notEqual(JSON.stringify(cap(ship(), { [k]: v })), plain, k);
  assert.throws(() => cap(ship(), { fule: 1 }), /worst.*fule/); assert.throws(() => cap(ship(), { fuel: 0.5 }, ['alive']), /fuel.*fields/, '沒帶的那一格，寫了也沒有東西可以壓'); assert.throws(() => carryIn(chain(null), SEGS([{ from: 'a', group: 'bb', fields: ALL, worst: { hangar: 'armed' } }], { ifSkipped: { bb: {} } })), /hangar/);
});
test('worst：已經沉了的不動；和這一段自己的開場狀態同時寫，取比較糟的', () => { const [u] = cap(ship({ life: 'gone', rest: 'settled' })); assert.deepEqual([u.life, u.zones.engine.state], ['gone', 'ok']); const v = f => fast(sail(ship({ speed: 15 }), { speedFrac: f }, WITH, { more: { initial: { speedFrac: 0.6 } } })); about(v(0.4), 6); about(v(0.8), 9); });
