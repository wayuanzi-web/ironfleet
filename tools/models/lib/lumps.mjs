// 一片網格裡有很多「塊」：互相沒有共用頂點的就是不同塊（砲塔、砲管、絞盤各是一塊）。整塊挑出來不會切到別的東西，也不會多三角形。
import { apply, bbox } from './doc.mjs';
// 列出每一塊：{ tris: [[第幾個網格片, 第幾個三角形]…], p: 三角形湯, lo, hi }，座標是全船的。大的在前面
export function lumpsOf(node) {
  const m = node.getWorldMatrix(); const ids = new Map(); const up = []; const top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  const id = (p) => { const k = p.map((x) => Math.round(x * 1000)).join(); let v = ids.get(k); if (v === undefined) { v = up.length; ids.set(k, v); up.push(v); } return v; }; const all = [];
  for (const [n, prim] of node.getMesh().listPrimitives().entries()) { const A = prim.getAttribute('POSITION'); const ix = prim.getIndices(); const P = Array.from({ length: A.getCount() }, (_, i) => apply(m, A.getElement(i, []))); const c = ix ? ix.getCount() : P.length; for (let i = 0; i < c; i += 3) { const q = [0, 1, 2].map((k) => P[ix ? ix.getScalar(i + k) : i + k]); const [a, b, d] = q.map(id); up[top(a)] = top(b); up[top(b)] = top(d); all.push([a, n, i / 3, q]); } }
  const out = new Map(); for (const [a, n, i, q] of all) { const g = top(a); const e = out.get(g) || out.set(g, { tris: [], p: [] }).get(g); e.tris.push([n, i]); for (const v of q) e.p.push(...v); }
  return [...out.values()].map((e) => ({ ...e, ...bbox(e.p) })).sort((a, b) => b.tris.length - a.tris.length);
}
const AX = ['x', 'y', 'z']; const EPS = 1e-3;
export const inBox = (l, box) => AX.every((a, k) => !box[a] || (l.lo[k] >= box[a][0] - EPS && l.hi[k] <= box[a][1] + EPS));
// into：{ 名字: [方塊…] }，方塊是 {x: [小, 大], y, z}（沒寫的方向不限）。整塊都在其中一個方塊裡才算；回傳 { 名字: 塊 }
export function pickLumps(node, into) {
  const all = lumpsOf(node); const out = {}; const taken = new Map();
  for (const [name, boxes] of Object.entries(into)) {
    if (!Array.isArray(boxes) || !boxes.length || boxes.some((b) => !b || typeof b !== 'object' || !Object.keys(b).length || Object.entries(b).some(([k, v]) => !AX.includes(k) || !Array.isArray(v) || v.length !== 2 || !v.every(Number.isFinite) || v[0] >= v[1]))) throw new Error(`整塊挑的 ${name} 要寫方塊清單，例如 [{"x": [-2, 2], "y": [7, 12], "z": [-43, -38]}]`);
    out[name] = all.filter((l) => boxes.some((b) => inBox(l, b))); if (!out[name].length) throw new Error(`${name} 一塊都沒挑到：整塊都在方塊裡才算。用 look <檔> --lumps ${node.getName()} 看有哪些塊`);
    for (const l of out[name]) { if (taken.has(l)) throw new Error(`${taken.get(l)} 和 ${name} 挑到同一塊（${l.lo.map((x) => x.toFixed(2))} 到 ${l.hi.map((x) => x.toFixed(2))}）`); taken.set(l, name); }
  }
  return out;
}
// 把挑到的那幾塊搬開（by 是全船座標的公尺），其餘的、三角形、片數都不動。塊與塊沒有共用的點，所以搬的只有它們自己的頂點
export function shiftLumps(node, boxes, by) {
  const m = node.getWorldMatrix(); const s = [0, 1, 2].map((k) => m[k * 4] ** 2 + m[k * 4 + 1] ** 2 + m[k * 4 + 2] ** 2); const own = [0, 1, 2].map((k) => (m[k * 4] * by[0] + m[k * 4 + 1] * by[1] + m[k * 4 + 2] * by[2]) / s[k]); // 節點可能轉過、縮放過
  const [list] = Object.values(pickLumps(node, { 要搬的: boxes })); if (node.getMesh().listParents().filter((p) => p.propertyType === 'Node').length > 1) throw new Error(`${node.getName()} 的網格和別的節點共用，只搬一塊會兩邊一起動`); const prims = node.getMesh().listPrimitives(); const hit = new Map(); for (const [n, i] of list.flatMap((l) => l.tris)) { const ix = prims[n].getIndices(); const set = hit.get(n) || hit.set(n, new Set()).get(n); for (let k = 0; k < 3; k++) set.add(ix ? ix.getScalar(i * 3 + k) : i * 3 + k); }
  for (const [n, set] of hit) { const A = prims[n].getAttribute('POSITION'); const a = new Float32Array(A.getCount() * 3); const v = []; for (let i = 0; i < A.getCount(); i++) { A.getElement(i, v); for (let k = 0; k < 3; k++) a[i * 3 + k] = v[k] + (set.has(i) ? own[k] : 0); } prims[n].setAttribute('POSITION', A.clone().setNormalized(false).setArray(a)); }
  return list.length;
}
// 只留指定的三角形，頂點原封不動搬過去（不重算、不合併）
export function subset(d, prim, tris) {
  const ix = prim.getIndices(); const map = new Map(); const idx = []; for (const t of tris) for (let k = 0; k < 3; k++) { const v = ix ? ix.getScalar(t * 3 + k) : t * 3 + k; if (!map.has(v)) map.set(v, map.size); idx.push(map.get(v)); }
  const b = d.getRoot().listBuffers()[0]; const out = d.createPrimitive().setMaterial(prim.getMaterial()).setExtras(prim.getExtras());
  for (const s of prim.listSemantics()) { const A = prim.getAttribute(s); const src = A.getArray(); const n = A.getElementSize(); const a = new src.constructor(map.size * n); for (const [from, to] of map) for (let k = 0; k < n; k++) a[to * n + k] = src[from * n + k]; out.setAttribute(s, d.createAccessor().setType(A.getType()).setNormalized(A.getNormalized()).setArray(a).setBuffer(b)); }
  return out.setIndices(d.createAccessor().setType('SCALAR').setArray(map.size > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)).setBuffer(b));
}
