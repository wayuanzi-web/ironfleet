// 九九艦爆的外形程式：尺寸照資料、翼尖摺起來進得了升降機、固定腳整條會掉而且碰得到地、減速板與掛架不打架、槍口對得上槍管、塗裝不貼到隔壁格、切塊遠近都有
import assert from 'node:assert/strict';
import test from 'node:test';
import build from '../../models/patches/d3a1.mjs';
import { PLAN } from '../../models/patches/d3a1/plan.mjs';
import { curve } from '../../models/patches/plane/kit.mjs';
import { wing } from '../../models/patches/plane/form.mjs';
import { anchorsOf, area, box, boxOf, close, fivePieces, inCells, make, node, turned, whole } from './plane-helper.mjs';

const once = make(build); const A = anchorsOf('d3a1');
test('尺寸照資料：全長 10.19、翼展 14.36、翼面積 34.97、槳徑 3.05', async () => {
  const b = box(whole(await once).filter((n) => n.getName() !== 'rearGun')); close(b[5] - b[2], 10.19, 0.02, '全長'); close(b[3] - b[0], 14.36, 0.02, '翼展'); close(area(PLAN), 34.97, 0.15, '翼面積'); close(PLAN.prop.r * 2, 3.05, 0.001, '槳徑');
});
test('全高：機身水平時輪底到垂尾頂是 3.85（另一說 3.35 待查證）', async () => close(PLAN.fin.top - box([node(await once, 'LOD0', 'intact')])[1], 3.85, 0.05, '全高'));
test('投放架甩下去，250 公斤炸彈從螺旋槳圓盤下面過；收著的時候不插進機腹', () => {
  const b = PLAN.bombArm; const R = 0.178; const L = 1.82; const down = b.at[1] - b.long * Math.sin(Math.PI / 2); assert.ok(b.max >= Math.PI / 2, '甩不到正下方'); assert.ok(down + R < -PLAN.prop.r - 0.1, `炸彈頂 ${down + R}，槳尖 ${-PLAN.prop.r}`);
  const h = A.hardpoints.belly.at; const [B, W] = [curve(PLAN.bottom), wing(PLAN)]; for (let k = -0.5; k <= 0.5; k += 0.05) { const z = h[2] + k * L; assert.ok(h[1] <= Math.min(B(z), z > W.le(0.1) && z < W.te(0.1) ? W.point(0.1, W.frac(0.1, z), false)[1] : 9) + 0.02, `z ${z.toFixed(2)} 的機腹比掛點低`); } close(b.at[2] + b.long, h[2], 0.1, '架子收起時的末端在掛點下面');
});
test('翼尖往上摺，摺起來進得去 11.5 公尺寬的升降機', async () => {
  const d = await once; for (const [name, side] of [['foldL', -1], ['foldR', 1]]) { const b = boxOf(turned(node(d, 'LOD0', name))); const out = side < 0 ? -b[0] : b[3]; assert.ok(out < 5.7 && out > 5.3, `${name} 摺起後最外面 ${out}`); assert.ok(b[4] > 1.2, `${name} 沒有往上摺`); }
  const b = box(whole(d).filter((n) => !/^fold/.test(n.getName()))); assert.ok(Math.max(b[3], -b[0]) < 5.5, `折線外還留著東西 ${b[0]}～${b[3]}`);
});
test('固定腳：輪底就是 groundY，會掉的方塊包得住整條腳', async () => {
  const d = await once; const low = box([node(d, 'LOD0', 'intact')])[1]; const patch = anchorsOf('d3a1'); close(low, -1.98, 0.005, '輪底'); for (const [id, s] of [['gear_l', -1], ['gear_r', 1]]) { const { pick } = patch.drops[id]; const x = pick[0].x.map((v) => v * s).sort((a, b) => a - b); assert.ok(x[0] < 1.61 && x[1] > 1.95 && x[1] < PLAN.cuts.wing, `${id} 的方塊 ${x}`); }
});
test('減速板在起落架外側、掛架在減速板外側，掛點貼著翼下表面', () => {
  const [a, b] = PLAN.wing.brake.x; assert.ok(a > PLAN.gear.x + PLAN.gear.pant.half, '減速板碰到輪罩'); const W = wing(PLAN); for (const [id, s] of [['wingL', -1], ['wingR', 1]]) { const { at } = A.hardpoints[id]; const x = at[0] * s; assert.ok(x > b + 0.15 && x < PLAN.wing.fold.x, `${id} 在 ${x}`); close(at[1], W.point(x, W.frac(x, at[2]), false)[1], 0.03, `${id} 的高度`); }
});
test('槍口對得上槍管，後座機槍往後打', async () => {
  const d = await once; const g = PLAN.guns.nose; for (const [id, s] of [['noseL', -1], ['noseR', 1]]) { const { at } = A.muzzles[id]; close(at[0], s * g.x, 0.005, id); close(at[1], g.y, 0.005, id); assert.ok(at[2] <= g.z && at[2] > g.z - 0.05, `${id} 槍口 z ${at[2]}`); }
  const b = box([node(d, 'LOD0', 'rearGun')]); const { at, dir } = A.muzzles.rear; assert.deepEqual(dir, [0, 0, 1]); close(at[2], b[5], 0.03, '後座槍口'); assert.ok(at[1] > b[1] && at[1] < b[4]);
});
test('塗裝：每個三角形都在貼圖上同一格裡', async () => inCells(await once, PLAN));
test('切開的五塊近看遠看都有，合起來和整架一樣大', async () => fivePieces(await once, PLAN, 'd3a1'));
