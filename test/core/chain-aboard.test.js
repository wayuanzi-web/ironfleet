// 搭載加好幾段：前一段收回船上算清掉的，下一段再放出來被打掉，整條鏈只算一個。
import test from 'node:test';
import assert from 'node:assert/strict';
import { condKey } from '../../engine/core/index.js';
import { campaign, part, campaignRun, group, SPECS } from './chain-fight.mjs';
import { setup } from '../../engine/core/test/fakes.js';

test('收回船上算清掉；帶到下一段又放出來、被打掉，整條鏈不再算一次，這一段自己的照算', () => {
  const T = setup().tables, more = { tables: { ...T, units: { ...T.units, deck: { ...SPECS.deck, carries: [{ what: 'jet', count: 4, intervalSec: 1, exit: 'deck' }] } } } };
  const cv = group('cv', 'red', 'deck', [0, 0, 0]), air = group('air', 'red', 'jet', [0, 0, 0], { count: 2, speed: 100, enter: 'event', more: { aboard: 'cv', ammo: {} } }), launch = { id: 'go', when: { t: 1 }, do: { order: 'cv', to: { do: 'launch', group: 'air' } } }, shot = { id: 'hit', when: { t: 12 }, do: { blast: { at: 'air', power: 999, radiusM: 400 } } };
  const carry = ['cv', 'air'].map(g => ({ from: 'one', group: g, fields: ['zones', 'alive'] })), all = { cleared: { group: 'air', atLeast: 'all' } }, key = condKey({ cleared: { group: 'air' } });
  const go = (home, atLeast) => { const B = campaign([part('one', { groups: [cv, air], more, endWhen: { t: 200 }, events: [launch, ...(home ? [{ id: 'home', when: { t: 20 }, do: { order: 'air', to: { do: 'withdraw' } } }] : [])] }), part('two', { groups: [cv, air], more, carry, ifSkipped: { cv: {}, air: {} }, fresh: ['pilot'], events: [launch, shot], endWhen: { any: [{ all: [all, { t: 13 }] }, { t: 60 }] } })], { win: { cleared: { group: 'air', atLeast } } }), x = campaignRun(B, [() => {}, () => {}]); return { have: x.fights.map(f => f.r.tally[key].have), sec: x.fights[1].sec, x }; };
  const a = go(true, 2); assert.deepEqual(a.x.fights[0].r.units.filter(u => u.group === 'air').map(u => [u.cleared, u.life]), [[true, 'ok'], [true, 'ok']]); assert.deepEqual(a.have, [2, 0]); assert.ok(a.sec < 30, '這一段自己的「全部清掉」照算'); assert.equal(a.x.end.outcome, 'win');
  // 沒有收回去的，第二段打掉才算
  const b = go(false, 2); assert.deepEqual(b.have, [0, 2]); assert.equal(b.x.end.outcome, 'win');
});
