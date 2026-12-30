// 樣板飛機的測試共用：做出整架、量外框、數三角形、看貼圖有沒有越格。只給測試用
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Document } from '@gltf-transform/core';
import { wing } from '../../models/patches/plane/form.mjs';
import { at, spin } from '../../models/patches/plane/kit.mjs';

export const make = async (build) => { const d = new Document(); d.createBuffer(); d.createScene().addChild(d.createNode('LOD0')); await build(d); return d; };
export const json = (path) => JSON.parse(readFileSync(new URL(`../../../packs/pacific/${path}`, import.meta.url), 'utf8'));
export const anchorsOf = (id) => json(`models/air/${id}/patch.json`).steps.find((s) => s.do === 'anchors');
const root = (d, name) => d.getRoot().listNodes().find((n) => n.getName() === name);
export const node = (d, lod, name) => root(d, lod).listChildren().find((n) => n.getName() === name);
// 每個三角形的三個點（已加上節點位置）與貼圖座標
export function* tris(n, pick = () => true) {
  const t = n.getTranslation();
  for (const p of n.getMesh().listPrimitives()) {
    if (!pick(p.getMaterial())) continue; const [P, U, I] = [p.getAttribute('POSITION'), p.getAttribute('TEXCOORD_1'), p.getIndices()];
    for (let i = 0; i < I.getCount(); i += 3) { const v = [0, 1, 2].map((k) => I.getScalar(i + k)); yield { p: v.map((k) => P.getElement(k, []).map((x, c) => x + t[c])), uv: U && v.map((k) => U.getElement(k, [])) }; }
  }
}
export const points = (n, pick) => [...tris(n, pick)].flatMap(({ p }) => p);
export const boxOf = (list) => { const b = [99, 99, 99, -99, -99, -99]; for (const q of list) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], q[k]); b[k + 3] = Math.max(b[k + 3], q[k]); } return b; };
export const box = (nodes, pick) => boxOf(nodes.flatMap((n) => points(n, pick)));
export const whole = (d, lod = 'LOD0') => root(d, lod).listChildren().filter((n) => n.getMesh() && !n.getExtras().piece && !n.getName().startsWith('part_'));
export const close = (a, b, gap, what) => assert.ok(Math.abs(a - b) <= gap, `${what} ${a.toFixed(3)}，應該是 ${b}`);
export const area = (P) => { const W = wing({ ...P, wing: { ...P.wing, ext: [0, 0] } }); const n = 4000; let a = 0; for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n) * P.wing.span; a += ((W.te(s) - W.le(s)) * P.wing.span * 2) / n; } return a; };
// 轉到底以後的點。k：-1 轉到 min、1 轉到 max；沒寫就轉到離 0 比較遠的那一頭
export const turned = (n, k) => { const x = n.getExtras(); const a = k ? (k < 0 ? x.min : x.max) : Math.abs(x.min) > x.max ? x.min : x.max; const m = spin(x.axis, a, x.pivot); return points(n).map((q) => at(m, q)); };
// 每個有塗裝的三角形都要在貼圖上同一格裡
export function inCells(d, PLAN) {
  const { cells: atlas, px, scale } = PLAN.atlas; const pad = 0.03; const bad = new Map(); let all = 0; const cells = Object.values(atlas).map((r) => [r.at[0] - pad, r.at[1] - pad, r.at[0] + r.size[0] + pad, r.at[1] + r.size[1] + pad]);
  for (const n of root(d, 'LOD0').listChildren()) if (n.getMesh()) for (const { uv } of tris(n, (m) => m.getNormalTexture())) { all++; const q = uv.map(([x, y]) => [(x * px[0]) / scale, (y * px[1]) / scale]); if (!cells.some(([x0, y0, x1, y1]) => q.every(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1))) bad.set(n.getName(), (bad.get(n.getName()) || 0) + 1); }
  assert.ok(all > 5000); assert.deepEqual(Object.fromEntries(bad), {});
}
// 切開的五塊近看、遠看都有，切面的位置和 patch.json 一樣
export function fivePieces(d, PLAN, id) {
  for (const name of ['body', 'wingL', 'wingR', 'tail', 'nose']) { const [a, b] = [node(d, 'LOD0', name), node(d, 'LOD1', `${name}_m`)]; assert.ok(a.getExtras().piece && b.getExtras().piece, name); assert.ok([...tris(b)].length > 20, `${name}_m 是空的`); }
  const cuts = Object.fromEntries(anchorsOf(id).cuts.map((c) => [c.id, c.at])); assert.deepEqual(cuts, { wingL: -PLAN.cuts.wing, wingR: PLAN.cuts.wing, nose: PLAN.cuts.nose, tail: PLAN.cuts.tail });
  // 五塊的外皮合起來＝整架：各塊的外框聯集和沒切的那一塊一樣
  const [cut, one] = [box(['body', 'wingL', 'wingR', 'tail', 'nose'].map((k) => node(d, 'LOD0', k))), box([node(d, 'LOD0', 'intact')])]; for (let k = 0; k < 6; k++) close(cut[k], one[k], 0.02, `五塊合起來的外框第 ${k} 邊`);
}
