// glTF 文件的讀寫、走訪、清單比對。
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { anchorKind, kindOf } from './names.mjs';
import { r } from './util.mjs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
export const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
export { Document, MeshoptEncoder };

export const jsonOf = (glb) => { const b = Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
export const roots = (doc) => doc.getRoot().getDefaultScene()?.listChildren() || doc.getRoot().listScenes()[0].listChildren();
export function* nodes(doc, from = roots(doc), parent = null) {
  for (const n of from) { yield { node: n, name: n.getName(), parent }; yield* nodes(doc, n.listChildren(), n); }
}
export const find = (doc, name) => { for (const x of nodes(doc)) if (x.name === name) return x.node; return null; };
export const apply = (m, p) => [0, 1, 2].map((k) => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]);

// 一個節點（含子孫，或只有自己）的世界座標三角形；跳過 skip 說不要的
export function triangles(node, { deep = true, skip = () => false } = {}) {
  const out = [];
  const go = (n) => {
    if (skip(n)) return;
    const mesh = n.getMesh(); const m = n.getWorldMatrix(); const bones = n.getSkin() && bonesOf(n.getSkin()); // 蒙皮的（沉沒時的合併版）：每個頂點只跟一根
    if (mesh) for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'); const ix = prim.getIndices(); const cnt = ix ? ix.getCount() : pos.getCount(); const flip = det3(m) < 0; const v = [0, 0, 0];
      const kind = prim.getMaterial()?.getName() || ''; const at = out.length; const bone = bones && prim.getAttribute('JOINTS_0');
      for (let i = 0; i + 2 < cnt; i += 3) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) { pos.getElement(ix ? ix.getScalar(i + k) : i + k, v); const q = ix ? ix.getScalar(i + k) : i + k; const w = apply(bone ? bones[bone.getElement(q, [])[0]] : m, v); out.push(w[0], w[1], w[2]); }
      (out.parts ||= []).push({ kind, from: at, to: out.length, node: n.getName() });
    }
    if (deep) for (const c of n.listChildren()) go(c);
  };
  go(node); out.parts ||= []; return out;
}
const bonesOf = (s) => { const I = s.getInverseBindMatrices(); return s.listJoints().map((j, i) => { const [p, q] = [j.getWorldMatrix(), I.getElement(i, [])]; return Array.from({ length: 16 }, (_, k) => [0, 1, 2, 3].reduce((t, c) => t + p[(k % 4) + 4 * c] * q[4 * Math.floor(k / 4) + c], 0)); }); };
const det3 = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
export function bbox(p) {
  const lo = [Infinity, Infinity, Infinity]; const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
  return p.length ? { lo, hi, size: hi.map((x, k) => x - lo[k]) } : null;
}
// 附加資料：經典版把清單存成字串，讀的時候拆開
export const extra = (node, key) => { const v = node.getExtras()[key]; if (typeof v !== 'string' || !/^[[{]/.test(v)) return v; try { return JSON.parse(v); } catch { return v; } };
export const primTris = (p) => (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;

const NUM = (v) => (typeof v === 'number' ? r(v, 4) : Array.isArray(v) ? v.map(NUM) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, NUM(x)])) : v);
// 建置前後要一樣的清單：節點與父子關係、掛點、可動零件與轉軸、附加資料、材質名稱、每個節點的三角形數與外框
export function inventory(doc) {
  const inv = { nodes: {}, joints: {}, anchors: {}, extras: {}, materials: [], tris: 0 };
  for (const { node, name, parent } of nodes(doc)) {
    const own = triangles(node, { deep: false }); const b = bbox(own); const x = node.getExtras(); const mat = node.getWorldMatrix();
    if (kindOf(name) !== 'mesh' && name in inv.nodes) throw new Error(`節點名稱重複：${name}`);
    const e = { parent: parent?.getName() || null, tris: own.length / 9 }; if (b) { e.lo = b.lo.map((v) => r(v, 3)); e.hi = b.hi.map((v) => r(v, 3)); }
    inv.nodes[name] = e; inv.tris += e.tris;
    if (Object.keys(x).length) inv.extras[name] = NUM(Object.fromEntries(Object.keys(x).map((k) => [k, extra(node, k)])));
    if (x.pivot || x.turret || x.gun) inv.joints[name] = { parent: e.parent, at: [mat[12], mat[13], mat[14]].map((v) => r(v, 3)), pivot: NUM(x.pivot || [mat[12], mat[13], mat[14]]), axis: NUM(x.axis || (x.gun ? [1, 0, 0] : [0, 1, 0])), min: x.min ?? null, max: x.max ?? null };
    if (anchorKind(name)) inv.anchors[name] = [mat[12], mat[13], mat[14]].map((v) => r(v, 3));
  }
  inv.materials = [...new Set(doc.getRoot().listMaterials().map((m) => m.getName()))].sort();
  return inv;
}
// 比兩份清單。tol：外框容許幾公尺；merged：管線併掉的節點（併到誰）
export function compareInventory(a, b, { tol = 0.01, merged = {} } = {}) {
  const bad = []; const near = (x, y) => (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) <= tol : Array.isArray(x) ? Array.isArray(y) && x.length === y.length && x.every((v, i) => near(v, y[i]))
    : x && typeof x === 'object' ? y && typeof y === 'object' && Object.keys({ ...x, ...y }).every((k) => near(x[k], y[k])) : x === y);
  for (const [n, e] of Object.entries(a.nodes)) {
    const f = b.nodes[n];
    if (!f) { if (!(n in merged)) bad.push(`少了節點 ${n}`); continue; }
    if (e.parent !== f.parent) bad.push(`${n} 的上一層從 ${e.parent} 變成 ${f.parent}`);
    if (!Object.values(merged).includes(n)) {
      if (e.tris !== f.tris) bad.push(`${n} 的三角形 ${e.tris} → ${f.tris}`);
      if (!near([e.lo, e.hi], [f.lo, f.hi])) bad.push(`${n} 的外框差超過 ${tol} 公尺`);
    }
  }
  for (const n of Object.keys(b.nodes)) if (!(n in a.nodes)) bad.push(`多了節點 ${n}`);
  for (const [what, label] of [['joints', '可動零件'], ['anchors', '接點'], ['extras', '附加資料']]) {
    for (const n of new Set([...Object.keys(a[what]), ...Object.keys(b[what])])) if (!near(a[what][n], b[what][n])) bad.push(`${label} ${n} 前後不同`);
  }
  if (a.materials.join() !== b.materials.join()) bad.push(`材質名稱 ${a.materials} → ${b.materials}`);
  if (a.tris !== b.tris) bad.push(`三角形合計 ${a.tris} → ${b.tris}`);
  return bad;
}
