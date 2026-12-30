// 襟翼跨過機翼切面的飛機：切成內外兩片。放下、收起、斷翼三種狀態，每一片都跟著對的那一塊；沒有跨過的照舊一片
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';
import { cutsOf } from '../../../engine/base/draw/cuts.js';
import { PLAN as A6M2 } from '../../models/patches/a6m2/plan.mjs';
import { PLAN as A6M5 } from '../../models/patches/a6m5/plan.mjs';
import { PLAN as D3A1 } from '../../models/patches/d3a1/plan.mjs';
import { PLAN as E13A } from '../../models/patches/e13a/plan.mjs';
import { ready } from '../../models/patches/plane/form.mjs';
import { at as move, spin } from '../../models/patches/plane/kit.mjs';
import { shape } from '../../models/patches/plane/make.mjs';
import { materials } from '../../models/patches/plane/materials.mjs';
import { boxOf, points, tris, turned } from './plane-helper.mjs';

const px = new Uint8Array([0]);
// 水偵的浮筒是它自己的零件，這裡不畫
const build = (P) => { const d = new Document(); d.createBuffer(); const root = d.createNode('LOD0'); d.createScene().addChild(root); shape(d, root, P, materials(d, { color: px, normal: px }, P), P.id === E13A.id ? { gear: () => {}, rearGear: () => {} } : {}); return new Map(root.listChildren().map((n) => [n.getName(), n])); };
const again = (P, more) => ready({ ...P, uv: undefined, breaks: undefined, ...more });
const crossed = [A6M5, A6M2, D3A1, E13A].map((P) => ({ P, cut: P.cuts.wing, N: build(P), one: build(again(P, { cuts: { ...P.cuts, wing: P.wing.flap.at[1] + 0.02 } })) })); // one＝切面移到襟翼外面，襟翼就是完整的一片
const area = (n) => { let s = 0; for (const { p: [a, b, c] } of tris(n)) s += new Vector3(...b).sub(new Vector3(...a)).cross(new Vector3(...c).sub(new Vector3(...a))).length() / 2; return s; };
const near = (a, b, gap, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < gap, `${what} 第 ${i} 格 ${v} 和 ${b[i]}`));

test('跨過切面的切成內外兩片：同一條鉸鏈、同樣的角度，內片留用舊名字', () => {
  for (const { P, cut, N, one } of crossed) for (const s of ['L', 'R']) {
    const [a, b, w] = [N.get(`flap${s}`), N.get(`flap${s}o`), one.get(`flap${s}`)]; const [x, y, z] = [a, b, w].map((n) => n.getExtras()); const what = `${P.id} flap${s}`;
    for (const k of ['min', 'max', 'rate']) assert.deepEqual([x[k], y[k]], [z[k], z[k]], what); near(x.axis, z.axis, 1e-6, `${what} 軸`); near(y.axis, z.axis, 1e-6, `${what} 外片的軸`); near(x.pivot, z.pivot, 1e-6, `${what} 轉軸點`);
    const line = y.pivot.map((v, i) => v - x.pivot[i]); const t = line[0] / x.axis[0]; near(line, x.axis.map((v) => v * t), 1e-5, `${what} 外片的轉軸點要在同一條鉸鏈上`); assert.ok(Math.abs(Math.abs(y.pivot[0]) - cut) < 1e-6);
    const [i, o] = [a, b].map((n) => points(n).map((p) => Math.abs(p[0]))); assert.ok(Math.max(...i) < cut + 0.005 && Math.min(...o) > cut - 0.005, `${what} 沒有切在 ${cut}`);
  }
});
test('收起、放到底：兩片合起來和一片一樣，中間沒有縫', () => {
  for (const { P, cut, N, one } of crossed) for (const s of ['L', 'R']) {
    const both = [N.get(`flap${s}`), N.get(`flap${s}o`)]; const w = one.get(`flap${s}`); const what = `${P.id} flap${s}`;
    near(boxOf(both.flatMap((n) => points(n))), boxOf(points(w)), 0.002, `${what} 收起`); near(boxOf(both.flatMap((n) => turned(n))), boxOf(turned(w)), 0.002, `${what} 放到底`);
    const edge = both.map((n) => { const x = n.getExtras(); const m = spin(x.axis, Math.abs(x.min) > x.max ? x.min : x.max, x.pivot); return points(n).filter((p) => Math.abs(Math.abs(p[0]) - cut) < 1e-4).map((p) => move(m, p)); }); assert.ok(edge[0].length > 6 && edge[1].length > 6, `${what} 切口沒有點`);
    for (const [k, l] of [[0, 1], [1, 0]]) for (const p of edge[k]) assert.ok(edge[l].some((q) => Math.hypot(...q.map((v, i) => v - p[i])) < 0.002), `${what} 放下時切口對不起來`);
    const more = (area(both[0]) + area(both[1])) / area(w); assert.ok(more > 0.999 && more < 1.1, `${what} 面積變成 ${more.toFixed(3)} 倍`);
  }
});
test('沒有跨過切面的照舊一片', () => { for (const { P, one } of crossed) assert.deepEqual([...one.keys()].filter((n) => n.startsWith('flap')).sort(), ['flapL', 'flapR'], P.id); });
test('斷翼：引擎把內片留給內翼、外片交給外翼', () => {
  for (const { P, N } of crossed) {
    const geo = (n) => { const at = n.getTranslation(); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(points(n).flatMap((p) => p.map((v, i) => v - at[i]))), 3)); return { g, at }; };
    const movers = []; const pieces = []; const nodes = []; const material = {};
    for (const [name, n] of N) { if (!n.getMesh()) continue; const { g, at } = geo(n); if (n.getExtras().piece) { const local = new Matrix4().makeTranslation(...at); nodes.push({ names: [], node: { name, userData: {}, traverse: (f) => f({ isMesh: true, geometry: g, material, matrixWorld: local }) } }); continue; } if (/^flap/.test(name)) movers.push({ name, up: -1, rest: new Matrix4().makeTranslation(...at) }); if (name === 'intact' || /^flap/.test(name)) pieces.push({ geometry: g, material, mover: name === 'intact' ? -1 : movers.length - 1, local: new Matrix4(), spots: null, names: [name] }); }
    const cuts = cutsOf({ pieces, movers, points: new Map() }, nodes); const where = Object.fromEntries([...cuts].flatMap(([k, c]) => c.pieces.filter((p) => p.mover >= 0).map((p) => [p.names[0], k])));
    assert.deepEqual(where, { flapL: 'body', flapR: 'body', flapLo: 'wingL', flapRo: 'wingR' }, P.id);
  }
});
