// 兩段、兩個角色、四種組合：真的格式包組開場、真的核心打，一路走到結算。只有場面換成空的；畫面那一半在 legs-page.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSetup, openCampaign, routeParts } from '../../engine/schema/index.js';
import * as core from '../../engine/core/index.js';
import { openRun } from '../../engine/shell/run.js';
import { CAMPAIGN } from './content.js';
import { FOUR, LEGS, reader } from './legs.js';
import { pilot } from './horde.mjs';
import { FILES_READ, rig, settle } from './rig.mjs';
const campaign = openCampaign(reader(FILES_READ), CAMPAIGN), route = core.makeRoute(routeParts());
/** 走一條：每一段坐哪個角色 @param {any} mix @param {string[]} seats @param {any} [more] */
function start(mix, seats) {
  let n = 0; const setups = [], r = rig({ campaign, route, build: (run) => { const s = buildSetup(run, campaign, { ...core, ...route }); setups.push(s); return s; }, crew: () => ({ seed: 5, slots: core.openSlots(4, core.limits), role: seats[n++ % seats.length], loadout: null, assists: [] }), ui: { choose: async () => 'haze', result: () => {} } });
  return { ...r, setups, run: r.flow.begin(openRun({ ...LEGS, ...mix })) };
}
/** 打到 `f()` 為止 */
const until = async (f, flow, sec = 730) => { const drive = pilot(); for (let i = 0; i < sec * 4 && !f(); i++) { if (flow.state === 'fight') drive(flow.battle, i); for (let k = 0; k < 15 && flow.state === 'fight'; k++) flow.frame(1 / 60); await settle(); } };

for (const [i, mix] of FOUR.entries()) test(`${mix.arms} ${mix.rampage ? `無雙 ${mix.rampage} 倍` : ''}：兩段換角色走到結算，前一段的船帶得過去，段間選的有用`, { timeout: 60000 }, async () => {
  const seats = i % 2 ? ['wing', 'pilot'] : ['pilot', 'wing'], x = start(mix, seats); await x.run; await until(() => x.flow.state === 'result', x.flow); assert.equal(x.flow.state, 'result');
  const run = x.flow.run, legs = run.path.filter((s) => s.kind === 'seg'); assert.deepEqual(run.path.map((s) => [s.kind, s.kind === 'seg' ? s.seg : s.picked]), [['seg', 'far'], ['choice', 'haze'], ['seg', 'near']]);
  assert.deepEqual(legs.map((s) => s.role), seats); assert.deepEqual(x.setups.map((s) => s.player.role), seats); assert.equal(x.setups.at(-1).env.visibilityKm, 12); assert.ok(x.setups.at(-1).chainState, '看得到前一段');
  assert.equal(legs[0].result.chain, 'next'); assert.ok(['win', 'lose'].includes(x.flow.chain.outcome), x.flow.chain.outcome); assert.equal(legs[1].result.outcome, x.flow.chain.outcome);
  if (mix.rampage) assert.equal(x.flow.chain.outcome, 'win', JSON.stringify(x.flow.chain.because)); else assert.ok(x.flow.chain.because, '輸贏都講原因');   // 替身駕駛沒有無雙時會被打下來，輸贏不當標準
  if (mix.rampage) assert.ok(legs[0].result.rampage && legs[1].result.rampage, '每一段都有無雙的帳');
  if (mix.rampage) { // 護航艦原本 2 艘：第二段的總數照第一段的，不再乘一次；同一艘跨段是同一個，前段沒了的不會再出來
    const [a, b] = legs.map((l) => l.result.units.filter((u) => u.group === 'dd')), ids = (l) => l.map((u) => u.same).sort(); assert.equal(a.length, 2 * mix.rampage); assert.deepEqual(ids(b), ids(a)); assert.equal(new Set(ids(a)).size, a.length);
  }
});
test('第二段重來：第一段的結果與選的不動，只重打第二段', { timeout: 60000 }, async () => {
  const x = start(FOUR[2], ['pilot', 'wing']); await x.run; await until(() => x.flow.run?.path.length === 3 && x.flow.state === 'fight', x.flow, 60); const was = structuredClone(x.flow.run.path.slice(0, 2)); x.flow.redo(); await settle(); for (let i = 0; i < 50 && x.flow.state !== 'fight'; i++) await settle();
  assert.equal(x.flow.state, 'fight'); assert.deepEqual(x.flow.run.path.slice(0, 2), was); assert.equal(x.flow.run.path[2].restarts, 1); await x.flow.quit({ forget: true });
});
