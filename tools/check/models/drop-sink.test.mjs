// 會掉的零件只給畫面用：加了 drops 前後，沉沒資料、船形、面數與大小都不變；借船身的拿到的是還沒拆的；零件庫的零件可以跟著一起掉。
// 用 repo 裡真的大和、零戰、矢矧，圈的是真的煙囪、桅頂；陽炎用經典版的原檔，repo 裡那一艘怎麼改都不影響。翔鶴型在 drop-sink-shokaku.test.mjs：一個檔裡是排隊跑的，拆開才能同時跑
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { BIG, FUNNEL, KAGE, LAMP, PIPE, PLANE, TOP, YAHA, ZERO, layer, near, put, real, same, still } from './drop-sink-helper.mjs';
import { find, triangles } from '../../models/lib/doc.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { now } from './helper.mjs';

test('大和：煙囪、桅頂搬走，沉沒資料與船形一個字都不變；桅上的零件庫零件一起掉，不會懸空', async (t) => {
  const w = real(t); const a = await w.build(BIG); w.drops(BIG, { funnel: FUNNEL, radar_top: TOP }); const b = await w.build(BIG); same(a, b, '大和'); const doc = await near(b); assert.ok(triangles(find(doc, 'drop_funnel')).length / 9 > 1000);
  // 真的圈到會影響高度圖的東西：不算回去就會不同
  assert.ok(b.units[0].hull.drops.funnel.hi[1] > 31); const top = Math.max(...a.units[0].sink.levels); assert.ok(b.units[0].hull.drops.radar_top.hi[1] > top - 1 && b.units[0].hull.drops.radar_top.lo[1] > top - 10, '圈到最高的那一塊');
  // 煙囪頂多一座雷達：沒寫進同一件會懸空；用 items 寫進去就一起掉。近景也是
  fs.mkdirSync(path.join(w.at(BIG), 'detail'), { recursive: true }); writeJson(path.join(w.at(BIG), 'detail/4.json'), LAMP); const s = path.join(w.at(BIG), 'spec.json'); writeJson(s, { ...readJson(s), level: 4 }); fs.writeFileSync(path.join(w.dir, 'tools/models/patches/yamato-1945.mjs'), 'export function close() {}\n');
  const loose = await w.build(BIG); const hung = (x) => x.bad.filter((q) => /掉了以後/.test(q.text ?? q)); assert.ok(hung(await w.look(BIG, loose)).length, '沒寫 items 要擋下');
  w.drops(BIG, { funnel: { ...FUNNEL, items: ['radar-x'] }, radar_top: TOP }); const c = await w.build(BIG); assert.deepEqual(hung(await w.look(BIG, c)), []); assert.deepEqual(c.rules.bad, []);
  const [p, q] = [loose, c].map((r) => r.meta.tris); assert.equal(q.LOD0, p.LOD0, '三角形不多不少'); assert.equal(q.CLOSE, p.CLOSE); still(loose, c, '大和加雷達');
});
test('零戰（飛機，沒有沉沒資料）：圈走機腹副油箱，分區、接點、面數都不變', async (t) => {
  const w = real(t); const a = await w.build(ZERO); w.drops(ZERO, PLANE); const b = await w.build(ZERO); assert.equal(b.units[0].sink, null); same(a, b, '零戰'); assert.deepEqual(b.meta.joints, a.meta.joints);
});
test('items 寫錯：沒有這個代號、兩件都寫、只有第 5 級的，都會說', async (t) => {
  const w = real(t); fs.mkdirSync(path.join(w.at(BIG), 'detail'), { recursive: true }); writeJson(path.join(w.at(BIG), 'detail/5.json'), LAMP); const s = path.join(w.at(BIG), 'spec.json'); writeJson(s, { ...readJson(s), level: 5 }); fs.writeFileSync(path.join(w.dir, 'tools/models/patches/yamato-1945.mjs'), 'export function close() {}\n'); const bad = async (D, why) => { w.drops(BIG, D); await assert.rejects(w.build(BIG), why); }; const x = { zone: 'mid', items: ['radar-x'] };
  await bad({ a: { zone: 'mid', items: ['nope'] } }, /細節零件 nope 不存在/); await bad({ a: { ...FUNNEL, ...x }, b: { ...TOP, ...x } }, /a 和 b 都寫了 radar-x/); await bad({ a: x }, /只在近景/);
  // 第 5 級的和底下的煙囪寫成同一件：近景才有，平常版只有煙囪
  w.drops(BIG, { funnel: { ...FUNNEL, items: ['radar-x'] } }); const r = await w.build(BIG); assert.deepEqual(r.rules.bad, []); const c = await layer(r, r.index.layers.close[0]); const n = (d) => triangles(find(d, 'drop_funnel')).length; assert.ok(n(c) > n(await near(r)));
});
// 「整艘一片網格、沒有獨立船殼」的樣本：複本裡把陽炎換回經典版原檔與它的分區表
const imported = (w) => {
  const patch = readJson(new URL('./classic/kagero.patch.json', import.meta.url).pathname); const d = w.at(KAGE); const u = path.join(w.dir, 'packs/pacific/units/kagero-1945'); fs.rmSync(path.join(d, 'detail'), { recursive: true, force: true }); for (const f of ['params.json', 'outline.json']) fs.rmSync(path.join(d, f), { force: true });
  fs.copyFileSync(now('kagero'), path.join(d, 'source.glb')); for (const s of patch.steps) { delete s.breaches; delete s.drops; } writeJson(path.join(d, 'patch.json'), patch); writeJson(path.join(d, 'licenses.json'), { schema: 1, files: { 'source.glb': { author: '同一個專案的經典版', license: '自己做的', source: 'classic', changed: '沒有改' } } });
  writeJson(path.join(d, 'refs.json'), { ...readJson(path.join(d, 'refs.json')), source: { author: '同一個專案的經典版', license: '自己做的', classic: patch.from } });
  writeJson(path.join(d, 'spec.json'), { id: 'kagero-1945', schema: 1, level: 3, targetLevel: 4, origin: 'classic', template: null, parts: [], materials: [], flags: { bakedMounts: true, noHull: true, vertexPaint: true, bakedParts: true } });
  writeJson(path.join(u, 'zones.src.json'), { schema: 1, zones: patch.steps[0].zones.map((z) => ({ zone: z.zone, kind: 'hull', hp: 100, effects: ['power'] })) }); const c = (id, z0, z1, to) => ({ id, z0, z1, side: 'C', y0: -3.7, y1: 1.6, perm: 0.7, to });
  writeJson(path.join(u, 'sink.src.json'), { schema: 1, kind: 'generic', estimated: ['全部'], massT: 2500, gmM: 1, rollSec: 9, compartments: [c('B1', -57, -20, ['M1']), c('M1', -20, 20, ['A1']), c('A1', 20, 57, [])], cuts: [-20, 0, 20], weights: [{ z0: -30, z1: 30, tons: 900 }], magazines: [], openings: {}, clockScale: 30, counterFloodMaxM3: 100, innerBreach: 0.2 });
};
test('陽炎（沒有獨立船殼）：小艇寫進 items，單獨寫、和圈出來的煙囪寫同一件，沉沒資料都不變', async (t) => {
  const w = real(t); imported(w); put(w, KAGE, 4, [{ id: 'cutter-r', part: 'jp-cutter-9m', at: [4.4, 'deck+1.2', 6] }]); const a = await w.build(KAGE); const boat = { zone: 'mid', items: ['cutter-r'], floats: true };
  w.drops(KAGE, { cutter_r: boat }); const b = await w.build(KAGE); same(a, b, '只有小艇'); assert.equal(b.meta.uv1, a.meta.uv1); assert.deepEqual(b.meta.joints, a.meta.joints);
  // 這艘小艇真的伸到船外、又比甲板高：算進去的話高度圖一定會變
  const d = b.units[0].hull.drops.cutter_r; const row = a.units[0].hull.outline.rows.reduce((p, q) => (Math.abs(q[0] - d.at[2]) < Math.abs(p[0] - d.at[2]) ? q : p)); assert.ok(d.hi[1] > row[1] + 0.5 && d.hi[0] > Math.max(...row.slice(3)), `小艇 ${d.hi}，甲板 ${row}`);
  w.drops(KAGE, { stack: { ...boat, pick: PIPE } }); const c = await w.build(KAGE); same(a, c, '小艇和煙囪'); const doc = await near(c); assert.ok(triangles(find(doc, 'drop_stack_a')).length && triangles(find(doc, 'drop_stack_b')).length);
});
test('矢矧（自己做的）：第 3 級的小艇寫進 items，模型檢查過得了；沉沒資料不變', async (t) => {
  const w = real(t); const f = path.join(w.at(YAHA), 'params.json'); const a = await w.build(YAHA); const was = await w.look(YAHA, a); writeJson(f, { ...readJson(f), drops: { launch: { zone: 'mid', items: ['launch'], floats: true } } }); const b = await w.build(YAHA); same(a, b, '矢矧'); assert.equal(b.meta.uv1, a.meta.uv1); assert.deepEqual((await w.look(YAHA, b)).bad, was.bad);
  // 等級還沒升上去就先寫：不說「不存在」，說等級不夠
  writeJson(path.join(w.at(YAHA), 'detail/4.json'), [{ id: 'later', part: 'jp-radar-13', at: [0, 24, -12], why: '測試', src: '測試', conf: '低' }]); writeJson(f, { ...readJson(f), drops: { later: { zone: 'bridge', items: ['later'] } } }); await assert.rejects(w.build(YAHA), /等級比 spec.json 的 level 高/);
});
