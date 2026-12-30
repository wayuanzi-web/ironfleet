// 跟丟只是暫時的：命令還在，先去做別的，再看到同一個就接回來；自己這一方親眼看到它沒了，才算沒了。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, eye, radar, UNITS, quiet, group, setup } from './kit.js';
import { BEHAVIORS, SIT } from '../../core/test/fakes.js';
import { of, unit } from '../../core/test/lab.js';
import { many } from './lost.mjs';

const T = setup().tables;
/** 第幾步沉由兵器表的 `sinkAt` 決定 */
const drown = B => ({ ...B, create: d => ({ ...B.create(d), n: 0 }), step(s, c, ...r) { B.step(s, c, ...r); if (++s.n === s.spec.sinkAt) s.life = 'dying'; } }), sink = { behaviors: { ...BEHAVIORS, surface: drown(BEHAVIORS.surface), static: drown(BEHAVIORS.static) } };
const GUN = { weapons: [{ weapon: 'gun', range: 9000 }] }, ARM = { gun: { ...T.weapons.gun, maxM: 9000, rpm: 30, damage: { kind: 'blast', power: 0, radiusM: 0 } } }, ammo = { more: { ammo: { gun: 900 } } };
/** 會看、會開火的船，和只是待著的目標 */
const SHIP = { ...UNITS.hull, ...GUN, zones: [], sensors: [eye()] }, IT = { ...UNITS.hull, zones: [], weapons: [], sensors: [], move: [{ kind: 'static', params: { maxSpeed: 1, accel: 0, turnRate: 0 } }] };
const cloud = (t, z, x = {}) => ({ id: 'smoke', when: { t }, do: { area: { id: 's', kind: 'smoke', at: [0, 0, z], radiusM: 900, topM: 3000, blocks: ['eye', 'radar'], ...x } } });
const me = (order, x = {}) => group('me', 'red', 'ship', [0, 0, 0], { ...ammo, order: order && { to: 'me', ...order }, ...x }), it = (at, x = {}) => group('it', 'blue', 'it', at, { ...quiet, ...x });
const play = (x, sec) => { const b = open({ weapons: ARM, ...x, units: { ship: SHIP, it: IT, ...x.units } }, sink), ev = run(b, sec); return { b, ev, said: of(ev, 'order-state').filter(e => e.who === 1).map(e => [Math.round(e.step / 60), e.data.state, e.data.why]), shots: (a, z) => of(ev, 'fire').filter(e => e.who === 1 && e.step >= a * 60 && e.step < z * 60).length }; };
const gone = l => l.filter(x => x[2] === 'target-gone');

test('躲進煙裡、一直活著：不會說目標沒了；煙散了再看到，接著打', () => {
  for (const k of ['order', 'standing']) for (const more of [{}, { ifTargetGone: 'nearest' }, { ifTargetGone: 'next' }, { ifTargetGone: 'standing' }]) {
    const c = { to: 'me', do: 'attack', target: 'it', ...more }, r = play({ groups: [me(null, { [k]: c }), it([0, 0, -2500])], events: [cloud(20, -2500, { lifeSec: 280 })] }, 430); assert.deepEqual(gone(r.said), [], k); assert.ok(r.shots(0, 20) > 0); assert.equal(r.shots(40, 295), 0); assert.ok(r.shots(300, 430) > 20, `${k} ${JSON.stringify(more)}：${r.shots(300, 430)} 發`);
  }
});
test('躲著不會贏：寫了目標沒了就離場的，沒看到它沒了就不離場', () => {
  const x = setup(), b = open({ player: x.player, roles: [{ ...x.roles[0], unit: 'boat', start: { at: [0, 0, -2500], hdg: 0, speed: 0 } }], goal: { win: { cleared: { group: 'me', atLeast: 'all' } }, stars: [{ win: true }, { win: true }, { win: true }], hold: false }, endWhen: { t: 900 }, world: { radiusKm: 5, bounds: {}, anchors: {} }, weapons: ARM, units: { ship: SHIP, boat: { ...IT, seats: [{ seat: 'air', preset: 'fighter', takeover: true }] } }, groups: [me({ do: 'attack', target: 'pilot', ifTargetGone: 'leave' })], events: [cloud(20, -2500)] }); b.sit({ ...SIT, unit: 2 });
  const ev = run(b, 905); assert.deepEqual(of(ev, 'order-state').filter(e => e.data.why === 'target-gone'), []); assert.equal(of(ev, 'leave').length, 0); assert.notEqual(b.result()?.outcome, 'win');
});
test('看著 A 沉了、換打 B：直接去 B，不會跑去 A 沉的地方等', () => {
  const r = play({ units: { a: { ...IT, sinkAt: 1200 } }, groups: [me({ do: 'attack', target: 'a', ifTargetGone: 'next' }), group('a', 'blue', 'a', [0, 0, -2500], quiet), group('b', 'blue', 'it', [14000, 0, 0], quiet)] }, 200), p = unit(r.b, 1).pos; assert.deepEqual(gone(r.said), []); assert.ok(p[0] > 1000 && p[2] > -700, `${p}`);
});
test('固定的砲位：跟丟了就打旁邊看得到的，不用走到那裡', () => {
  for (const sinkAt of [0, 1800]) { const r = play({ units: { fort: { ...UNITS.post, ...GUN, zones: [], sensors: [eye()] }, a: { ...IT, sinkAt } }, groups: [group('me', 'red', 'fort', [0, 0, 0], { ...ammo, order: { to: 'me', do: 'attack', target: 'a', ifTargetGone: 'nearest' } }), group('a', 'blue', 'a', [0, 0, -2500], quiet), group('b', 'blue', 'it', [2500, 0, 0], quiet)], events: [cloud(20, -2500)] }, 200); assert.deepEqual(gone(r.said), []); assert.ok(r.shots(50, 200) > 50, `${r.shots(50, 200)} 發`); }
});
test('目標很遠、還沒看到：路上弄丟無關的敵人，航向不變；認得出是別的、認清楚是別艘同型的都一樣', () => {
  const go = (type, d) => { const b = open({ weapons: ARM, units: { ship: SHIP, it: IT, other: { ...UNITS.post, zones: [], weapons: [], sensors: [], mistakenFor: 'strip' } }, groups: [me({ do: 'attack', target: 'it' }), it([0, 0, -18000]), ...(type ? [group('x', 'blue', type, [d, 0, -500], quiet)] : [])], events: type ? [{ id: 's', when: { t: 20 }, do: { area: { id: 's', kind: 'smoke', at: [d, 0, -500], radiusM: 900, topM: 3000, blocks: ['eye', 'radar'] } } }] : [] }, sink); let off = 0; run(b, 240, () => { off = Math.max(off, Math.abs(unit(b, 1).pos[0])); }); assert.ok(unit(b, 1).pos[2] < -1500); return off; }, base = go();
  for (const [type, d] of [['other', 6000], ['it', 3000]]) assert.ok(go(type, d) < base + 5, `${type}：偏了 ${go(type, d)}，沒有的時候 ${base}`);
});
test('跟丟以後，認不出是誰的光點不算手上有敵人', () => {
  const b = open({ weapons: ARM, units: { ship: { ...SHIP, sensors: [eye(), radar()] }, it: IT }, groups: [me({ do: 'attack', target: 'it' }), it([0, 0, -2500]), group('x', 'blue', 'it', [14000, 0, 0], quiet)], events: [cloud(20, -2500)] }, sink); let off = 0; run(b, 120, () => { off = Math.max(off, unit(b, 1).pos[0]); }); assert.ok(b.intel('red').some(c => c.unit === 3 && c.level === 'unknown')); assert.ok(off < 60, `${off}`);
});
test('有預設命令的：看過了沒找到就照預設的走，再看到就接回來；中間存檔還原也一樣；下了新命令就不接了', () => {
  const make = (events = []) => open({ weapons: ARM, units: { ship: SHIP, it: IT }, groups: [me({ do: 'attack', target: 'it' }, { standing: { to: 'me', do: 'goto', at: [3000, 0, -1500] } }), it([0, 0, -2000])], events: [cloud(20, -2000, { lifeSec: 330 }), ...events] }, sink), tail = b => { const ev = run(b, 420 - b.clock.step / 60); return [of(ev, 'fire').filter(e => e.step > 350 * 60).length, unit(b, 1).pos, of(ev, 'order-state').map(e => [e.step, e.data.why])]; };
  const b = make(); run(b, 260); assert.ok(unit(b, 1).pos[0] > 200, `看過了就往預設的地方去 ${unit(b, 1).pos}`); const c = b.core.restoreBattle(structuredClone(b.save()), b.rules), [x, y] = [tail(b), tail(c)]; assert.deepEqual(x, y); assert.ok(x[0] > 10, `${x[0]} 發`); assert.deepEqual(gone(x[2]), []);
  const d = make([{ id: 'n', when: { t: 300 }, do: { order: 'me', to: { do: 'hold', at: [3000, 0, -1500] } } }]); assert.equal(tail(d)[0], 0, '新命令蓋掉舊的');
});
test('走不到最後看到的地方：試一陣子就不試了，照預設命令走', () => {
  const B = BEHAVIORS.surface, wall = { ...B, step(s, c, ...r) { const z = s.pos[2]; B.step(s, c, ...r); if (s.pos[2] < -300) s.pos[2] = z; } }, b = open({ weapons: ARM, units: { ship: SHIP, it: IT }, groups: [me({ do: 'attack', target: 'it' }, { standing: { to: 'me', do: 'goto', at: [2500, 0, 0] } }), it([0, 0, -2000])], events: [cloud(20, -2000)] }, { behaviors: { ...BEHAVIORS, surface: wall } }); run(b, 200); assert.ok(Math.abs(unit(b, 1).pos[0]) < 100); run(b, 400); assert.ok(unit(b, 1).pos[0] > 1500, `${unit(b, 1).pos}`);
});
test('跟丟、手上有別的敵人：先打別的；原來的一出現就接回去打', () => {
  const r = play({ groups: [me({ do: 'attack', target: 'it' }), it([0, 0, -2500]), group('b', 'blue', 'it', [2500, 0, 0], quiet)], events: [cloud(20, -2500, { lifeSec: 60 })] }, 150), at = (a, z) => [...new Set(of(r.ev, 'fire').filter(e => e.who === 1 && e.step > a * 60 && e.step < z * 60).map(e => e.target))]; assert.deepEqual([at(0, 20), at(45, 78), at(100, 150)], [[2], [3], [2]]);
});
test('沒看到它沒了：不說目標沒了，也不傻等，去打別的；看著沒了的才換', () => {
  const go = events => play({ units: { a: { ...IT, sinkAt: 1500 } }, groups: [me({ do: 'attack', target: 'a', ifTargetGone: 'nearest' }), group('a', 'blue', 'a', [0, 0, -2500], quiet), group('b', 'blue', 'it', [2500, 0, 0], quiet)], events }, 120), [x, y] = [go([cloud(20, -2500)]), go([])]; for (const r of [x, y]) { assert.ok(r.shots(50, 120) > 20); assert.deepEqual(gone(r.said), []); }
});
test('亂數：固定砲座、走不過去的車、煙來煙散、好幾隊依序打、預設命令混在一起', () => { assert.deepEqual(many(0, 60), []); });
