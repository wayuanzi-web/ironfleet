// 飛機的遠距層：輪子、艙門、副油箱照平常版的名字單獨動；大塊的艙門不會被當碎塊丟掉；圈起來的小塊照原樣留著
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { triangles } from '../../models/lib/doc.mjs';
import { distant } from '../../models/patches/plane/far.mjs';
import { shapes } from '../../models/patches/fa18e.mjs';
import { JOINT } from '../../models/patches/fa18e-form.mjs';

const plate = (lo, hi, n = 4) => { // 一個方塊，每面切成 n×n 格
  const o = []; for (let ax = 0; ax < 3; ax++) for (const s of [0, 1]) { const [u, v] = [(ax + 1) % 3, (ax + 2) % 3]; const at = (i, j) => { const p = [0, 0, 0]; p[ax] = s ? hi[ax] : lo[ax]; p[u] = lo[u] + ((hi[u] - lo[u]) * i) / n; p[v] = lo[v] + ((hi[v] - lo[v]) * j) / n; return p; }; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; for (const t of s ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) o.push(...t.flatMap((k) => q[k])); } } return o;
};
const AT = [0, -0.5, 0]; const COVER = { lo: [-0.2, -0.95, -1.5], hi: [0.2, -0.9, -0.9] }; const RAIL = { lo: [5.01, 0.02, -1], hi: [5.04, 0.08, 1] };
async function plane() {
  const d = new Document(); const b = d.createBuffer(); const m = d.createMaterial('skin'); const mesh = (name, p, off = [0, 0, 0]) => { const P = new Float32Array(p.map((v, i) => v - off[i % 3])); return d.createMesh(name).addPrimitive(d.createPrimitive().setMaterial(m).setAttribute('POSITION', d.createAccessor().setBuffer(b).setType('VEC3').setArray(P)).setIndices(d.createAccessor().setBuffer(b).setType('SCALAR').setArray(Uint32Array.from({ length: P.length / 3 }, (_, i) => i)))); };
  const root = d.createNode('LOD0').setExtras({ drops: { tank: { pick: [{ x: [-0.4, 0.4], y: [-1.6, -0.4], z: [2, 4.5] }] } } }); d.createScene().addChild(root);
  root.addChild(d.createNode('intact').setMesh(mesh('intact', [...plate([-5, -0.5, -5], [5, 0.5, 5], 10), ...plate(RAIL.lo, RAIL.hi), ...plate([-0.3, -1.5, 2.2], [0.3, -1.1, 4.2]), ...plate([-0.05, -1.12, 3], [0.05, -0.48, 3.2])])));
  // 輪子＋支柱，蓋板離支柱 60 公分，只靠一根 1 公分的撐桿連著
  root.addChild(d.createNode('gearN').setTranslation(AT).setExtras({ axis: [1, 0, 0], min: 0, max: 1.6, rate: 1 }).setMesh(mesh('gearN', [...plate([-0.1, -1.8, -0.1], [0.1, -0.5, 0.1]), ...plate([-0.2, -2.4, -0.4], [0.2, -1.6, 0.4]), ...plate([-0.005, -0.93, -0.95], [0.005, -0.92, 0.05], 1), ...plate(COVER.lo, COVER.hi)], AT)));
  await distant(d, root, { lods: [900, 500, 300], piece: 0.2, keep: [{ x: [4.9, 5.2], y: [-0.1, 0.2], z: [-1.1, 1.1] }] }); return d;
}
const once = plane(); const kids = (d, l) => d.getRoot().listNodes().find((n) => n.getName() === `LOD${l}`).listChildren();
const inside = (T, { lo, hi }, e = 0.04) => { let a = 0; for (let i = 0; i < T.length; i += 9) { const q = [0, 3, 6].map((k) => T.slice(i + k, i + k + 3)); if (!q.every((p) => p.every((v, k) => v > lo[k] - e && v < hi[k] + e))) continue; const [u, v] = [q[1].map((x, k) => x - q[0][k]), q[2].map((x, k) => x - q[0][k])]; a += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return a; };

test('每一層都有輪子與副油箱自己的節點，of 指到平常版的名字，轉軸照抄；機身那一片裡面沒有它們', async () => {
  const d = await once; for (const l of [1, 2, 3]) {
    const by = Object.fromEntries(kids(d, l).map((n) => [n.getExtras().of || n.getName(), n])); assert.deepEqual(Object.keys(by).sort(), ['drop_tank', 'gearN', 'intact_m'], `LOD${l}`);
    assert.deepEqual(by.gearN.getExtras().axis, [1, 0, 0]); assert.equal(by.gearN.getExtras().max, 1.6); assert.deepEqual(by.gearN.getTranslation().map((v) => +v.toFixed(4)), AT);
    const body = triangles(by.intact_m); assert.ok(Math.min(...body.filter((_, i) => i % 3 === 1)) > -0.56, `LOD${l} 機身裡還有輪子或副油箱`);
  }
});
test('輪艙蓋只靠細撐桿連著，減面以後還在', async () => { const d = await once; const want = inside(plate(COVER.lo, COVER.hi), COVER); for (const l of [1, 2, 3]) { const got = inside(triangles(kids(d, l).find((n) => n.getExtras().of === 'gearN')), COVER); assert.ok(got > want * 0.45, `LOD${l} 蓋板剩 ${got.toFixed(2)}，原本 ${want.toFixed(2)}`); } });
test('keep 圈起來的細長塊，三層都照原樣', async () => { const d = await once; for (const l of [1, 2, 3]) { const T = triangles(kids(d, l).find((n) => n.getName() === 'intact_m')); let out = 0; for (let i = 0; i < T.length; i += 9) if ([0, 3, 6].every((k) => T[i + k] > 5.02)) out += Math.abs((T[i + 4] - T[i + 1]) * (T[i + 8] - T[i + 2]) - (T[i + 5] - T[i + 2]) * (T[i + 7] - T[i + 1])) / 2; assert.ok(Math.abs(out - 0.12) < 0.01, `LOD${l} 朝外那一面 ${out.toFixed(3)}，要 0.12`); } });

test('F/A-18E：平尾與方向舵同時打到底也不互插', () => {
  const J = JSON.parse(fs.readFileSync(new URL('../../../packs/common/units/fa18e/hull.json', import.meta.url))).joints; const { moving } = shapes(); const get = (P) => [...P.m.values()].flatMap(({ p }) => Array.from({ length: p.length / 9 }, (_, i) => [0, 3, 6].map((k) => p.slice(i * 9 + k, i * 9 + k + 3))));
  const X = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const D = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; const S = (u, v) => u.map((x, i) => x - v[i]);
  const turn = (p, [o, ax], a) => { const l = Math.hypot(...ax); const k = ax.map((v) => v / l); const d = S(p, o); const c = Math.cos(a); const w = X(k, d); const t = D(k, d) * (1 - c); return d.map((v, i) => v * c + w[i] * Math.sin(a) + k[i] * t + o[i]); };
  const hit = (p, q, [a, b, c]) => { const d = S(q, p); const [e, f] = [S(b, a), S(c, a)]; const h = X(d, f); const n = D(e, h); if (Math.abs(n) < 1e-12) return false; const s = S(p, a); const u = D(s, h) / n; const w = X(s, e); const v = D(d, w) / n; const t = D(f, w) / n; return u >= 0 && v >= 0 && u + v <= 1 && t >= 0 && t <= 1; };
  const box = (t) => [0, 1, 2].map((k) => [Math.min(t[0][k], t[1][k], t[2][k]), Math.max(t[0][k], t[1][k], t[2][k])]);
  for (const s of [J.stabR.min, J.stabR.max]) { const A = get(moving.stabR).map((t) => t.map((p) => turn(p, JOINT.stabR, s))).map((t) => ({ t, b: box(t) })); for (const r of [J.rudR.min, 0, J.rudR.max]) { let n = 0; for (const raw of get(moving.rudR)) { const t = raw.map((p) => turn(p, JOINT.rudR, r)); const b = box(t); for (const o of A) if (b.every(([lo, hi], k) => lo <= o.b[k][1] && hi >= o.b[k][0])) for (let i = 0; i < 3; i++) if (hit(t[i], t[(i + 1) % 3], o.t) || hit(o.t[i], o.t[(i + 1) % 3], t)) n++; } assert.equal(n, 0, `平尾 ${s}、方向舵 ${r} 互插 ${n} 處`); } }
});
test('螺旋槳在每一層都有自己的節點，照平常版的名字轉；機身那一片裡沒有停著的槳', async () => {
  const d = new Document(); const b = d.createBuffer(); const m = d.createMaterial('skin'); const hub = [0, 0, -5.4]; const mesh = (p, off = [0, 0, 0]) => d.createMesh().addPrimitive(d.createPrimitive().setMaterial(m).setAttribute('POSITION', d.createAccessor().setBuffer(b).setType('VEC3').setArray(new Float32Array(p.map((v, i) => v - off[i % 3])))).setIndices(d.createAccessor().setBuffer(b).setType('SCALAR').setArray(Uint32Array.from({ length: p.length / 3 }, (_, i) => i))));
  const root = d.createNode('LOD0').addChild(d.createNode('intact').setMesh(mesh(plate([-1, -1, -5], [1, 1, 5], 10)))).addChild(d.createNode('prop').setTranslation(hub).setExtras({ axis: [0, 0, -1], min: -1e6, max: 1e6, rate: 120 }).setMesh(mesh([...plate([-0.2, -0.2, -5.6], [0.2, 0.2, -4.98]), ...plate([-0.1, 0, -5.45], [0.1, 1.5, -5.4]), ...plate([-0.1, -1.5, -5.45], [0.1, 0, -5.4])], hub))); d.createScene().addChild(root);
  await distant(d, root, { lods: [900, 500, 300], piece: 0.2 });
  for (const l of [1, 2, 3]) { const by = Object.fromEntries(kids(d, l).map((n) => [n.getExtras().of || n.getName(), n])); assert.deepEqual(Object.keys(by).sort(), ['intact_m', 'prop'], `LOD${l}`); assert.deepEqual(by.prop.getExtras().axis, [0, 0, -1]); assert.deepEqual(by.prop.getTranslation().map((v) => +v.toFixed(4)), hub); const T = triangles(by.prop); const y = T.filter((_, i) => i % 3 === 1); assert.ok(Math.max(...y) > 1.45 && Math.min(...y) < -1.45, `LOD${l} 槳葉短了一截`); assert.ok(Math.min(...triangles(by.intact_m).filter((_, i) => i % 3 === 2)) > -5.05, `LOD${l} 機身裡還有一份停著的槳`); }
});
