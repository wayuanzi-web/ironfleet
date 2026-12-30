// 九七艦攻的外形程式：尺寸照資料、外翼折起來左右不相碰也不碰座艙罩、輪子收得進翼裡、魚雷掛著不碰地面與螺旋槳、三個人的東西不穿出機身、槍口對得上、塗裝不越格、切塊遠近都有
import assert from 'node:assert/strict';
import test from 'node:test';
import build from '../../models/patches/b5n2.mjs';
import { PLAN } from '../../models/patches/b5n2/plan.mjs';
import { fuselage, wing } from '../../models/patches/plane/form.mjs';
import { at, curve } from '../../models/patches/plane/kit.mjs';
import { gearTurn } from '../../models/patches/plane/skin.mjs';
import { anchorsOf, area, box, boxOf, close, fivePieces, inCells, make, node, points, turned, whole } from './plane-helper.mjs';

const once = make(build); const A = anchorsOf('b5n2');
test('尺寸照資料：全長 10.30、翼展 15.52、翼面積 37.7、全高 3.70', async () => {
  const d = await once; const b = box(whole(d).filter((n) => n.getName() !== 'rearGun')); close(b[5] - b[2], 10.3, 0.02, '全長'); close(b[3] - b[0], 15.52, 0.02, '翼展'); close(area(PLAN), 37.7, 0.2, '翼面積'); close(PLAN.fin.top - box([node(d, 'LOD0', 'gearMR')])[1], 3.7, 0.02, '全高');
});
test('外翼折起來寬不超過 7.5 公尺，左翼疊在右翼上面，都不碰座艙罩', async () => {
  const d = await once; const [L, R] = ['foldL', 'foldR'].map((k) => [node(d, 'LOD0', k), ...node(d, 'LOD0', k).listChildren()].filter((n) => n.getMesh() && n.getExtras().axis && /^fold/.test(n.getName())).flatMap((n) => turned(n))); const b = boxOf([...L, ...R]); assert.ok(b[3] - b[0] < 7.5 && b[3] - b[0] > 7.2, `折起來寬 ${b[3] - b[0]}`);
  const T = curve(PLAN.canopy.top); for (const [name, Q] of [['左翼', L], ['右翼', R]]) for (const q of Q) if (Math.abs(q[0]) < 0.4 && q[2] > PLAN.canopy.front && q[2] < PLAN.canopy.end) assert.ok(q[1] > T(q[2]) + 0.03, `${name}碰到座艙罩 ${q}`);
  // 交疊的地方：每 10 公分一格，左翼最低比右翼最高還高
  const cell = (Q, pick, x) => { const l = Q.filter((q) => Math.abs(q[0] - x) < 0.06).map((q) => q[1]); return l.length ? pick(...l) : null; }; let both = 0; for (let x = -0.4; x <= 0.4; x += 0.1) { const [lo, hi] = [cell(L, Math.min, x), cell(R, Math.max, x)]; if (lo === null || hi === null) continue; both++; assert.ok(lo > hi, `x ${x.toFixed(1)} 兩翼相碰：左 ${lo}、右 ${hi}`); } assert.ok(both >= 2, '翼尖沒有交疊');
});
test('輪子收起來藏在翼裡，不穿出上表面、不低於下表面', async () => {
  const d = await once; const [W, F, G] = [wing(PLAN), fuselage(PLAN), gearTurn(PLAN)]; let [below, above] = [9, 9];
  for (const v of points(node(d, 'LOD0', 'gearMR'), (m) => m.getName() === 'rubber')) { const q = at(G.up, v); const s = Math.max(0.55, q[0]); const c = W.frac(s, q[2]); const low = W.point(s, c, false)[1]; below = Math.min(below, q[1] - (q[0] < 0.85 ? Math.min(low, F.bottomAt(q[2], q[0])) : low)); above = Math.min(above, W.point(s, c, true)[1] - q[1]); }
  assert.ok(below > 0, `離翼下表面 ${below}`); assert.ok(above > 0.004, `離翼上表面 ${above}`);
});
test('魚雷掛著：架子貼在魚雷上、不碰地面、讓開輪子與螺旋槳', async () => {
  const r = PLAN.rack; const h = A.hardpoints.belly; close(h.at[0], r.x, 0.001, '偏右'); close(h.at[1], r.y + r.r, 0.01, '掛點高度'); const L = 5.486; const ground = PLAN.gear.axle[1] - PLAN.gear.tyre; assert.ok(r.y - r.r - ground > 0.6, '離地太近'); assert.ok(h.at[2] - L / 2 > PLAN.prop.at[2] + 0.5, '魚雷頭伸到螺旋槳'); assert.ok(r.x + r.r < PLAN.gear.x - 0.5);
  // 沒有東西插進魚雷（架子的墊塊只碰到外皮）
  for (const q of points(node(await once, 'LOD0', 'intact'))) if (Math.abs(q[2] - h.at[2]) < L / 2) assert.ok(Math.hypot(q[0] - r.x, q[1] - r.y) > r.r - 0.02, `插進魚雷 ${q}`);
  // 尾輪著地時整條都離地：最後 1.2 公尺往後收細到半徑 12 公分
  const t = PLAN.tailWheel; const z0 = PLAN.gear.axle[2]; const slope = (t.axle[1] - t.r - ground) / (t.axle[2] - z0); const end = h.at[2] + L / 2; for (const [z, R] of [[end - 1.2, r.r], [end, 0.12]]) { const gap = r.y - R - ground - slope * (z - z0); assert.ok(gap > 0.05, `尾輪著地，z ${z.toFixed(2)} 離地只有 ${gap}`); }
});
test('三個人的座艙：每一個零件都在機身裡面', async () => {
  const d = await once; const F = fuselage(PLAN); let worst = [0]; for (const name of ['cockpit', 'fine']) for (const q of points(node(d, 'LOD0', name))) { if (q[1] > PLAN.cockpit.sill - 0.02 || q[1] < PLAN.cockpit.floor || q[2] < PLAN.cockpit.z0 || q[2] > PLAN.cockpit.z1) continue; const out = Math.abs(q[0]) - F.halfAt(q[2], q[1]); if (out > worst[0]) worst = [out, name, q]; } assert.ok(worst[0] < 0.003, `穿出機身 ${worst}`);
  assert.deepEqual(Object.keys(A.eyes), ['pilot', 'observer', 'gunner']);
});
test('沒有前射機槍；後座槍口對得上槍管', async () => {
  assert.deepEqual(Object.keys(A.muzzles), ['rear']); const b = box([node(await once, 'LOD0', 'rearGun')]); const { at: m, dir } = A.muzzles.rear; assert.deepEqual(dir, [0, 0, 1]); close(m[2], b[5], 0.03, '後座槍口'); assert.ok(m[1] > b[1] && m[1] < b[4]);
});
test('塗裝：每個三角形都在貼圖上同一格裡', async () => inCells(await once, PLAN));
test('襟翼整片在切面裡面，斷開時留在內翼', async () => { for (const [k, i] of [['flapL', 0], ['flapR', 3]]) { const b = box([node(await once, 'LOD0', k)]); assert.ok(Math.abs(b[i]) < PLAN.cuts.wing, `${k} 伸過切面 ${b[i]}`); } assert.ok(PLAN.cuts.wing < PLAN.wing.fold.x - PLAN.wing.fold.deep); });
test('切開的五塊近看遠看都有，合起來和整架一樣大', async () => fivePieces(await once, PLAN, 'b5n2'));
