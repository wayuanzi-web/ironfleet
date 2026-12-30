// 上一段就沉了的，下一段一開場大家都知道：命令當場換下一個，不用先白跑一趟。規則在 engine/sense/README.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { battle, campaign, enter, group, part, start } from './chain-fight.mjs';

test('上一段就沉了、離場了的：下一段開場就知道，next 直接打下一隊，leave 直接離場', () => {
  const ship = (id, at, x = {}) => group(id, 'blue', 'hull', at, { more: { ammo: {} }, ...x }), a = ship('a', [0, 0, -30000]), b = ship('b', [6000, 0, 0]), carry = [{ from: 'one', group: 'a', fields: ['zones', 'alive'] }];
  const go = (ifTargetGone, how) => {
    const B = campaign([part('one', { groups: [a, b], endWhen: { t: 5 } }), part('two', { groups: [a, b, group('me', 'red', 'hull', [0, 0, 0], { order: { to: 'me', do: 'attack', target: 'a', ifTargetGone } })], carry, ifSkipped: { a: {} }, fresh: ['pilot', 'b', 'me'], endWhen: { t: 60 } })], { win: { survive: { sec: 1 } } });
    let run = battle(enter(start(B), B), B).run; const u = structuredClone(run.path[0].result.units), it = u.find(x => x.group === 'a'); Object.assign(it, how); run = { ...run, path: [{ ...run.path[0], result: { ...run.path[0].result, units: u } }] }; const f = battle(enter(run, B), B), id = [...f.b.snapshot().units.values()].find(x => x.group === 'me')?.id; return { ev: f.ev, id, me: f.b.snapshot().units.get(id) };
  };
  for (const how of [{ life: 'gone', cleared: true }, { left: 'withdrawn', cleared: true }]) {
    const n = go('next', how), shots = n.ev.filter(e => e.kind === 'fire' && e.who === n.id); assert.ok(shots.length > 3 && shots[0].step < 1200, `第一發在第 ${shots[0]?.step} 步`); assert.ok(n.me.pos[0] > 20 && n.me.pos[2] > -300, `直接去打下一隊：${n.me.pos}`);
    assert.equal(go('leave', how).ev.filter(e => e.kind === 'order-state' && e.data.why === 'target-gone').length, 1, '離場的當場就走');
  }
});
