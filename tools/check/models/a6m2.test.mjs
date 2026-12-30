// 零戰二一型的外形程式：尺寸照資料、翼尖摺得起來、收起來的輪子藏在翼裡、塗裝不貼到隔壁格、切塊遠近都有、機首不是五二型換漆
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import build from '../../models/patches/a6m2.mjs';
import { PLAN } from '../../models/patches/a6m2/plan.mjs';
import { PLAN as M52 } from '../../models/patches/a6m5/plan.mjs';
import { fuselage, wing } from '../../models/patches/plane/form.mjs';
import { at, spin } from '../../models/patches/plane/kit.mjs';
import { gearTurn } from '../../models/patches/plane/skin.mjs';

const make = async () => { const d = new Document(); d.createBuffer(); d.createScene().addChild(d.createNode('LOD0')); await build(d); return d; };
const once = make();
const root = (d, name) => d.getRoot().listNodes().find((n) => n.getName() === name);
const node = (d, lod, name) => root(d, lod).listChildren().find((n) => n.getName() === name);
const tris = function* (n, pick = () => true) {
  const t = n.getTranslation();
  for (const p of n.getMesh().listPrimitives()) {
    if (!pick(p.getMaterial())) continue;
    const [P, U, I] = [p.getAttribute('POSITION'), p.getAttribute('TEXCOORD_1'), p.getIndices()];
    for (let i = 0; i < I.getCount(); i += 3) {
      const v = [0, 1, 2].map((k) => I.getScalar(i + k));
      yield { p: v.map((k) => P.getElement(k, []).map((x, c) => x + t[c])), uv: U && v.map((k) => U.getElement(k, [])) };
    }
  }
};
const boxOf = (points) => { const b = [99, 99, 99, -99, -99, -99]; for (const q of points) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], q[k]); b[k + 3] = Math.max(b[k + 3], q[k]); } return b; };
const box = (nodes, pick) => boxOf(nodes.flatMap((n) => [...tris(n, pick)].flatMap(({ p }) => p)));
const whole = (d, lod = 'LOD0') => root(d, lod).listChildren().filter((n) => n.getMesh() && !n.getExtras().piece && !n.getName().startsWith('part_'));
const area = (P) => { const W = wing({ ...P, wing: { ...P.wing, ext: [0, 0] } }); const n = 4000; let a = 0; for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n) * P.wing.span; a += ((W.te(s) - W.le(s)) * P.wing.span * 2) / n; } return a; };
const close = (a, b, gap, what) => assert.ok(Math.abs(a - b) <= gap, `${what} ${a.toFixed(3)}，應該是 ${b}`);

test('尺寸照資料：全長 9.06、翼展 12、翼面積 22.44、槳徑 2.9', async () => {
  const b = box(whole(await once));
  close(b[5] - b[2], 9.06, 0.02, '全長'); close(b[3] - b[0], 12, 0.02, '翼展'); close(area(PLAN), 22.44, 0.12, '翼面積'); close(PLAN.prop.r * 2, 2.9, 0.001, '槳徑');
});
test('翼尖摺起來翼展剩 11 公尺，左右都往上摺', async () => {
  const d = await once;
  for (const [name, side] of [['foldL', -1], ['foldR', 1]]) {
    const n = node(d, 'LOD0', name); const x = n.getExtras(); assert.equal(Math.max(Math.abs(x.min), Math.abs(x.max)).toFixed(2), '1.57', name);
    const turn = spin(x.axis, Math.abs(x.min) > x.max ? x.min : x.max, x.pivot); const b = boxOf([...tris(n)].flatMap(({ p }) => p).map((q) => at(turn, q)));
    const out = side < 0 ? -b[0] : b[3]; assert.ok(out < 5.6 && out > 5.4, `${name} 摺起後最外面 ${out}`); assert.ok(b[4] > 0.6, `${name} 沒有往上摺 ${b[4]}`);
  }
  const rest = whole(d).filter((n) => !/^fold/.test(n.getName())); const b = box(rest); assert.ok(b[3] < 5.53 && b[0] > -5.53, `折線外還留著東西 ${b[0]}～${b[3]}`);
});
test('輪子收起來整個藏在翼裡：下面不低於翼下表面，上面不穿出翼上表面', async () => {
  const d = await once; const [W, F, G] = [wing(PLAN), fuselage(PLAN), gearTurn(PLAN)]; let [below, above] = [9, 9];
  for (const { p } of tris(node(d, 'LOD0', 'gearMR'), (m) => m.getName() === 'rubber')) for (const v of p) {
    const q = at(G.up, v); const s = Math.max(0.47, q[0]); const c = W.frac(s, q[2]); const low = W.point(s, c, false)[1];
    below = Math.min(below, q[1] - (q[0] < 0.8 ? Math.min(low, F.bottomAt(q[2], q[0])) : low)); above = Math.min(above, W.point(s, c, true)[1] - q[1]);
  }
  assert.ok(below > 0.01 && below < 1, `離翼下表面 ${below}`); assert.ok(above > 0.004 && above < 1, `離翼上表面 ${above}`);
});
test('座艙罩的玻璃朝外', async () => {
  const d = await once;
  for (const name of ['intact', 'canopy']) {
    let all = 0; let out = 0;
    for (const { p: [a, b, c] } of tris(node(d, 'LOD0', name), (m) => m.getName() === 'glass')) { const [u, v] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])]; all++; if ((u[1] * v[2] - u[2] * v[1]) * a[0] + (u[2] * v[0] - u[0] * v[2]) * (a[1] - 0.3) > 0) out++; }
    assert.ok(all > 100, name); assert.equal(out, all, name);
  }
});
test('塗裝：每個三角形都在貼圖上同一格裡', async () => {
  const d = await once; const { cells: atlas, px, scale } = PLAN.atlas; const pad = 0.03; const bad = new Map(); let all = 0;
  const cells = Object.values(atlas).map((r) => [r.at[0] - pad, r.at[1] - pad, r.at[0] + r.size[0] + pad, r.at[1] + r.size[1] + pad]);
  for (const n of root(d, 'LOD0').listChildren()) if (n.getMesh()) for (const { uv } of tris(n, (m) => m.getNormalTexture())) {
    all++; const q = uv.map(([x, y]) => [(x * px[0]) / scale, (y * px[1]) / scale]);
    if (!cells.some(([x0, y0, x1, y1]) => q.every(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1))) bad.set(n.getName(), (bad.get(n.getName()) || 0) + 1);
  }
  assert.ok(all > 5000); assert.deepEqual(Object.fromEntries(bad), {});
});
test('切開的五塊在 LOD0 和 LOD1 都有', async () => {
  const d = await once;
  for (const name of ['body', 'wingL', 'wingR', 'tail', 'nose']) { const [a, b] = [node(d, 'LOD0', name), node(d, 'LOD1', `${name}_m`)]; assert.ok(a.getExtras().piece && b.getExtras().piece, name); assert.ok([...tris(b)].length > 20, `${name}_m 是空的`); }
});
test('不是五二型換漆：機砲不伸出前緣、下巴有進氣口、排氣管一邊一根、引擎罩較短', async () => {
  const d = await once; const W = wing(PLAN); const g = PLAN.guns.wing;
  assert.ok(Math.abs(g.z - W.le(g.x)) < 0.05, `砲口離前緣 ${g.z - W.le(g.x)}`); assert.ok(M52.guns.wing.z < g.z - 0.2, '五二型的砲管應該伸得比較前面');
  const low = Math.min(...[...tris(node(d, 'LOD0', 'intact'))].flatMap(({ p }) => p).filter((q) => q[2] < PLAN.chin.z0 + 0.25 && Math.abs(q[0]) < 0.05).map((q) => q[1])); assert.ok(low < -0.6, `下巴最低 ${low}`);
  assert.equal(PLAN.stubs.length, 1); assert.ok(M52.stubs.length > 1); assert.ok(PLAN.cowl.z1 < M52.cowl.z1 - 0.05, '引擎罩應該比五二型早收尾');
});
test('引擎罩後緣照三視圖量的位置', () => close(PLAN.cowl.z1, -2.092, 0.01, '引擎罩後緣'));
// 從 a 往 b 打一條線，回傳最近碰到的那一點離 a 多遠
const ray = (nodes, a, b) => {
  const d = b.map((x, i) => x - a[i]); const L = Math.hypot(...d); const u = d.map((x) => x / L); let best = Infinity; const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  for (const n of nodes) for (const { p: [A, B, C] } of tris(n)) { const [e, f, s] = [B, C, a].map((q) => q.map((x, i) => x - A[i])); const h = cr(u, f); const k = dot(e, h); if (Math.abs(k) < 1e-9) continue; const v = dot(s, h) / k; const g = cr(s, e); const w = dot(u, g) / k; const t = dot(f, g) / k; if (v >= 0 && w >= 0 && v + w <= 1 && t > 1e-4) best = Math.min(best, t); }
  return best;
};
test('近看不穿幫：下巴的風道有深度、機首機槍的彈道不撞罩子、翼尖摺線裡挖得進去', async () => {
  const d = await once; const all = [node(d, 'LOD0', 'intact')]; const c = PLAN.chin; const r = (c.open[0] + c.open[1]) / 2; const end = c.duct.at(-1);
  const deep = ray(all, [0, -r, c.z0 - 0.03], [0, -(end[1] + end[2]) / 2, end[0]]); assert.ok(deep > 0.28, `風道只有 ${deep} 公尺深`);
  const g = PLAN.guns.nose; for (const s of [-1, 1]) { const hit = ray(all, [s * g.x, g.y, g.z], [s * g.x, g.y, g.z - 3]); assert.ok(hit > 2, `機首機槍往前 ${hit} 公尺就打到自己`); }
  const f = PLAN.wing.fold; const W = wing(PLAN); const p = W.point(f.x, 0.42, true); const q = W.point(f.x, 0.42, false); const y = (p[1] + q[1]) / 2 + 0.01; const pit = ray(all, [f.x + 0.2, y, p[2]], [f.x - 0.2, y, p[2]]); assert.ok(pit > 0.2 + f.deep - 0.005, `摺線裡只有 ${pit - 0.2} 公尺深`);
});
test('起落架收起來不會穿進座艙', async () => {
  const d = await once; const G = gearTurn(PLAN); const C = PLAN.cockpit; let n = 0;
  for (const { p } of tris(node(d, 'LOD0', 'gearMR'))) for (const v of p) { const q = at(G.up, v); if (Math.abs(q[0]) < 0.4 && q[1] > C.floor && q[2] > C.walls[0] && q[2] < C.walls[1]) n++; }
  assert.equal(n, 0, `${n} 個點在座艙裡`);
});
