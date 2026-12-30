// 帶著船骸走三段：每一段都拿 JSON 存過的整場紀錄重開，開場、每一步、結果都和當場接著打的一樣。
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCore, carryIn } from '../../engine/core/index.js';
import { parts, RULES, island } from '../../engine/core/test/fakes.js';
import { replay } from '../../engine/core/replay.js';
import { campaign, part, enter, start, setupOf, sit, RT, group } from './chain-fight.mjs';

const core = makeCore(parts({ world: island })), json = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
/** 開進淺灘就沉的一艘 */
const sunk = (/** @type {string} */ id, /** @type {number} */ hdg, /** @type {number} */ z) => group(id, 'red', 'hull', [1150, 0, z], { hdg, more: { initial: { flood: [{ zone: 'a', frac: 4 }] } } });
/** 每一段各沉一艘，世界一路帶下去 @param {number} hdg */
const book = hdg => {
  const post = group('foe', 'red', 'post', [30000, 0, 0]), carry = (/** @type {string} */ from) => ({ carry: [{ from, world: ['wrecks', 'marks'] }] }), end = { endWhen: { t: 40 } };
  return campaign([part('one', { groups: [sunk('a', hdg, 0), post], ...end }), part('two', { groups: [sunk('b', -hdg, 100), post], ...end, ...carry('one') }), part('three', { groups: [sunk('c', hdg - 1, -100), post], ...end, ...carry('two') })], { win: { t: 1 } });
};
/** 最後一步那一段的開場，世界照帶進來的 @param {any} run @param {any} B */
const opened = (run, B) => core.createBattle({ ...setupOf(run, B), worldState: carryIn(run, B, { holds: RT.holdsBefore(run, B) }).world }, RULES);

test('帶著船骸走三段：整場紀錄過 JSON，開場雜湊、重播、結果都一樣；船骸一段多一筆，前面帶來的沒有編號', () => {
  for (const hdg of [-0.3, 0.3, -2.5, Math.PI - 1e-9]) {
    const B = book(hdg); let run = /** @type {any} */ (start(B));
    for (const n of [1, 2, 3]) {
      run = enter(run, B); const name = `航向 ${hdg} 第 ${n} 段`, b = opened(run, B); sit(b); while (!b.result() && b.clock.step < 6000) { if (b.clock.step % 90 === 30) b.act('steer', { as: 'stick', x: b.clock.step % 60 - 30, y: 0 }); b.step(1); }
      const r = b.result(); assert.ok(r, name); const w = /** @type {any[]} */ (r.worldState.wrecks); assert.deepEqual(w.map(x => x.name), ['a', 'b', 'c'].slice(0, n), name); assert.deepEqual(w.map(x => x.unit === null), w.map((_x, i) => i < n - 1), name);
      const c = opened(json(run), B), log = json(b.log()); assert.equal(c.log().head.setupHash, log.head.setupHash, name); assert.equal(replay(c, log, { hashes: b.hashes(), hashNow: () => c.hash() }), null, name); assert.deepStrictEqual(c.result(), r, name); assert.equal(c.hash(), b.hash(), name);
      run = { ...run, path: [...run.path.slice(0, -1), { ...run.path.at(-1), result: r }] }; assert.deepStrictEqual(json(run), run, name);
    }
    assert.equal(RT.nextStep(run, B).kind, 'end'); assert.deepEqual(RT.settleChain(json(run), B), RT.settleChain(run, B));
  }
});
