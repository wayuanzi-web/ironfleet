// 無雙從外殼這一頭走一遍（不開瀏覽器）：總數、批數、同場上限、換機、三種難度、結算那幾行、畫面那一條寫什麼。
import test from 'node:test';
import assert from 'node:assert/strict';
import { hordeOf } from '../../engine/shell/horde.js';
import { resultOf } from '../../engine/shell/result.js';
import { openRun } from '../../engine/shell/run.js';
import { SWARM } from './content.js';
import { round } from './horde.mjs';
import { rig, settle } from './rig.mjs';

const view = (x = {}, unit = 7) => ({ player: { unit, stat: { hdg: Math.PI / 2 } }, rampage: { left: 12, combo: { count: 0, leftSec: 0, ofSec: 10 }, timeLeftSec: 500, groups: [], ...x } });
const G = (x) => ({ group: 'a', total: 9, cleared: 0, entered: 3, batch: 1, batches: 3, state: 'idle', nextSec: null, fromDeg: null, ...x });

test('那一條寫什麼：沒開無雙不出現；連一個不叫連殺；最後一分鐘才提醒限時', () => {
  assert.equal(hordeOf({ player: { unit: 1, stat: {} }, rampage: null }), null);
  assert.deepEqual(hordeOf(view()), { left: 12, combo: null, fade: 0, next: null, late: null });
  assert.equal(hordeOf(view({ combo: { count: 1, leftSec: 9, ofSec: 10 } })).combo, null); const c = hordeOf(view({ combo: { count: 5, leftSec: 2.5, ofSec: 10 } })); assert.deepEqual([c.combo, c.fade], [5, 0.25]);
  assert.equal(hordeOf(view({ combo: null })).combo, null); assert.equal(hordeOf(view({ timeLeftSec: 59.2 })).late, 60);
});
test('下一批：好幾群在倒數講最快的；箭頭是相對機頭；名額滿了寫待命，不倒數；換機時沒有箭頭', () => {
  const groups = [G({ group: 'a', state: 'countdown', nextSec: 4.2, fromDeg: 0 }), G({ group: 'b', state: 'countdown', nextSec: 1.1, fromDeg: 180 }), G({ group: 'c', state: 'standby' })];
  assert.deepEqual(hordeOf(view({ groups })).next, { sec: 2, turn: 90 }); assert.deepEqual(hordeOf(view({ groups: [groups[0]] })).next, { sec: 5, turn: 270 });
  assert.deepEqual(hordeOf(view({ groups: [groups[2], G()] })).next, { sec: null, turn: null }); assert.deepEqual(hordeOf(view({ groups }, null)).next, { sec: 2, turn: null });
});
test('2 倍、3 倍、兩種兵器：敵人總數是原來的倍數，兩種兵器一樣；同場不超過上限；打得贏；結算有連殺、批數、加成', async () => {
  for (const rampage of [2, 3]) for (const arms of ['historic', 'breakthrough']) {
    const g = await round({ rampage, arms, seed: 11 }), n = (id) => g.res.units.filter((u) => u.group === id).length, at = `${arms} ${rampage}`;
    assert.deepEqual([n('flag'), n('dd'), n('cap')], [1, 2 * rampage, 6 * rampage], at); assert.ok(g.seen.live <= 8, at); assert.equal(g.seen.late, 0, at); assert.deepEqual([g.res.outcome, g.state], ['win', 'result'], at);
    assert.equal(g.res.units.filter((u) => u.group === 'pilot').length, 1); const [done, of] = g.res.rampage.batches; assert.ok(done > 0 && done <= of, at); assert.ok(g.res.rampage.combo >= g.seen.combo && g.res.rampage.combo >= 1, at); assert.equal(!!g.setup.boost, arms === 'historic', at);
    const run = { ...openRun({ ...SWARM, arms, rampage }), path: [{ kind: 'seg', step: 'swarm', seg: 'swarm', role: 'pilot', assists: [], restarts: 0, result: g.res }] }, card = resultOf(g.chain ?? { outcome: 'win', because: { text: 'x', args: {} }, total: 1, stars: [] }, run, { text: 'trial', weights: { win: 1, star: 1 }, has: () => false, boost: arms === 'historic' ? '威力 ×2' : '' });
    assert.deepEqual([card.combo, card.waves], [g.res.rampage.combo, [done, of]]); assert.equal(!!card.boost, arms === 'historic');
  }
});
test('慢慢打：上一批還在場，滿 40 秒下一批照樣來', async () => { const g = await round({ rampage: 3, seed: 5, slow: true }); assert.equal(g.seen.late, 0); assert.ok(g.seen.enter.length > 1); assert.ok(g.seen.live <= 8); });
test('三種難度：敵我兵器的數值一模一樣，總數也一樣；沒開無雙的照原來的數量', async () => {
  const of = async (difficulty, rampage) => { const r = rig(); await r.flow.begin({ schema: 1, ...SWARM, rampage, difficulty, challenges: [], variants: [], pickedOrder: null, path: [] }); const s = r.flow.place.setup, n = [...r.flow.battle.save().S?.units ?? []].length; await r.flow.quit({ forget: true }); return { units: JSON.stringify(s.tables.units), weapons: JSON.stringify(s.tables.weapons), scale: JSON.stringify(s.scale), boost: JSON.stringify(s.boost), n }; };
  const [a, b, c] = [await of('easy', 3), await of('normal', 3), await of('hard', 3)]; assert.deepEqual(a, b); assert.deepEqual(b, c); assert.equal((await of('normal', 0)).units, b.units);
});
test('換了一架：真的飛機一回來就有速度；坐回去那一刻存一份，接得回來', async () => {
  const r = rig(); await r.flow.begin({ schema: 1, ...SWARM, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [] }); const b = r.flow.battle, pos = () => b.snapshot().units.get(b.snapshot().player.unit), me = b.snapshot().player.unit;
  let gap = 0, kept = 0; const has = () => [r.shelf.get('auto-a'), r.shelf.get('auto-b')].filter(Boolean).length;
  for (let i = 0; i < 60 * 90 && !r.log.includes('player-lost'); i++) { b.act('steer', { as: 'circle', x: 0, y: 0, dir: [0, -0.6, -0.8] }); r.flow.frame(1 / 60); } assert.ok(r.log.includes('player-lost')); assert.equal(has(), 0);
  while (b.snapshot().player.unit === null && gap < 600) { r.flow.frame(1 / 60); gap++; if (has()) kept = gap; } await settle(); assert.ok(gap >= 178 && gap <= 181, String(gap)); assert.equal(b.snapshot().player.unit, me); assert.ok(kept === 0 || kept >= gap - 1); assert.equal(has(), 1);
  assert.ok(Math.hypot(...pos().vel) > 200, `回來的時候 ${Math.hypot(...pos().vel)} 公尺每秒`); const saved = r.shelf.get('auto-a') ?? r.shelf.get('auto-b'), was = b.snapshot().step; assert.ok(Math.abs(saved.step - was) <= 1); await r.flow.quit({ forget: true });
});
