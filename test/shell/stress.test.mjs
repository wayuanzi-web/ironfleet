// 壓力測試的場面，不開瀏覽器：四段都開得起來、名額真的滿、跑得動、存得起來。畫面那一半在 stress-page.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { sim } from './stress/sim.mjs';
import { SCENES } from './stress/field.js';
import { FULL_AT, jobs, keyOf, middle, nameOf, pace, textOf } from './stress/report.js';
/** 每一段開場最多的那一刻，各類至少要有幾個 */
const WANT = { fleet: { ship: 12, air: 24 }, landing: { fixed: 24, vehicle: 12, squad: 12, air: 8, ship: 4 }, harbor: { ship: 8, air: 24 }, 'horde-old': { ship: 12, air: 24 }, 'horde-new': { ship: 12, air: 24 } };
for (const s of SCENES) test(`${s.name}：名額擺滿，跑 20 秒不收場，存一份再接回來是同一刻`, async () => {
  const x = await sim(s.id, { sec: 20 }); assert.equal(x.state, 'fight', x.why); assert.deepEqual(x.odd, []);
  for (const [k, n] of Object.entries(WANT[s.id])) assert.ok(x.most[k] >= n, `${k}：最多同時 ${x.most[k]}，要 ${n}`);
  assert.ok(x.rounds > 20, `在飛的彈最多 ${x.rounds}`); assert.ok(x.same, '存一份、接回來、再存一份，內容不一樣'); assert.equal(x.lost, 0);
});

test('要跑的格：每一段先只有模擬，再兩種畫質各兩格；最後一格是精緻加原尺寸貼圖；全部跑時無雙開特效跑滿三分鐘', () => {
  const all = jobs(SCENES, { sec: 20, long: true }); assert.equal(all.length, SCENES.length * 5 + 1); assert.equal(new Set(all.map(keyOf)).size, all.length);
  assert.deepEqual({ ...all.at(-1) }, { scene: FULL_AT, load: 'fx', tier: 'fine', full: true, sec: 20 }); assert.deepEqual(all.filter((j) => j.sec === 180).map((j) => `${j.scene}/${j.tier}`), ['horde-old/standard', 'horde-old/fine', 'horde-new/standard', 'horde-new/fine']);
  assert.ok(jobs(SCENES, { sec: 8, long: false }).every((j) => j.sec === 8)); assert.equal(jobs([SCENES[0]], { sec: 8, long: false }).some((j) => j.full), false);
});
test('畫面速度：平均、最慢 5%、頓了幾下', () => {
  const p = pace([...Array(95).fill(16), ...Array(5).fill(100)]); assert.equal(p.frames, 100); assert.ok(Math.abs(p.fps - 1000 / 20.2) < 1e-9); assert.equal(p.low, 10); assert.equal(p.slow, 5); assert.deepEqual(pace([]), { frames: 0, fps: 0, low: 0, slow: 0 }); assert.equal(middle([9, 1, 5]), 5); assert.equal(middle([]), 0);
});
test('複製的字：每一格有名字、單位、數字；問不到的寫「－」；壞掉的寫原因', () => {
  const r = { scene: 'fleet', load: 'fx', tier: 'fine', full: true, sec: 8, at: '', frames: 1, fps: 41.6, low: 30, slow: 2, stepMs: 1.234, stepWorst: 3, paintMs: 9, memoryMB: 512.4, heapMB: null, draws: 200, tris: 512000, textures: 9, units: 36, shots: 70, shotsMax: 76, saveMs: 8.76, saveWorst: 12, keepMs: 20, saveKB: 400, waited: 2, plan: '' }, names = { fleet: '四艘航母' };
  assert.equal(nameOf(r, names), '四艘航母｜加煙與彈｜精緻＋原尺寸貼圖'); const t = textOf([r, { ...r, load: 'sim', full: false }, { ...r, error: '放不下' }], ['貼圖壓縮格式：ASTC'], names);
  assert.match(t, /^貼圖壓縮格式：ASTC\n/); assert.match(t, /每秒幾格 42，/); assert.match(t, /記憶體 MB 512，程式記憶體 MB －/); assert.match(t, /三角形（萬） 51\.2/); assert.match(t, /存一次毫秒（中間／最慢） 8\.8／12\.0/); assert.match(t, /四艘航母｜只有模擬\n　每秒幾格 －/); assert.match(t, /　放不下$/);
});
