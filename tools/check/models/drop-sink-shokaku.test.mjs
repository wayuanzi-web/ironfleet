// 會掉的零件只給畫面用：翔鶴、瑞鶴的艦島。其他的船在 drop-sink.test.mjs，拆開才能同時跑
import assert from 'node:assert/strict';
import test from 'node:test';
import { ISLAND, SHO, ZUI, near, put, real, same } from './drop-sink-helper.mjs';
import { find, triangles } from '../../models/lib/doc.mjs';

test('翔鶴的艦島會掉、瑞鶴借翔鶴的船身：瑞鶴借到完整的，用同一組方塊圈得到同一塊；兩艘的沉沒資料都不變', async (t) => {
  const w = real(t); const [a, z] = [await w.build(SHO), await w.build(ZUI)]; w.drops(SHO, ISLAND); const [b, y] = [await w.build(SHO), await w.build(ZUI)]; same(a, b, '翔鶴');
  const n = (r) => r.meta.tris.LOD0; assert.equal(n(y), n(z), '借來的船身三角形不少'); assert.deepEqual(y.index.layers.near.file, z.index.layers.near.file, '母檔填了，瑞鶴的成品不變'); assert.equal(y.units[0].hull.drops, undefined, '不會自動跟著有');
  w.drops(ZUI, ISLAND); const x = await w.build(ZUI); same(z, x, '瑞鶴'); const own = async (r) => triangles(find(await near(r), 'drop_island')).length / 9; assert.ok(await own(x) >= await own(b) && await own(b) > 300, `瑞鶴 ${await own(x)}、翔鶴 ${await own(b)}`);
});
test('翔鶴艦島頂的電探是全艦最高點：寫進 items，整體大小與塗裝座標不變', async (t) => {
  const w = real(t); put(w, SHO, 4, [{ id: 'radar-top', part: 'jp-radar-13', at: [12.5, 40, -41] }]); const a = await w.build(SHO); w.drops(SHO, { mast: { zone: 'bridge', items: ['radar-top'] } }); const b = await w.build(SHO); same(a, b, '翔鶴電探'); assert.equal(b.meta.uv1, a.meta.uv1); assert.ok(b.units[0].hull.drops.mast.hi[1] > a.units[0].hull.size.hi[1] + 1, '真的比原來最高的地方還高');
});
