// 甲板魚雷誘爆：重巡的魚雷管那一區是弱點。一兩枚炸彈不爆，三枚才爆；打別的地方不會引爆它
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { makeFlood } from '../../../engine/ship/flood/index.js';

const ROOT = path.resolve(import.meta.dirname, '../../..'); const DIR = path.join(ROOT, 'packs/pacific/units/myoko-1942');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); const sink = read('sink.json'); const tubes = sink.magazines.filter((m) => m.kind === 'tt');
/** n 枚炸彈打在 z，看哪一庫爆。`magazine` 有寫就是直接打中那一庫 */
const bombs = (n, z, magazine) => {
  const F = makeFlood({ hz: 10 }); const s = F.create(sink, {}); const news = []; let done = 0;
  for (let i = 0; i < 3000; i++) { if (done < n && i >= done * 20) { const local = [6, 1e3, z]; F.hole(s, { local, kind: 'deck' }); F.fire(s, { local }); if (magazine) F.strike(s, { by: 'bomb', magazine }); done++; } F.step(s, 5000); news.push(...s.news.splice(0)); }
  return { boom: news.filter((e) => e.kind === 'cookoff').map((e) => e.magazine), broke: news.some((e) => e.kind === 'break') || s.S.B.length > 1, sinking: s.dyingAt >= 0 };
};

test('魚雷庫只有一座，前後都在魚雷管分區裡面', () => {
  assert.equal(tubes.length, 1); const [m] = tubes;
  for (const id of ['tubes-starboard', 'tubes-port']) { const z = read('hull.json').zones.find((q) => q.zone === id); assert.ok(m.z0 >= z.at[2] - z.size[2] / 2 && m.z1 <= z.at[2] + z.size[2] / 2, `${id} 沒有蓋住 ${m.z0} 到 ${m.z1}`); }
});
test('打中魚雷管：一枚、兩枚不爆，三枚爆而且船身斷開', () => {
  const [m] = tubes; const z = (m.z0 + m.z1) / 2;
  for (const n of [1, 2]) assert.deepEqual(bombs(n, z, m.id), { boom: [], broke: false, sinking: false }, `${n} 枚`);
  assert.deepEqual(bombs(3, z, m.id), { boom: [m.id], broke: true, sinking: true }); assert.deepEqual(bombs(3, z).boom, [m.id], '只靠火燒也會爆');
});
test('打別的地方，不會引爆魚雷', () => { for (const z of [-80, -45, -20, 0, 55, 80]) assert.ok(!bombs(3, z).boom.includes(tubes[0].id), `z ${z}`); });
