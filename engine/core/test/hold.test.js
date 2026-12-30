// 搭載（規定 23；CAP-85 的接口）：航母放飛機、登陸艦放車、母機放子機同一套。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, finish, of, unit, named } from './lab.js';
import { SPECS, SIT, SLOTS, group, setup, parts, WIN, flatSea, BEHAVIORS, direct } from './fakes.js';
import { zonedParts } from './zoned.js';

const alone = { player: null, roles: [], goal: { ...WIN, win: { sink: { group: 'any', atLeast: 99 } } }, endWhen: { t: 1500 } }, T = setup().tables;
const quiet = { more: { ammo: {} } };
const deck = (x = {}, u = {}) => ({ ...SPECS.deck, ...u, carries: [{ what: 'jet', count: 12, intervalSec: 25, exit: 'deck', ...x }] });
const ferry = (x = {}) => ({ ...SPECS.hull, size: { lo: [-8, -2, -40], hi: [8, 10, 40] }, draft: 2, weapons: [], loadouts: {}, carries: [{ what: 'track', count: 5, intervalSec: 6, exit: 'ramp', ...x }] });
/** 一艘航母、12 架在上面 @param {any} [x] 搭載換哪幾格 @param {any} [o] 開場換哪幾格 */
const carrier = (x = {}, o = {}, p = {}, u = {}) => open({ ...alone, tables: { ...T, units: { ...SPECS, deck: deck(x, u) } }, groups: [group('cv', 'red', 'deck', [0, 0, 0], { speed: 10, order: { to: 'cv', do: 'goto', at: [0, 0, -20000] }, ...o.cv }), group('air', 'red', 'jet', [0, 0, 0], { count: o.count ?? 12, speed: o.fast ?? 100, enter: 'event', more: { aboard: 'cv', ammo: {}, ...o.air } }), ...(o.more ?? [])], ...o.setup }, p);
const LAUNCH = { to: 'cv', do: 'launch', group: 'air', then: { do: 'hold', at: [0, 800, -8000] } };
const states = (b, id = 1) => b.hold(id).flatMap(k => k.items.map(i => i.state)), steps = ev => of(ev, 'spawn').map(e => e.step), told = ev => of(ev, 'order-state').filter(e => e.who === 1).map(e => [e.data.state, e.data.why]);

/** 起飛時貼著甲板跑，不往上拉的飛機 */
const ROLL = { behaviors: { ...BEHAVIORS, 'fixed-wing': { ...BEHAVIORS['fixed-wing'], guard: (_s, c) => ({ ...c, move: { ...c.move, climb: 0 } }) } } };
// ── 航母放飛
test('放 12 架：間隔對、順序對，放出來才在場，聽 then 的命令；母艦照走它原來的路', () => {
  const b = carrier(); assert.equal(named(b, 'air').length, 0); assert.deepEqual(new Set(states(b)), new Set(['stowed'])); run(b, 5); assert.equal(named(b, 'air').length, 0, '沒叫就不出來'); const t0 = b.clock.step;
  assert.equal(b.command(LAUNCH), ''); const ev = run(b, 290); assert.deepEqual(steps(ev), Array.from({ length: 12 }, (_, i) => t0 + i * 1500)); assert.deepEqual(of(ev, 'spawn').map(e => e.who), Array.from({ length: 12 }, (_, i) => i + 2)); assert.ok(of(ev, 'spawn').every(e => e.data.from === 1));
  assert.deepEqual(told(ev), [['active', 'given'], ['done', 'launched']]); assert.ok(states(b).every(s => s === 'out')); assert.ok(unit(b, 1).pos[2] < -3000, '一邊走一邊放'); assert.ok(named(b, 'air').every(u => Math.hypot(u.pos[0], u.pos[2] + 8000) < 6000));
});
test('從甲板上出去：在船的位置、朝船頭、有飛得起來的速度', () => { const b = carrier({}, { cv: { hdg: 1, order: null, speed: 0 } }); b.command(LAUNCH); b.step(1); const u = unit(b, 2); assert.ok(Math.hypot(u.pos[0], u.pos[2]) < 30); assert.ok(u.pos[1] > 20 && u.pos[1] < 30, String(u.pos[1])); assert.ok(Math.abs(Math.atan2(u.vel[0], -u.vel[2]) - 1) < 0.05); assert.ok(Math.hypot(...u.vel) > 90); assert.deepEqual(states(b).slice(0, 2), ['leaving', 'queued']); });
test('順序：fifo 先裝的先放，lifo 後裝的先放；count 只放幾架，下一次接著放', () => {
  const who = (order, count) => { const b = carrier({ order, intervalSec: 1 }); b.command({ ...LAUNCH, ...(count ? { count } : {}) }); const a = of(run(b, 30), 'spawn').map(e => e.who); if (!count) return a; b.command({ ...LAUNCH, count }); return [a, of(run(b, 30), 'spawn').map(e => e.who)]; };
  assert.deepEqual(who('fifo'), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]); assert.deepEqual(who('lifo'), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]); assert.deepEqual(who('fifo', 3), [[2, 3, 4], [5, 6, 7]]);
});
test('一次放幾架：parallel 是 2，前一架還在甲板上也放下一架，但照樣隔開', () => { const slow = { ...SPECS, jet: { ...SPECS.jet, move: [{ kind: 'fixed-wing', params: { maxSpeed: 4, accel: 1, turnRate: 0 } }] } }, go = parallel => { const b = carrier({ parallel, intervalSec: 2 }, { cv: { order: null, speed: 0 }, fast: 0, setup: { tables: { ...T, units: { ...slow, deck: deck({ parallel, intervalSec: 2 }) } } } }, ROLL); b.command({ ...LAUNCH, then: { do: 'goto', at: [0, 22.5, -9000] } }); return steps(run(b, 6)); }; assert.deepEqual(go(1), [0]); assert.deepEqual(go(2), [0, 120]); });
test('整備：prepSec 秒後才能放；開場就掛好彈的可以直接放；空的沒得放', () => {
  const go = hangar => { const b = carrier({ prepSec: 60 }, { cv: { more: { initial: { hangar } } } }); b.command({ ...LAUNCH, count: 1 }); const ev = run(b, 70); return [steps(ev), told(ev).at(-1)[1]]; }; assert.deepEqual(go('planes'), [[3600], 'launched']); assert.deepEqual(go('armed'), [[0], 'launched']); assert.deepEqual(go('empty'), [[], 'no-hold']);
});
test('機庫的樣子跟著變，行為模組收得到：整備中是掛著彈，放完是空的', () => {
  const got = [], P = parts({ behaviors: { ...BEHAVIORS, surface: { ...BEHAVIORS.surface, set(s, what, v) { if (what === 'hangar') got.push(v); else BEHAVIORS.surface.set(s, what, v); } } } }), b = carrier({ prepSec: 5, intervalSec: 1 }, { count: 3 }, P); run(b, 2); assert.deepEqual(got, []); b.command({ ...LAUNCH, count: 1 }); run(b, 15); b.command(LAUNCH); run(b, 20); assert.deepEqual(got, ['armed', 'planes', 'armed', 'empty']); assert.equal(finish(b).r.units[0].hangar, 'empty');
});

// ── 甲板不能用、前面卡住
const KILL = { ...parts().weapons, gun: { spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 30, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, step(_w, s) { for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] / 60; }, onHit: () => ({ kind: 'blast', power: 999, radiusM: 0 }) } };
test('第 3 架起飛中被打掉：甲板清 40 秒，後面才接著放', () => {
  const b = carrier({ intervalSec: 10 }, { cv: { order: null, speed: 0 }, setup: { player: setup().player, roles: [{ ...setup().roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }] } }, { ...ROLL, weapons: KILL }), me = 14; b.sit({ ...SIT, unit: me }); b.command({ ...LAUNCH, then: { do: 'goto', at: [0, 22.5, -9000] } }); const ev = []; while (!of(ev, 'spawn').some(e => e.who === 4)) { b.step(1); ev.push(...b.drain()); }
  // 直接在還在甲板上的那一架頭上打一發
  const t3 = b.clock.step - 1; assert.equal(states(b)[2], 'leaving'); run(b, 0.3); b.act('target.pick', { unit: 4 }); b.act('fire.main'); b.step(1); b.act('fire.main', undefined, true); ev.push(...run(b, 80)); const hit = of(ev, 'life').find(e => e.target === 4); assert.ok(hit, '打掉了'); assert.equal(hit.credit, me);
  const s = steps(ev), gap = s[3] - hit.step; assert.deepEqual([s[1] - s[0], s[2] - s[1], t3 === s[2]], [600, 600, true]); assert.ok(Math.abs(gap - 2400) <= 2, String(gap)); assert.equal(s[4] - s[3], 600, '清掉以後照原來的間隔'); assert.equal(states(b)[2], 'lost');
});
for (const [k, act] of [['飛行甲板毀了', { zone: 'cv', set: { deck: 'destroyed' } }], ['停電', { power: 'cv', to: 'off' }]]) test(`${k}：停止放出，已經出去的不受影響`, () => { const b = carrier({ intervalSec: 5 }, { setup: { events: [{ id: 'x', when: { t: 12 }, do: act }] } }); b.command(LAUNCH); const ev = run(b, 60); assert.deepEqual(steps(ev), [0, 300, 600]); assert.equal(named(b, 'air').length, 3); assert.deepEqual(states(b).slice(2, 5), ['out', 'queued', 'queued']); });
test('橫傾超過 8 度停止放出，扶正以後接著放', () => {
  let heel = 0; const P = parts({ behaviors: { ...BEHAVIORS, surface: { ...BEHAVIORS.surface, pose(s, b) { BEHAVIORS.surface.pose(s, b); b.heel = heel; } } } }), b = carrier({ intervalSec: 5 }, {}, P); b.command(LAUNCH); heel = 7 * Math.PI / 180; assert.equal(steps(run(b, 7)).length, 2); heel = -9 * Math.PI / 180; assert.equal(steps(run(b, 20)).length, 0); heel = 0; assert.equal(steps(run(b, 7)).length, 2);
});
test('名額滿了留在上面排隊，空出來才放', () => { const b = carrier({ intervalSec: 1 }, { setup: { slots: { ...SLOTS, air: 4 } } }); b.command(LAUNCH); run(b, 60); assert.equal(named(b, 'air').length, 4); assert.equal(states(b).filter(s => s === 'queued').length, 8); });

// ── 收回來
test('撤退＝回母艦：飛回來收起來，之後可以再放；分區帶著上次的樣子，彈和油補滿', () => {
  const b = carrier({ intervalSec: 5, prepSec: 20 }, { count: 3, air: { ammo: { gun: 50 } }, cv: { order: null, speed: 0 }, setup: { events: [{ id: 'x', when: { t: 40 }, do: { zone: 'air', set: { wing: 'suppressed' } } }] } }); b.command(LAUNCH); run(b, 60); assert.equal(named(b, 'air').length, 3); b.command({ to: 'air', do: 'withdraw' }); const ev = run(b, 240), l = of(ev, 'leave');
  assert.deepEqual(l.map(e => e.data.why), ['aboard', 'aboard', 'aboard']); assert.equal(named(b, 'air').length, 0); assert.deepEqual(states(b), ['stowed', 'stowed', 'stowed']); assert.ok(of(ev, 'order-state').some(e => e.who === 2 && e.data.state === 'done'));
  const t = b.clock.step; b.command(LAUNCH); const again = run(b, 40); assert.equal(steps(again)[0], t + 1200, '要重新整備'); const u = named(b, 'air')[0]; assert.equal(u.zones.wing.state, 'suppressed'); assert.ok(finish(b).r.units[1].fuel > 0.5);
});
test('正在收的那幾秒不能放同一架；收的時候不在場上', () => { const b = carrier({ intervalSec: 30 }, { count: 1, cv: { order: null, speed: 0 } }); b.command(LAUNCH); run(b, 40); b.command({ to: 'air', do: 'withdraw' }); let n = 0; while (!states(b).includes('returning') && n++ < 20000) b.step(1); assert.deepEqual(states(b), ['returning']); assert.equal(named(b, 'air').length, 0); b.command(LAUNCH); assert.equal(told(run(b, 1)).at(-1)[1], 'no-hold'); run(b, 30); assert.deepEqual(states(b), ['stowed']); });

// ── 母艦沒了
const SINK = { ...BEHAVIORS, surface: { ...BEHAVIORS.surface, step(s, c, w, i, k) { BEHAVIORS.surface.step(s, c, w, i, k); if (s.zones.engine.state === 'destroyed' && s.life === 'ok') { s.life = 'dying'; s.sinkClass = 'even'; } } } };
const sunk = (more = []) => carrier({ intervalSec: 5 }, { cv: { order: null, speed: 0 }, more, setup: { events: [{ id: 'x', when: { t: 12 }, do: { zone: 'cv', set: { engine: 'destroyed' } } }] } }, { behaviors: SINK });
test('母艦沉了：沒放出的跟著沒，算清掉；已經出去的還在，撤退時沒有船收就離場', () => {
  const b = sunk(); b.command(LAUNCH); const ev = run(b, 20), l = of(ev, 'life').filter(e => e.cause === 'lost-with-carrier'); assert.equal(l.length, 9); assert.equal(named(b, 'air').length, 3); assert.equal(states(b).filter(s => s === 'out').length, 3); b.command({ to: 'air', do: 'withdraw' }); const more = run(b, 900); assert.deepEqual(of(more, 'leave').map(e => e.data.why), ['withdraw', 'withdraw', 'withdraw']);
  const { r } = finish(b); assert.deepEqual([r.counts.air.entered, r.counts.air.left, r.counts.air.down], [3, 3, 9]); assert.equal(r.units[12].cause, 'lost-with-carrier');
});
test('母艦沉了，另一艘有空位：在外面的改回那一艘', () => {
  const b = sunk([group('cv2', 'red', 'deck', [4000, 0, 0]), group('foe', 'blue', 'deck', [500, 0, 500])]); b.command(LAUNCH); run(b, 20); b.command({ to: 'air', do: 'withdraw' }); const ev = run(b, 300); assert.deepEqual(of(ev, 'leave').map(e => e.data.why), ['aboard', 'aboard', 'aboard']); assert.deepEqual(states(b, 14), ['stowed', 'stowed', 'stowed']); assert.deepEqual(states(b, 15), [], '不會跑到敵人船上');
  b.command({ ...LAUNCH, to: 'cv2' }); assert.equal(steps(run(b, 20)).length, 3, '在新的船上放得出去');
});
test('把母艦打沉的那一個，拿到還沒放出來那幾架的功勞；不算進連殺', () => {
  const x = setup(), b = carrier({}, { cv: { order: null, speed: 0 }, count: 4, setup: { player: x.player, roles: [{ ...x.roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }], goal: { win: { cleared: { group: 'air', by: 'player', atLeast: 4 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, rampage: { failAfterSec: 1200, usedSec: 0, refillSec: {}, respawnSec: 3, comboSec: 10, showCombo: true } } }, { behaviors: SINK, weapons: { ...KILL, gun: { ...KILL.gun, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 40, p[2] + 60]; s.vel = [0, -900, 0]; s.dies = 60; } } } });
  b.sit({ ...SIT, unit: 6 }); b.step(1); b.act('target.pick', { unit: 1 }); b.act('fire.main'); b.step(1); b.act('fire.main', undefined, true); b.step(30); const ev = b.drain(); assert.deepEqual(of(ev, 'life').filter(e => e.cause === 'lost-with-carrier').map(e => [e.by, e.credit]), [[6, 6], [6, 6], [6, 6], [6, 6]]); assert.equal(b.snapshot().rampage.combo.count, 1); assert.equal(finish(b, 60).r.outcome, 'win');
});
test('母艦離場：還在上面的跟著離場，不算沒了', () => { const b = carrier({}, { cv: { order: { to: 'cv', do: 'withdraw' }, at: [0, 0, 38500], hdg: Math.PI, speed: 15 }, count: 2 }); const ev = run(b, 400); assert.deepEqual(of(ev, 'leave').map(e => [e.who, e.data.why]), [[1, 'withdraw'], [2, 'withdraw'], [3, 'withdraw']]); assert.equal(of(ev, 'life').length, 0); });

// ── 登陸艦：跳板
const beach = { create: a => { const w = flatSea(-2).create(a), h = z => z < 0 ? 2 : -Math.min(8, z / 10); return { ...w, height: (_x, z) => h(z), depth: (_x, z) => Math.max(0, -h(z)), ground: (_x, z) => z < 0 ? 'sand' : 'water', block: (_a, _b, out) => { out.hit = false; out.t = 1; out.prop = -1; } }; } };
const landing = (x = {}, o = {}, p = {}) => open({ ...alone, tables: { ...T, units: { ...SPECS, ferry: ferry(x), ...o.units } }, world: { radiusKm: 40, bounds: {}, anchors: { sand: { at: [0, 0, 42], r: 10 } } }, groups: [group('ferry', 'blue', 'ferry', [0, 0, 700], { speed: 8, ...o.ship }), group('tanks', 'blue', 'track', [0, 0, 0], { count: o.count ?? 3, enter: 'event', more: { aboard: 'ferry', ammo: {} }, ...o.tanks })] }, { world: beach, ...p });
const UNLOAD = { to: 'ferry', do: 'unload', at: 'sand', then: { do: 'goto', at: [0, 0, -400] } };
test('登陸艦：開到岸邊才放跳板，一輛一輛隔 6 秒，全部放完才算做完', () => {
  const b = landing(); b.command(UNLOAD); const ev = run(b, 200), s = steps(ev); assert.equal(s.length, 3); assert.ok(s[0] > 1200, '到了才放'); assert.ok(s[1] - s[0] >= 360 && s[2] - s[1] >= 360, s.join()); assert.deepEqual(told(ev), [['active', 'given'], ['done', 'unloaded']]); assert.ok(named(b, 'tanks').every(u => u.pos[2] < -100), named(b, 'tanks').map(u => u.pos[2]).join());
});
test('第一輛陷在跳板上：後面的出不來；脫困開走以後接著出', () => {
  let stuck = true; const B = BEHAVIORS.tracked, P = { behaviors: { ...BEHAVIORS, tracked: { ...B, step(s, c, w, i, k) { B.step(s, stuck ? { ...c, move: { ...c.move, throttle: 0 } } : c, w, i, k); if (stuck) s.bogged = 1; } } } }; const b = landing({}, {}, P); b.command(UNLOAD); const ev = run(b, 200); assert.equal(steps(ev).length, 1); assert.deepEqual(states(b), ['leaving', 'queued', 'queued']);
  const c = b.core.restoreBattle(b.save(), b.rules); stuck = false; const more = run(b, 90); assert.equal(steps(more).length, 2); assert.ok(states(b).every(s => s === 'out')); stuck = true; assert.equal(steps(run(c, 5)).length, 0, '還原以後一樣卡著');
});
test('不擋路的（blocking: false、兩條）：一輛陷住，另一條照樣放', () => { const B = BEHAVIORS.tracked; let first = true; const P = { behaviors: { ...BEHAVIORS, tracked: { ...B, create(d) { const s = B.create(d); s.bad = d.initial.exit === 'ramp' && first; if (s.bad) first = false; return s; }, step(s, c, w, i, k) { B.step(s, s.bad ? { ...c, move: { ...c.move, throttle: 0 } } : c, w, i, k); if (s.bad) s.bogged = 1; } } } }; const b = landing({ blocking: false, parallel: 2 }, {}, P); b.command(UNLOAD); assert.equal(steps(run(b, 220)).length, 3); });
test('沒有命令的車先開離跳板，不會堵住後面', () => { const b = landing({}, { tanks: { standing: null, order: null } }); b.command({ ...UNLOAD, then: undefined }); assert.equal(steps(run(b, 220)).length, 3); });
test('載兩種、好幾艘：裝得下的照順序裝，裝不下開場就說；母機放子機也同一套', () => {
  const T2 = { ...T, units: { ...SPECS, ferry: { ...ferry(), carries: [{ what: 'track', count: 1, intervalSec: 6, exit: 'ramp' }, { what: 'team', count: 2, intervalSec: 2, exit: 'ramp' }] }, bird: { ...SPECS.jet, carries: [{ what: 'jet', count: 1, intervalSec: 1, exit: 'drop' }] } } }, go = (n, m) => open({ ...alone, tables: T2, groups: [group('ship', 'blue', 'ferry', [0, 0, 0], { count: 2 }), group('a', 'blue', 'track', [0, 0, 0], { count: n, enter: 'event', more: { aboard: 'ship' } }), group('b', 'blue', 'team', [0, 0, 0], { count: m, enter: 'event', more: { aboard: 'ship' } })] });
  const b = go(2, 3); assert.deepEqual([1, 2].map(i => b.hold(i).map(k => k.items.map(x => x.unit))), [[[3], [5, 6]], [[4], [7]]]); assert.throws(() => go(3, 1), /a：ship 載不下 track，多了 1 個/); assert.throws(() => open({ ...alone, tables: T2, groups: [group('a', 'blue', 'track', [0, 0, 0], { more: { aboard: 'nobody' } })] }), /nobody 這一場沒有/);
  const d = open({ ...alone, tables: T2, groups: [group('bird', 'red', 'bird', [0, 3000, 0], { speed: 100, order: { to: 'bird', do: 'goto', at: [0, 3000, -20000] } }), group('egg', 'red', 'jet', [0, 0, 0], { enter: 'event', speed: 150, more: { aboard: 'bird', ammo: {} } })] }); run(d, 5); d.command({ to: 'bird', do: 'launch', group: 'egg' }); run(d, 0.5); const u = unit(d, 2); assert.ok(u.pos[1] < 3000 && u.pos[1] > 2950); assert.ok(Math.hypot(...u.vel) >= 150, '不會比母機慢'); assert.deepEqual(states(d), ['out']);
});

// ── 命令與時間表
test('沒有先寫在船上的，下 launch 時才上船；已經在外面的、敵人的、裝不下的放不了', () => {
  const b = carrier({ intervalSec: 1 }, { more: [group('extra', 'red', 'jet', [0, 0, 0], { count: 2, enter: 'event', speed: 90, ...quiet }), group('foe', 'blue', 'jet', [9000, 500, 0], { enter: 'event', ...quiet }), group('up', 'red', 'jet', [5000, 900, 0], { speed: 100, ...quiet })], count: 10 }); assert.equal(b.command({ to: 'cv', do: 'launch', group: 'extra' }), ''); assert.equal(steps(run(b, 5)).length, 2); for (const g of ['foe', 'up']) { b.command({ to: 'cv', do: 'launch', group: g }); assert.deepEqual(told(run(b, 1)).at(-1), ['failed', 'no-hold'], g); }
  assert.deepEqual([b.command({ to: 'cv', do: 'launch', group: 'nobody' }), b.command({ to: 'cv', do: 'launch' }), b.command({ to: 'cv', do: 'unload' })], ['order-no-target', 'order-bad-param', 'order-bad-param']);
});
test('時間表叫還在船上的隊進場＝把它放出來；開場命令就寫 launch 也行，放完回到預設', () => {
  const b = carrier({ intervalSec: 2 }, { count: 3, setup: { events: [{ id: 'x', when: { t: 3 }, do: { spawn: 'air' } }] } }); assert.deepEqual(steps(run(b, 12)), [180, 300, 420].map(v => v)); const c = carrier({ intervalSec: 2 }, { count: 3, cv: { order: LAUNCH, standing: { to: 'cv', do: 'goto', at: [0, 0, -9000] } } }); assert.equal(steps(run(c, 12)).length, 3); assert.ok(unit(c, 1).pos[2] < -60);
});
test('機場也是同一套：整備中、排隊的還會出來，不算敵人清光；放完、打掉了才算', () => {
  const x = setup(), field = { ...SPECS.strip, carries: [{ what: 'jet', count: 4, intervalSec: 5, prepSec: 60, exit: 'deck' }] }, b = open({ ...alone, player: x.player, roles: [{ ...x.roles[0], start: { at: [0, 900, 39000], hdg: 0, speed: 100 } }], tables: { ...T, units: { ...SPECS, field } }, groups: [group('base', 'red', 'field', [0, 0, 0]), group('air', 'red', 'jet', [0, 0, 0], { count: 2, enter: 'event', speed: 100, more: { aboard: 'base', ammo: {} } })] });
  b.sit({ ...SIT, unit: 4 }); b.step(2); assert.equal(b.why('tmp.skip'), '', '收在庫裡、沒人叫的不算'); b.command({ to: 'base', do: 'launch', group: 'air' }); b.step(2); assert.equal(b.why('tmp.skip'), 'none', '整備中'); run(b, 70); assert.equal(named(b, 'air').length, 2); assert.equal(b.why('tmp.skip'), 'none', '在天上');
});
test('放到一半、收到一半，任何一刻存了還原都接得上', () => {
  const b = carrier({ intervalSec: 5, prepSec: 7 }, { count: 6, cv: { order: null, speed: 0 } }); b.command({ ...LAUNCH, count: 4 }); const seen = new Set(); for (let i = 0; i < 40; i++) {
    if (i === 14) b.command({ to: 'air', do: 'withdraw' }); if (i === 30) b.command(LAUNCH); run(b, 4.35, () => { for (const s of states(b)) seen.add(s); }); if (i % 3) continue; const c = b.core.restoreBattle(structuredClone(b.save()), b.rules); assert.equal(c.hash(), b.hash()); const d = b.core.restoreBattle(b.save(), b.rules); run(c, 9); run(d, 9); assert.equal(c.hash(), d.hash());
  }
  const c = b.core.restoreBattle(b.save(), b.rules); assert.deepEqual(run(c, 60), run(b, 60)); assert.equal(c.hash(), b.hash()); for (const s of ['stowed', 'prep', 'queued', 'leaving', 'out']) assert.ok(seen.has(s), s);
});

// ── 「清掉」：撤退回船上、停飛沒放出來的都算
const CLEAR3 = { win: { cleared: { group: 'air', atLeast: 3 } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false };
const DECK = [...(SPECS.deck.zones ?? []).filter(z => z.kind !== 'flightdeck'), { zone: 'fd', kind: 'flightdeck', z: 0, hp: 5 }];
test('撤退：從空中開場的和從航母放出去的判得一樣，都算清掉；進過場的數得到', () => {
  const x = { player: setup().player, roles: [{ ...setup().roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 60 } }], goal: CLEAR3, endWhen: { t: 900 } }, back = [{ id: 'x', when: { t: 40 }, do: { order: 'air', to: { do: 'withdraw' } } }];
  const sea = carrier({ intervalSec: 5 }, { count: 3, cv: { order: LAUNCH, standing: null, speed: 0 }, setup: { ...x, events: back } }), sky = open({ ...alone, ...x, events: back, groups: [group('air', 'red', 'jet', [0, 600, 0], { count: 3, speed: 190, ...quiet })] });
  for (const [b, why] of [[sea, 'aboard'], [sky, 'withdraw']]) { const { ev, r } = finish(b, 900); assert.deepEqual(of(ev, 'leave').filter(e => e.who !== undefined).map(e => e.data.why), [why, why, why]); assert.equal(r.outcome, 'win', why); assert.equal(r.counts.air.entered, 3, why); assert.ok(r.units.filter(u => u.group === 'air').every(u => u.cleared && u.left !== 'not-entered')); }
});
test('收回去又放出來的：又是要對付的，再清掉一次也只算一個', () => {
  const b = carrier({ intervalSec: 2 }, { count: 2, cv: { order: null, speed: 0 }, setup: { goal: { ...CLEAR3 }, endWhen: { t: 1500 } } }), n = () => b.save() && b.core.restoreBattle(b.save(), b.rules).save(); b.command(LAUNCH); run(b, 30); b.command({ to: 'air', do: 'withdraw' }); run(b, 240); assert.deepEqual(states(b), ['stowed', 'stowed']);
  b.command(LAUNCH); run(b, 30); assert.equal(named(b, 'air').length, 2); b.command({ to: 'air', do: 'withdraw' }); run(b, 240); assert.ok(n()); assert.deepEqual(states(b), ['stowed', 'stowed']); assert.equal(b.result(), null, '兩架清兩次還是兩個，不是四個');
});
const stuckDeck = (o = {}, x = {}) => carrier({ intervalSec: 5 }, { count: 3, cv: { order: null, speed: 0 }, setup: { player: setup().player, roles: [{ ...setup().roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }], goal: CLEAR3, endWhen: { t: 200 }, ...x }, ...o }, o.p ?? {}, { zones: DECK });
test('飛行甲板全毀、船還在：沒放出來的當場算清掉，功勞算弄壞甲板的人，不加連殺', () => {
  const kill = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 60, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 6, radiusM: 0, local: [0, 0, 0] }) };
  const b = stuckDeck({ p: { weapons: { ...parts().weapons, gun: kill } } }, { goal: { ...CLEAR3, win: { cleared: { group: 'air', by: 'player', atLeast: 3 } } }, rampage: { failAfterSec: 1200, usedSec: 0, refillSec: {}, respawnSec: 3, comboSec: 10, showCombo: true } });
  b.sit({ ...SIT, unit: 5 }); b.step(1); b.act('target.pick', { unit: 1 }); b.act('fire.main'); b.step(1); b.act('fire.main', undefined, true); b.step(20); assert.equal(unit(b, 1).zones.fd.state, 'destroyed'); assert.equal(b.snapshot().rampage.combo.count, 0); const { r } = finish(b, 210); assert.equal(r.outcome, 'win'); assert.ok(r.step < 300, String(r.step)); assert.equal(r.units[0].life, 'ok');
});
test('停飛（停電、傾斜）滿 60 秒還沒放出來的算清掉；早一點恢復就不算，接著放得出去', () => {
  const go = back => stuckDeck({}, { events: [{ id: 'off', when: { t: 5 }, do: { power: 'cv', to: 'off' } }, { id: 'on', when: { t: back }, do: { power: 'cv', to: 'on' } }] });
  assert.equal(finish(go(60), 210).r.outcome, 'lose'); const { r } = finish(go(70), 210); assert.equal(r.outcome, 'win'); assert.ok(Math.abs(r.step / 60 - 65) < 1, String(r.step)); assert.equal(r.counts.air.entered, 0);
  const b = go(30); run(b, 40); b.command(LAUNCH); assert.equal(steps(run(b, 20)).length, 3);
});
test('開場機庫是空的：本來就在裡面的放不了，後來收進來的放得出去', () => {
  const b = carrier({ intervalSec: 2 }, { count: 2, cv: { order: null, speed: 0, more: { initial: { hangar: 'empty' } } }, more: [group('up', 'red', 'jet', [2000, 600, 0], { speed: 150, ...quiet })] }); b.command(LAUNCH); assert.equal(told(run(b, 5)).at(-1)[1], 'no-hold'); assert.equal(b.save() && steps(run(b, 5)).length, 0);
  const c = sunk([group('cv2', 'red', 'deck', [4000, 0, 0], { more: { initial: { hangar: 'empty' } } })]); c.command(LAUNCH); run(c, 20); c.command({ to: 'air', do: 'withdraw' }); run(c, 300); assert.deepEqual(states(c, 14), ['stowed', 'stowed', 'stowed']); c.command({ ...LAUNCH, to: 'cv2' }); assert.equal(steps(run(c, 20)).length, 3);
});
test('停飛的規則：修得好的滿 60 秒才算；甲板全毀、或動力全毀停了電，都修不好的當場算', () => {
  const zone = (kind, repairSec) => ({ zone: kind, kind, z: kind === 'engine' ? 60 : 0, hp: 5, ...(repairSec ? { repairSec } : {}) });
  const go = (kind, fix) => { const b = carrier({ intervalSec: 5 }, { count: 3, cv: { order: null, speed: 0 }, setup: { player: setup().player, roles: [{ ...setup().roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }], goal: CLEAR3, endWhen: { t: 200 }, events: [{ id: 'x', when: { t: 5 }, do: [{ zone: 'cv', set: { [kind]: 'destroyed' } }, ...(kind === 'engine' ? [{ power: 'cv', to: 'off' }] : [])] }] } }, zonedParts(), { zones: [zone('flightdeck', kind === 'flightdeck' ? fix : 0), zone('engine', kind === 'engine' ? fix : 0)] }), { r } = finish(b, 210); return [r.outcome, Math.round(r.step / 60)]; };
  for (const k of ['flightdeck', 'engine']) { const [a, t] = go(k, 0), [c, u] = go(k, 150); assert.equal(a, 'win', k); assert.ok(t < 8, `${k} 修不好 ${t}`); assert.equal(c, 'win', k); assert.ok(Math.abs(u - 65) <= 2, `${k} 修得好 ${u}`); }
  assert.equal(go('flightdeck', 30)[0], 'lose', '30 秒修好就放得出去');
});
test('左右晃的船：每次只回來幾秒，不會一直重新數；平穩滿 10 秒才算恢復', () => {
  const S0 = BEHAVIORS.surface, go = (heel, setX = {}) => finish(carrier({ intervalSec: 5 }, { count: 3, cv: { order: null, speed: 0 }, setup: { player: setup().player, roles: [{ ...setup().roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }], goal: CLEAR3, endWhen: { t: 200 }, ...setX } }, { behaviors: { ...BEHAVIORS, surface: { ...S0, create: d => ({ ...S0.create(d), n: 0 }), step(s, c, w, i, k) { S0.step(s, c, w, i, k); s.n++; }, pose(s, b) { S0.pose(s, b); b.heel = heel(s.n / 60) * Math.PI / 180; } } } }), 210).r;
  const sway = go(t => t < 5 ? 0 : 9 + 2 * Math.sin((t - 5) * Math.PI / 6)); assert.equal(sway.outcome, 'win'); assert.ok(Math.abs(sway.step / 60 - 65) < 9, String(sway.step));
  assert.equal(go(t => t % 50 < 35 ? 12 : 0).outcome, 'lose', '每次平穩 15 秒，算恢復，重新數');
});
test('正在墜落的飛機不收回船上：照樣墜地、算打掉它的人的，整場收得了', () => {
  const x = setup(), kill = { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 30, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 999, radiusM: 0 }) };
  const b = carrier({ intervalSec: 1 }, { cv: { order: null, speed: 0 }, count: 2, setup: { player: x.player, roles: [{ ...x.roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }], goal: CLEAR3, endWhen: { t: 30 }, events: [{ id: 'go', when: { t: 1 }, do: { order: 'cv', to: { do: 'launch', group: 'air' } } }, { id: 'home', when: { t: 5.2 }, do: { order: 'air', to: { do: 'withdraw' } } }] } }, { weapons: { ...parts().weapons, gun: kill } });
  b.sit({ ...SIT, unit: 4 }); const ev = run(b, 5); b.act('target.pick', { unit: 3 }); b.act('fire.main'); ev.push(...run(b, 0.1)); b.act('fire.main', undefined, true); const { ev: tail, r } = finish(b, 120); ev.push(...tail);
  assert.deepEqual(of(ev, 'life').filter(e => e.who === 3).map(e => [e.data.life, e.credit]), [['dying', 4], ['gone', 4]]); assert.deepEqual(of(ev, 'leave').map(e => [e.who, e.data.why]), [[2, 'aboard']]); assert.equal(r.units[2].life, 'gone');
});
