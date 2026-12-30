// 零戰五二型的外形程式：玻璃朝外、收起來的輪子藏在翼裡、塗裝不貼到隔壁那一格、切塊遠近都有
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import build from '../../models/patches/a6m5.mjs';
import { ATLAS, fuselage, PLAN, PX, SCALE, wing } from '../../models/patches/a6m5/plan.mjs';
import { at } from '../../models/patches/a6m5/kit.mjs';
import { gearTurn } from '../../models/patches/a6m5/skin.mjs';
const make = async () => { const d = new Document(); d.createBuffer(); d.createScene().addChild(d.createNode('LOD0')); await build(d); return d; };
const once = make(); const node = (d, root, name) => d.getRoot().listNodes().find((n) => n.getName() === root).listChildren().find((n) => n.getName() === name);
const tris = function* (n, pick = () => true) { const t = n.getTranslation(); for (const p of n.getMesh().listPrimitives()) { if (!pick(p.getMaterial())) continue; const [P, U, I] = [p.getAttribute('POSITION'), p.getAttribute('TEXCOORD_1'), p.getIndices()]; for (let i = 0; i < I.getCount(); i += 3) { const v = [0, 1, 2].map((k) => I.getScalar(i + k)); yield { p: v.map((k) => P.getElement(k, []).map((x, c) => x + t[c])), uv: U && v.map((k) => U.getElement(k, [])) }; } } };
const box = (n) => { const lo = [9, 9, 9]; const hi = [-9, -9, -9]; for (const { p } of tris(n)) for (const q of p) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } return [...lo, ...hi]; };
test('座艙罩的玻璃朝外，不會只從裡面看得到', async () => {
  const d = await once; for (const name of ['intact', 'canopy']) { let all = 0; let out = 0; for (const { p: [a, b, c] } of tris(node(d, 'LOD0', name), (m) => m.getName() === 'glass')) { const [u, v] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])]; all++; if ((u[1] * v[2] - u[2] * v[1]) * a[0] + (u[2] * v[0] - u[0] * v[2]) * (a[1] - 0.3) > 0) out++; } assert.ok(all > 100, name); assert.equal(out, all, name); }
});
test('輪子收起來整個藏在翼裡：下面不低於翼下表面，上面不穿出翼上表面', async () => {
  const d = await once; const [W, F, G] = [wing(PLAN), fuselage(PLAN), gearTurn(PLAN)]; let [below, above] = [9, 9];
  for (const { p } of tris(node(d, 'LOD0', 'gearMR'), (m) => m.getName() === 'rubber')) for (const v of p) { const q = at(G.up, v); const s = Math.max(0.47, q[0]); const c = W.frac(s, q[2]); const low = W.point(s, c, false)[1]; below = Math.min(below, q[1] - (q[0] < 0.8 ? Math.min(low, F.bottomAt(q[2], q[0])) : low)); above = Math.min(above, W.point(s, c, true)[1] - q[1]); }
  assert.ok(below > 0.01 && below < 1, `離翼下表面 ${below}`); assert.ok(above > 0.004 && above < 1, `離翼上表面 ${above}`);
});
test('塗裝：每個三角形都在貼圖上同一格裡，不會貼到隔壁那一格', async () => {
  const d = await once; const pad = 0.03; const cells = Object.entries(ATLAS).map(([name, r]) => [name, r.at[0] - pad, r.at[1] - pad, r.at[0] + r.size[0] + pad, r.at[1] + r.size[1] + pad]); const bad = new Map(); let all = 0;
  for (const n of d.getRoot().listNodes().find((x) => x.getName() === 'LOD0').listChildren()) if (n.getMesh()) for (const { uv } of tris(n, (m) => m.getNormalTexture())) { all++; const q = uv.map(([x, y]) => [(x * PX[0]) / SCALE, (y * PX[1]) / SCALE]); if (!cells.some(([, x0, y0, x1, y1]) => q.every(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1))) bad.set(n.getName(), (bad.get(n.getName()) || 0) + 1); }
  assert.ok(all > 5000); assert.deepEqual(Object.fromEntries(bad), {});
});
test('切開的五塊在 LOD0 和 LOD1 都有，大小相近（天線這種細線遠處不畫）；合起來的外框就是整架', async () => {
  const d = await once; const whole = box(node(d, 'LOD0', 'intact')); const sum = [9, 9, 9, -9, -9, -9];
  for (const name of ['body', 'wingL', 'wingR', 'tail', 'nose']) { const [a, b] = [node(d, 'LOD0', name), node(d, 'LOD1', `${name}_m`)]; assert.ok(a.getExtras().piece && b.getExtras().piece, name); const [x, y] = [box(a), box(b)]; x.forEach((v, i) => { assert.ok(Math.abs(v - y[i]) < (name === 'body' ? 0.25 : 0.1), `${name} 第 ${i} 格 ${v} 和 ${y[i]}`); sum[i] = i < 3 ? Math.min(sum[i], v) : Math.max(sum[i], v); }); }
  whole.forEach((v, i) => assert.ok(Math.abs(v - sum[i]) < 0.02, `外框第 ${i} 格 ${v} 和 ${sum[i]}`)); assert.ok(node(d, 'LOD1', 'intact_m').getMesh());
});
