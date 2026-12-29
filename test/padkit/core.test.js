// 用真的戰場核心：同一段操作在經典、一致、左右對調做出來，照紀錄重播，每一段的雜湊都相同。
// 單位、武器、世界還是核心自己測試用的那一套（真的行為在 1-6～1-8），時鐘、座位、紀錄、重播、雜湊是真的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../../engine/core/index.js';
import { BUSY, open } from '../../engine/core/test/lab.js';
import { rig } from './rig.mjs';

const SEC = 12, ME = { unit: 10, seat: 'air', preset: 'fighter', assists: [], turnFeel: 'arcade' };
/** 推桿、邊推邊開火、投彈、放開、再推另一邊 */
function script(r) {
  const [a, b] = r.push(64 / 127, 38 / 127), [c, d] = r.push(-90 / 127, 20 / 127);
  r.run(0.2).down('s', 'STICK').move('s', 'STICK', a, b).run(1).down('g', r.where('W1')).run(1.5).up('g').run(0.2);
  r.move('s', 'STICK', c, d).run(1).tap('W2').run(1).up('s').run(0.5).tap('S1');
  return r.run(1);
}
/** 把這份紀錄餵進真的核心 */
function play(log, seed = 5) {
  const b = open({ ...BUSY(), seed }), hashes = [];
  b.sit(ME);
  replay(b, { entries: log.map((e) => ({ kind: 'action', ...e })) }, { until: SEC * 60, onStep: () => { if (b.clock.step % 60 === 0) hashes.push(b.hash()); } });
  return { hashes, log: b.log(), took: b.log().entries.filter((e) => e.kind === 'action').map((e) => e.a) };
}
test('同一段操作在三種版面做出來，真的核心重播的雜湊逐秒相同；少一筆就不同', () => {
  const all = [['classic', false], ['unified', false], ['unified', true], ['classic', true]].map(([id, mirror]) => script(rig('air/fighter', id, { control: { mirror } })).log);
  const base = play(all[0]);
  assert.equal(base.hashes.length, SEC);
  for (const a of ['steer', 'fire.main']) assert.ok(base.took.includes(a), `核心沒有收到 ${a}：${base.took}`);
  for (const log of all.slice(1)) { assert.deepEqual(log, all[0]); assert.deepEqual(play(log).hashes, base.hashes); }
  const i = all[0].findIndex((e) => e.a === 'steer');
  assert.notDeepEqual(play(all[0].filter((_, n) => n !== i)).hashes, base.hashes, '拿掉一筆推桿，結果應該不同');
});
