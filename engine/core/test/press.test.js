// 被逼的事件（回到船上、丟彈）要帶著是誰逼的。逼太久以前的不算。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, of } from './lab.js';
import { SPECS, SIT, group, setup, parts, WIN, BEHAVIORS, direct } from './fakes.js';

const T = setup().tables, seat = { ...setup().roles[0], start: { at: [0, 900, 9000], hdg: 0, speed: 100 } }, base = { roles: [seat], goal: { ...WIN, win: { t: 899 } }, endWhen: { t: 900 } };
/** 一定碰得到、不會傷到的機砲：只算逼到它 */
const tap = { ...parts().weapons, gun: { ...direct, canFire: undefined, spawn(_w, _a, to, _aim, _r, s) { const p = to.body.pos; s.pos = [p[0], p[1] + 30, p[2]]; s.vel = [0, -900, 0]; s.dies = 60; }, onHit: () => ({ kind: 'blast', power: 0, radiusM: 0 }) } };
/** 玩家朝第幾號開一發 */
const shoot = (b, id) => { b.act('target.pick', { unit: id }); b.act('fire.main'); const ev = run(b, 0.1); b.act('fire.main', undefined, true); return ev; };
const who = e => [e.who, e.by, e.credit, e.cause, e.weapon, e.hand];

test('被逼著飛回船上：離場那一筆寫得出是誰逼的；沒有人逼的那一架不寫', () => {
  const b = open({ ...base, tables: { ...T, units: { ...SPECS, deck: { ...SPECS.deck, carries: [{ what: 'jet', count: 2, intervalSec: 1, exit: 'deck' }] } } }, groups: [group('cv', 'red', 'deck', [0, 0, 0]), group('air', 'red', 'jet', [0, 0, 0], { count: 2, enter: 'event', more: { aboard: 'cv', ammo: {} } })] }, { weapons: tap });
  b.sit({ ...SIT, unit: 4 }); b.command({ to: 'cv', do: 'launch', group: 'air' }); run(b, 5); b.command({ to: 'air', do: 'withdraw' }); run(b, 6); shoot(b, 3); const l = of(run(b, 300), 'leave');
  assert.deepEqual(l.map(e => e.data.why), ['aboard', 'aboard']); assert.deepEqual(who(l.find(e => e.who === 3)), [3, 4, 4, 'under-fire', 'gun', true]); assert.equal(l.find(e => e.who === 2).credit, undefined);
});
test('被逼著丟掉炸彈：那一筆寫得出是誰逼的；沒有人逼的時候丟的不寫', () => {
  const S0 = BEHAVIORS['fixed-wing'], drops = { ...BEHAVIORS, 'fixed-wing': { ...S0, create: d => ({ ...S0.create(d), n: 0 }), control: (s, p, w) => ({ ...S0.control(s, p, w), jettison: s.n++ >= 120 ? 'bomb' : undefined }) } }, foe = { more: { ammo: { bomb: 2 } } };
  const go = hit => { const b = open({ ...base, groups: [group('foe', 'red', 'jet', [0, 900, 0], foe)] }, { weapons: tap, behaviors: drops }); b.sit({ ...SIT, unit: 2 }); run(b, 1); return of([...(hit ? shoot(b, 1) : []), ...run(b, 3)], 'jettison'); };
  assert.deepEqual(go(true).map(who), [[1, 2, 2, 'under-fire', 'gun', true]]); assert.deepEqual(go(false).map(e => [e.who, e.credit]), [[1, undefined]]);
});
