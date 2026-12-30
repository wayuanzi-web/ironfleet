// 名額放寬（CAP-98 第一版）：戰役檔的 `budget`、開場量運算速度、彈池跟著放大、分批進場照自己的同場上限算。
import test from 'node:test';
import assert from 'node:assert/strict';
import { limits, openSlots, overSlots, grant, trial } from '../index.js';
import { open, run } from './lab.js';
import { SIT, SLOTS, group, setup } from './fakes.js';

test('戰役檔的 budget：名額、攻擊者、同時在飛都收；只加不減；畫面的那幾項不管；原來的那份不動', () => {
  const was = JSON.stringify(SLOTS), s = grant(SLOTS, [{ item: 'slots.ship', to: 13 }, { item: 'slots.air', to: 10 }, { item: 'attackers.air', to: 9 }, { item: 'inflight.missile', to: 32 }, { item: 'inflight.torpedo', to: 'unlimited' }, { item: 'particles', to: 'unlimited' }, { item: 'closeSegs', to: 3 }]);
  assert.deepEqual([s.ship, s.air, s.attackers.air, s.attackers.ship, s.inflight.missile, s.inflight.torpedo, s.inflight.bomb], [13, 24, 9, 4, 32, 999, 24]); assert.equal(JSON.stringify(SLOTS), was); assert.deepEqual(Object.keys(s), Object.keys(SLOTS)); assert.deepEqual(JSON.parse(JSON.stringify(s)), s); assert.deepEqual(grant(SLOTS), SLOTS);
});
test('試跑：量到的是每步幾毫秒；太慢的先停，不會卡住載入', () => {
  const fake = ms => { const f = { t: 0, steps: 0, step(n) { f.t += n * ms; f.steps += n; return n; } }; return f; }, a = fake(0.5), b = fake(20); assert.equal(trial(a, () => a.t), 0.5); assert.equal(a.steps, 120); assert.equal(trial(b, () => b.t), 20); assert.equal(b.steps, 30);
  const over = { t: 0, step() { over.t += 1; return 0; } }; assert.equal(trial(over, () => over.t), Infinity); assert.equal(openSlots(Infinity, limits).factor, 1);
  const real = open({ player: null, roles: [], goal: null, groups: [group('a', 'red', 'jet', [0, 900, 0], { count: 8 })] }), ms = trial(real, () => performance.now()); assert.ok(ms > 0 && ms < limits.guard.stepMs, String(ms));
});
test('放寬以後進得來更多；彈池跟著倍數放大', () => {
  const x = f => ({ player: null, roles: [], goal: null, slots: { ...SLOTS, factor: f, air: 24 * f }, groups: [group('many', 'red', 'jet', [0, 900, 0], { count: 40 })] }), here = b => [...b.snapshot().units.values()].filter(u => u.group === 'many').length; assert.equal(here(open(x(1))), 24); assert.equal(here(open(x(2))), 40);
  const most = f => { const b = open({ slots: { ...SLOTS, factor: f, inflight: { ...SLOTS.inflight, bomb: 999 } }, role: { more: { ammo: { gun: 1, egg: 400 } }, start: { at: [0, 20000, 6000], hdg: 0, speed: 160 } }, groups: [group('bb', 'red', 'hull', [0, 0, -9000])] }); b.sit(SIT); let n = 0; run(b, 16, (_b, i) => { if (i % 14 === 0) b.act('drop.main', 9); n = Math.max(n, b.snapshot().shots.size); }); return n; };
  assert.equal(most(1), limits.slots.pools.bomb); assert.equal(most(2), limits.slots.pools.bomb * 2);
});
test('分批進場：名額照它自己的同場上限算，不是總數', () => {
  const x = setup({ player: null, roles: [], goal: null, groups: [group('foe', 'red', 'hull', [0, 0, 0], { count: 30 })], scale: [{ id: 'foe', groups: ['foe'], base: 30, total: 90, batch: 4, liveMax: 14 }] }); assert.deepEqual(overSlots(x).map(o => [o.item, o.have, o.over]), [['slots.ship', 14, 2]]);
});
