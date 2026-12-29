// 真的浮沉、核心、沉沒的演出接起來走一次：打沉一艘，船況經過核心的快照與存檔，演出收得到、演的是錄的那一卷。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, named } from '../../engine/core/test/lab.js';
import { ship, group, parts } from '../../engine/core/test/fakes.js';
import { unit } from '../ship/shots.mjs';
import { doomed, theatre } from '../sink/helm.mjs';

test('真的船況經過快照與存檔都沒走樣，演出用錄的演', () => {
  const sink = unit('kagero-1945'), d = doomed(sink, 'cap-left'), give = structuredClone(d.u.sink);
  const surface = { ...ship, pose(s, b) { ship.pose(s, b); if (s.life === 'dying' && !b.sink) { b.sink = { ...give, at: 3 }; } } };
  const b = open({ player: null, roles: [], groups: [group('lc', 'blue', 'hull', [0, 0, 0], { more: { initial: { flood: [{ zone: 'a', frac: 3.9 }] } } }), group('foe', 'red', 'post', [30000, 0, 0])], endWhen: { t: 600 } }, { behaviors: { ...parts().behaviors, surface } });
  for (let i = 0; i < 7200 && named(b, 'lc')[0].life !== 'dying'; i++) run(b, 1 / 60);
  const save = b.save(), back = b.core.restoreBattle(save, b.rules); assert.deepEqual(named(b, 'lc')[0].sink, { ...d.u.sink, at: 3 }); assert.deepEqual(named(back, 'lc')[0].sink, { ...d.u.sink, at: 3 });
  for (const x of [b, back]) { const u = named(x, 'lc')[0], { S, step, notes } = theatre([{ ...d.u, id: u.id, life: u.life, sink: u.sink }], { sinkOf: () => sink }); step(); assert.equal(S.show(u.id), 'play', notes.join()); assert.equal(S.cine.from, 'tape', notes.join()); }
});
