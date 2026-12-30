// 當場換一架（CAP-06 的後半、CAP-95）：幾秒後回到開場的地方坐回去、不限次數、命用完才算輸、追舊機的彈不算數、存了再讀一樣。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of, finish, unit } from './lab.js';
import { SPECS, BEHAVIORS, SIT, group, setup, plane } from './fakes.js';

const R = { refillSec: { gun: 0, egg: 3 }, comboSec: 10, showCombo: true, respawnSec: 3, failAfterSec: 600, usedSec: 0 }, NOW = { do: 'next-unit', when: 'now', from: '@same', lives: null };
/** 玩家每次進場 `sec` 秒後自己爆掉 */
const frail = sec => ({ ...plane, create: d => ({ ...plane.create(d), age: 0, me: d.spec.fuse }), step(s, c, w, i, k) { plane.step(s, c, w, i, k); if (s.me && i === 0 && ++s.age === sec * 60) { s.life = 'dying'; s.zones.wing.state = 'destroyed'; } } });
const units = { ...SPECS, frail: { ...SPECS.jet, fuse: true } };
const play = (x = {}, sec = 10) => { const b = open({ tables: { ...setup().tables, units }, rampage: R, groups: [group('bb', 'red', 'hull', [0, 0, -9000], { more: { ammo: {} } })], ...x, role: { unit: 'frail', onPlayerLost: NOW, ...x.role } }, { behaviors: { ...BEHAVIORS, 'fixed-wing': frail(sec) } }); b.sit({ ...SIT, assists: ['aim'] }); return b; };

test('被打掉：3 秒後回到開場的地方，全新的一架，座位、輔助、自動分工都還在；照樣能打', () => {
  const b = play(); run(b, 0.5); b.act('auto', 'guns'); b.act('drop.main', 1); const ev = run(b, 9.6), lost = of(ev, 'player-lost'); assert.equal(lost.length, 1); assert.deepEqual(lost[0].data, { next: 'next-unit', afterSteps: 180, livesLeft: null }); assert.equal(of(ev, 'seat-out').length, 1); assert.equal(b.snapshot().player.unit, null, '等換機的時候沒有單位');
  const back = run(b, 3), u = unit(b, 2); assert.equal(of(back, 'spawn')[0].who, 2); assert.equal(of(back, 'spawn')[0].step - lost[0].step, 180); assert.equal(of(back, 'seat-in')[0].data.seat, 'air'); assert.equal(u.life, 'ok'); assert.equal(u.zones.wing.state, 'ok'); assert.ok(u.pos[2] > 5900 && u.pos[2] <= 6000, String(u.pos[2]));
  assert.deepEqual(b.snapshot().player.auto, ['guns']); assert.equal(b.snapshot().player.keys['drop.main'].sub.n, 4); b.act('steer', { as: 'stick', x: 127, y: 0 }); run(b, 1.5); assert.ok(Math.abs(unit(b, 2).vel[0]) > 5, '坐回去以後搖桿有用'); assert.equal(of(back, 'end').length, 0);
});
test('不限次數：換十次照樣沒結束；時間到了才收', () => {
  const b = play(), ev = run(b, 135); assert.equal(of(ev, 'player-lost').length, 10); assert.equal(of(ev, 'end').length, 0); assert.equal(b.result(), null);
});
test('有限的：命用完那一次才算玩家沒了；剩幾條命帶得出去', () => {
  const b = play({ role: { onPlayerLost: { ...NOW, lives: 3 } } }), { ev, r } = finish(b, 200), l = of(ev, 'player-lost'); assert.deepEqual(l.map(e => [e.data.next, e.data.livesLeft]), [['next-unit', 2], ['next-unit', 1], ['end', 0]]); assert.equal(r.outcome, 'lose'); assert.equal(r.ended, 'lost'); assert.equal(r.livesLeft, 0);
  assert.equal(r.units.filter(u => u.group === 'pilot').length, 1);
});
test('換過一次，「沒被打下來」那顆星就拿不到；沒換過的拿得到', () => {
  const goal = { win: { t: 20 }, stars: [{ win: true }, { survive: true }, { not: { 'player-lost': true } }], hold: false };
  const a = finish(play({ goal }), 60).r, b = finish(play({ goal }, 50), 60).r; assert.equal(a.outcome, 'win'); assert.deepEqual(a.stars.map(s => s.ok), [true, false, false]); assert.deepEqual(b.stars.map(s => s.ok), [true, true, true]);
});
test('追著上一架的彈不會一回來就打中；敵人要重新看到才打', () => {
  const b = play({ groups: [group('foe', 'red', 'jet', [200, 700, 3000], { count: 3, speed: 160, more: { loadout: 'dart' }, order: { to: 'foe', do: 'intercept', target: 'pilot' } })], tables: { ...setup().tables, units: { ...units, jet: { ...SPECS.jet, weapons: [{ weapon: 'dart', range: 12000 }] } } } }, 4);
  const ev = run(b, 6.9), at = of(ev, 'player-lost')[0].step; const more = run(b, 0.3); assert.equal(of(more, 'spawn').filter(e => e.who === 2 || e.who === 4).length, 1, String(at)); assert.equal(of(more, 'hit').length, 0);
});
test('等換機的那幾秒存檔，讀回來接著一樣', () => {
  const b = play(), ev = run(b, 11.5); assert.equal(of(ev, 'player-lost').length, 1); const c = b.core.restoreBattle(b.save(), b.rules), x = run(b, 20), y = run(c, 20); assert.deepEqual(y, x); assert.equal(c.hash(), b.hash()); assert.ok(of(x, 'seat-in').length >= 1);
});
test('沒寫從哪裡換、或要換到別的單位：開場就擋下', () => {
  assert.throws(() => play({ role: { onPlayerLost: { do: 'next-unit', when: 'now', from: 'bb', lives: null } } }), /@same/);
});
test('奉命打玩家的敵人：等他換機的時候不算目標沒了，換好了接著打', () => {
  const b = play({ groups: [group('foe', 'red', 'jet', [200, 700, 3000], { count: 2, speed: 160, order: { to: 'foe', do: 'attack', target: 'pilot', ifTargetGone: 'leave' } })] }), ev = run(b, 60); assert.ok(of(ev, 'player-lost').length > 2);
  assert.equal(ev.filter(e => /^order/.test(e.kind) && e.data.why === 'target-gone').length, 0); assert.equal(of(ev, 'withdraw').length, 0);
});
