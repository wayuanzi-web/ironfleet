// 壓力測試的場面，不開瀏覽器：四段都開得起來、名額真的滿、跑得動、存得起來。畫面那一半在 stress-page.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { sim } from './stress/sim.mjs';
import { SCENES } from './stress/field.js';
/** 每一段開場最多的那一刻，各類至少要有幾個 */
const WANT = { fleet: { ship: 12, air: 24 }, landing: { fixed: 24, vehicle: 12, squad: 12, air: 8, ship: 4 }, harbor: { ship: 8, air: 24 }, 'horde-old': { ship: 12, air: 24 }, 'horde-new': { ship: 12, air: 24 } };
for (const s of SCENES) test(`${s.name}：名額擺滿，跑 20 秒不收場，存一份再接回來是同一刻`, async () => {
  const x = await sim(s.id, { sec: 20 }); assert.equal(x.state, 'fight', x.why); assert.deepEqual(x.odd, []);
  for (const [k, n] of Object.entries(WANT[s.id])) assert.ok(x.most[k] >= n, `${k}：最多同時 ${x.most[k]}，要 ${n}`);
  assert.ok(x.rounds > 20, `在飛的彈最多 ${x.rounds}`); assert.equal(x.again, x.hash);
});
