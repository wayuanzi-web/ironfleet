// 會追的彈靠什麼看、玩家選的是哪一個光點、跟丟的目標找多久。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, about, eye, radar, UNITS, quiet, group, setup } from './kit.js';
import { BEHAVIORS, WEAPONS, SIT } from '../../core/test/fakes.js';
import { of, unit } from '../../core/test/lab.js';

const T = setup().tables, dart = (guidance, x = {}) => ({ ...T.weapons.dart, speed: 150, damage: { kind: 'blast', power: 0, radiusM: 0 }, ...(guidance === undefined ? {} : { guidance }), ...x });
/** 一座砲位朝北 3 公里外的目標打一枚，看它每一步拿到的位置怎麼來的 */
function chase(w, { unit: u = 'blind', at = [0, 0, -3000], spawn = null, more = {} } = {}) {
  const got = [], M = WEAPONS.missile, W = { ...WEAPONS, missile: { ...M, spawn(x, a, b, aim, rng, s) { M.spawn(x, a, b, aim, rng, s); spawn?.(s); }, step(x, s, to, world) { got.push(to?.from ?? null); if (!spawn) M.step(x, s, to, world); else for (let i = 0; i < 3; i++) s.pos[i] += s.vel[i] / 60; } } };
  const b = open({ weapons: { dart: w }, units: { post: { ...UNITS.post, zones: [], sensors: [eye()], weapons: [{ weapon: 'dart', range: 9000 }], loadouts: { default: [{ store: 'dart', count: 1 }] } }, hull: { ...UNITS.hull, sensors: [] }, jet: { ...UNITS.jet, sensors: [] } }, groups: [group('me', 'blue', 'post', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'it' } }), group('it', 'red', u, at, quiet)], ...more }, { weapons: W }); run(b, 14); assert.ok(got.length > 100); return new Set(got.slice(12));
}
test('導引頭只看得到正前方那一片：在後面的看不到，只能靠情報', () => {
  assert.ok(chase(dart('radar')).has('seeker')); assert.deepEqual([...chase(dart('radar'), { spawn: s => { s.vel = [0, 0, 150]; } })], ['intel']);
  assert.deepEqual([...chase(dart({ type: 'radar', fovRad: 0.05 }), { spawn: s => { s.vel = [30, 0, -140]; } })], ['intel'], '視野照兵器表'); assert.ok(chase(dart({ type: 'radar', fovRad: 3.1 }), { spawn: s => { s.vel = [0, 5, 150]; } }).has('intel'));
});
test('照各種導引：半主動、線導只靠情報，聽聲音的只聽得到水裡的，`none` 不追', () => {
  for (const k of ['semi', 'wire']) assert.deepEqual([...chase(dart(k))], ['intel'], k); for (const k of ['ir', 'antiship', 'ground', { type: 'radar' }]) assert.ok(chase(dart(k)).has('seeker'), JSON.stringify(k));
  assert.deepEqual([...chase(dart('none'))], [null]); assert.deepEqual([...chase(dart({ type: 'none' }))], [null]);
  const dip = { spawn: s => { s.pos[1] = -3; s.vel = [0, 0, -100]; } }; assert.deepEqual([...chase(dart('acoustic'), { ...dip, unit: 'hull' })], ['seeker'], '水裡的船'); assert.deepEqual([...chase(dart('acoustic'), { ...dip, at: [0, 0, -3000] })], ['intel'], '岸上的聽不到');
});

const seatOf = (sensors, more = {}) => { const x = setup(), b = open({ player: x.player, roles: [{ ...x.roles[0], unit: 'seat', start: { at: [0, 0, 0], hdg: 0, speed: 0 } }], units: { seat: { ...UNITS.post, zones: [], sensors, seats: [{ seat: 'air', preset: 'fighter', takeover: true }] } }, groups: [group('it', 'red', 'blind', [0, 0, -1500], { ...quiet, count: 2, at: [[0, 0, -1500], [400, 0, -1500]] })], ...more }); b.sit({ ...SIT, unit: 3 }); b.step(300); return b; }, picked = b => b.snapshot().player.target;
test('玩家點光點：給情報編號就選到那一個；沒有的編號選不到；分區照樣帶著', () => {
  const b = seatOf([radar()]), c = about(b, 'blue', 2); b.act('target.pick', { contact: c.id, zone: 'gun' }); b.step(1); assert.deepEqual(picked(b), { unit: 2, zone: 'gun', contact: c.id }); b.act('target.pick', { contact: 99 }); b.step(1); assert.equal(picked(b).unit, 2);
});
test('親手開火：只有光點時拿到情報的位置，肉眼看得到才拿到看到的位置', () => {
  const got = [], W = { ...WEAPONS, gun: { ...WEAPONS.gun, canFire(_w, _a, to) { got.push(to?.from ?? null); return 'x'; } } };
  for (const [s, want] of [[radar(), 'intel'], [eye(), 'sight']]) { got.length = 0; const x = setup(), b = open({ player: x.player, roles: [{ ...x.roles[0], unit: 'seat', start: { at: [0, 0, 0], hdg: 0, speed: 0 } }], units: { seat: { ...UNITS.post, zones: [], sensors: [s], seats: [{ seat: 'air', preset: 'fighter', takeover: true }] } }, groups: [group('it', 'red', 'blind', [0, 0, -1500], quiet)] }, { weapons: W }); b.sit({ ...SIT, unit: 2 }); b.step(300); b.act('target.next'); b.act('fire.main'); b.step(5); assert.deepEqual([...new Set(got)], [want]); }
});
test('選到的光點過期就當作沒選；再出現也不會自己選回來', () => {
  const b = seatOf([eye()], { events: [{ id: 'x', when: { t: 6 }, do: { area: { id: 's', kind: 'smoke', at: [0, 0, -1500], radiusM: 700, topM: 3000, blocks: ['eye'], lifeSec: 14 } } }] }); b.act('target.next'); b.step(2); const c = picked(b).contact; assert.ok(c > 0); run(b, 8); assert.equal(picked(b).contact, c, '還記得的時候留著'); run(b, 7); assert.equal(picked(b), null); run(b, 8); assert.ok(about(b, 'blue', 1)); assert.equal(picked(b), null);
});

test('看到過又跟丟的：去最後看到的地方找一陣子，還沒有就當它沒了；從來沒看到過的照樣往開場的位置去', () => {
  const S = [group('me', 'blue', 'hull', [0, 0, 0], { ...quiet, speed: 10, order: { to: 'me', do: 'attack', target: 'it' } }), group('it', 'red', 'blind', [0, 0, -900], quiet)], cloud = { id: 'x', when: { t: 4 }, do: { area: { id: 's', kind: 'smoke', at: [0, 0, -900], radiusM: 850, topM: 3000, blocks: ['eye'] } } };
  const go = (events, sec, s = eye()) => { const b = open({ units: { hull: { ...UNITS.hull, sensors: [s] } }, groups: S, events }), ev = run(b, sec); return [of(ev, 'order-state').filter(e => e.who === 1 && e.data.why === 'target-gone').map(e => Math.round(e.step / 60)), unit(b, 1).pos[2]]; };
  const [said, z] = go([cloud], 240); assert.equal(said.length, 1); assert.ok(said[0] > 100 && said[0] < 160, `${said}`); assert.ok(z < -600); assert.deepEqual(go([], 100)[0], []); assert.deepEqual(go([cloud], 300, eye({ rangeM: 10 }))[0], []);
});
test('目標沒了換下一隊：下一隊在看不到的地方沉了，命令不知道，照樣換過去', () => {
  const S = BEHAVIORS.surface, sink = { ...S, create: d => ({ ...S.create(d), n: 0 }), step(s, c, ...r) { S.step(s, c, ...r); if (++s.n === s.spec.sinkAt) s.life = 'dying'; } };
  const go = far => { const b = open({ units: { hull: { ...UNITS.hull, sensors: [eye()] }, one: { ...UNITS.hull, sensors: [], sinkAt: 400 }, two: { ...UNITS.hull, sensors: [], sinkAt: far } }, groups: [group('me', 'blue', 'hull', [0, 0, 0], { ...quiet, order: { to: 'me', do: 'attack', target: 'a', ifTargetGone: 'next' } }), group('a', 'red', 'one', [0, 0, -2000], quiet), group('b', 'red', 'two', [0, 0, -25000], quiet)] }, { behaviors: { ...BEHAVIORS, surface: sink } }); return of(run(b, 30), 'order-state').filter(e => e.who === 1).map(e => [e.step, e.data]); };
  assert.deepEqual(go(200), go(0)); assert.equal(go(200).some(e => e[1].why === 'target-gone'), false);
});
