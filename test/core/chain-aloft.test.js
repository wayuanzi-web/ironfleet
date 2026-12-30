// 母艦在前一段沉了、天上的飛機還活著：下一段這幾架從空中開始。規則在 engine/core/DAMAGE.md「搭載」
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleared } from './aboard-play.mjs';
import { battle, campaign, core, enter, group, part, setupOf, start, SPECS } from './chain-fight.mjs';
import { RULES, setup } from '../../engine/core/test/fakes.js';

test('母艦在前一段沉了、飛機還在天上：下一段從空中開始，照放出來以後的命令做，照樣打得掉、算數量；沒有地方降落就離場', () => {
  const T = setup().tables, three = { ...T, units: { ...T.units, deck: { ...SPECS.deck, carries: [{ what: 'jet', count: 3, intervalSec: 1, exit: 'deck' }] } } };
  const cv = group('cv', 'red', 'deck', [0, 0, 0]), air = group('air', 'red', 'jet', [0, 0, 0], { count: 3, speed: 0, enter: 'event', more: { aboard: 'cv', ammo: {} } }), spare = group('spare', 'red', 'deck', [3000, 0, 0]);
  const launch = (t, then) => ({ id: 'go', when: { t }, do: { order: 'cv', to: { do: 'launch', group: 'air', ...(then ? { then } : {}) } } }), carry = ['cv', 'air'].map(g => ({ from: 'one', group: g, fields: ['zones', 'alive'] }));
  const flown = (then, sec, groups = []) => { const B = campaign([part('one', { groups: [cv, air], more: { tables: three }, events: [launch(1)], endWhen: { t: 20 } }), part('two', { groups: [cv, air, ...groups], more: { tables: three }, carry, ifSkipped: { cv: {}, air: {} }, fresh: ['pilot', 'spare'], events: [launch(2, then), { id: 'home', when: { t: 30 }, do: { order: 'air', to: { do: 'withdraw' } } }], endWhen: { t: sec } })], { win: cleared({ atLeast: 'all' }) });
    let run = battle(enter(start(B), B), B).run; const u = structuredClone(run.path[0].result.units); assert.deepEqual(u.map(x => x.life).slice(1, 4), ['ok', 'ok', 'ok']); u[0].life = 'gone'; u[0].cleared = true;   // 直接寫成沉了
    run = { ...run, path: [{ ...run.path[0], result: { ...run.path[0].result, units: u } }] }; const x = enter(run, B), first = core.createBattle(setupOf(x, B), RULES), f = battle(x, B, undefined, 1000); first.step(1); return { f, at: [...first.snapshot().units.values()].filter(q => q.group === 'air'), hold: id => f.b.hold(id) }; };
  const a = flown({ do: 'goto', at: [0, 900, -20000] }, 25, [spare]); assert.equal(a.at.length, 3, '一開場就在場'); assert.ok(a.at.every(q => q.pos[1] >= 150 && Math.hypot(...q.vel) > 50), a.at.map(q => [q.pos[1], q.vel]).join()); assert.deepEqual(a.hold(5), [], '不佔別艘的位置');
  const end = a.f.r.units.filter(q => q.group === 'air'); assert.ok(end.every(q => q.life === 'ok' && q.pos[2] < -2000), `照 then 飛過去：${end.map(q => q.pos[2]).join()}`); assert.equal(a.f.r.outcome, 'lose', '還在天上就不算清掉');
  const b = flown(null, 900); assert.deepEqual(b.f.ev.filter(e => e.kind === 'leave').map(e => e.data.why), ['withdraw', 'withdraw', 'withdraw']); assert.equal(b.f.r.outcome, 'win');
});
