// 翔鶴型共用：經典版的艦島、煙囪、高角砲、機砲台位置和實拍對不上，這裡搬到量出來的位置，舷側走道與砲台重做。
// 量法、來源與誤差寫在模型旁邊的 refs.json；位置只寫在下面的 CLASS，一處改、兩艘都改。
// 注意：建置的快取鑰匙只算 <模型代號>.mjs。改這個檔，要連 shokaku-1944-06、zuikaku-1944-10 一起重建（npm run models -- write）。
import { find, triangles } from '../lib/doc.mjs';
import { flatten } from '../lib/cut.mjs';
import { box, cylinder, prism, shade, soup, wall } from '../lib/geom.mjs';
import { mountsOf } from '../lib/mounts.mjs';

// 公尺；z 正＝往艦尾。shift＝相對經典版搬多少
export const CLASS = {
  deckY: 15.4, edge: 14.5,
  island: { shift: 11, box: { x: [9.8, 17], y: [15.2, 40], z: [-57, -29.8] } }, // 艦橋、桅杆、前後兩座機砲與腳座
  funnels: [{ from: [-17.3, -10.7], shift: 14.7 }, { from: [-9.6, -3.4], shift: 21.4 }], // 兩個煙囪各自搬到 0.7、14.9
  ha: { x: 16, y: 11.3, r: 3.35, z: [-31, -16, 53, 66] },
  aa: { x: 16, y: 12.9, r: 2.25, right: [-72, -53, 21.5, 28.5, 35.5, 42.5], left: [-72, -53, 13, 20.5, 36, 43.5] },
  bow: [[0, 12.05, -118], [-4.6, 12.15, -114.6], [4.6, 12.15, -114.6]], stern: [[0, 6.85, 121], [4.9, 6.85, 116.4], [-4.9, 6.85, 116.4]],
  director: { left: [5.5, 28.2], right: [-62.5, 75] }, light: { left: [-62.5, 75], right: [47.8, 81] },
  boats: [[1, 88], [-1, 84]], masts: { left: [-4.5, 48.4, 71.5], right: [-42, 59.5, 71.5] },
};
const DARK = [0.012, 0.013, 0.014]; const GREY = [0.1, 0.116, 0.13]; const PALE = [0.15, 0.17, 0.19]; const LAMP = [0.52, 0.57, 0.6]; const BUFF = [0.42, 0.34, 0.2];

// 一堆上了色的實心形狀。seg＝圓的邊數，近景用多一點
export class Kit {
  constructor(seg = 8) { this.seg = seg; this.list = new Map(); }
  s(c) { const k = c.join(); if (!this.list.has(k)) this.list.set(k, { c, s: soup('paint') }); return this.list.get(k).s; }
  rod(c, a, b, r, seg = 4) { cylinder(this.s(c), a, b, r, { seg }); }
  box(c, at, size, o) { box(this.s(c), at, size, o); }
  prism(c, f) { prism(this.s(c), f); }
  wall(c, f) { wall(this.s(c), f); }
  // 欄杆：沿折線，每 1.6 公尺一根柱、三條橫桿
  rail(c, pts, { h = 1, step = 1.6, rows = 3, r = 0.028 } = {}) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]]; const L = Math.hypot(...a.map((v, k) => b[k] - v)); const n = Math.max(1, Math.round(L / step)); const up = (p, y) => [p[0], p[1] + y, p[2]];
      for (let k = i ? 1 : 0; k <= n; k++) { const p = a.map((v, j) => v + ((b[j] - v) * k) / n); this.rod(c, [p[0], p[1] - 0.05, p[2]], up(p, h), r); }
      for (let q = 1; q <= rows; q++) this.rod(c, up(a, (h * q) / rows - r), up(b, (h * q) / rows - r), r * 0.8, 3);
    }
  }
  // 頂點顏色在這種模型是漆色：一個顏色一段，合成一片
  tris() { const out = []; for (const { c, s } of this.list.values()) { const g = shade(s.p, 38); const at = (i) => ({ POSITION: g.pos.slice(i * 3, i * 3 + 3), NORMAL: g.nrm.slice(i * 3, i * 3 + 3), COLOR_0: [...c, 1] }); for (let i = 0; i < g.idx.length; i += 3) out.push([at(g.idx[i]), at(g.idx[i + 1]), at(g.idx[i + 2])]); } return out; }
}
// 船殼在某個高度、前後位置的最外側（右舷；船左右對稱）
export function skin(d, name = 'hull') {
  const t = triangles(find(d, name)); const memo = new Map();
  return (y, z) => {
    const key = `${y.toFixed(2)},${z.toFixed(2)}`; if (memo.has(key)) return memo.get(key); let best = null;
    for (let i = 0; i < t.length; i += 9) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.subarray ? t.subarray(i, i + 9) : t.slice(i, i + 9); if (Math.max(ax, bx, cx) < 2 || Math.min(az, bz, cz) > z || Math.max(az, bz, cz) < z || Math.min(ay, by, cy) > y || Math.max(ay, by, cy) < y) continue; const det = (bz - cz) * (ay - cy) + (cy - by) * (az - cz); if (Math.abs(det) < 1e-9) continue; const u = ((bz - cz) * (y - cy) + (cy - by) * (z - cz)) / det; const v = ((cz - az) * (y - cy) + (ay - cy) * (z - cz)) / det; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const x = u * ax + v * bx + (1 - u - v) * cx; if (best === null || x > best) best = x; }
    if (best === null) throw new Error(`船殼在高 ${y}、前後 ${z} 沒有面`); memo.set(key, best); return best;
  };
}
// 伸出舷外的砲台：半圓平台、圍板、往下收到船殼的托架
function sponson(K, X, { s, x, y, z, r, lip, foot, t = 0.22, ribs = 3 }) {
  const n = K.seg; const inn = X(y - 0.4, z) - 0.15; const arc = Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * i) / n; return [s * (x + Math.cos(a) * r), z + Math.sin(a) * r]; });
  const plan = [[s * inn, z - r], ...arc, [s * inn, z + r]]; K.prism(GREY, { pts: plan, y0: y - t, y1: y }); K.wall(PALE, { pts: arc, y0: y, y1: y + lip, t: 0.08 });
  const base = X(foot, z); const low = plan.map(([px, pz]) => [s * (base - 0.3 + (Math.abs(px) - inn) * 0.16), z + (pz - z) * 0.3]); const high = plan.map(([px, pz]) => [s * (inn + (Math.abs(px) - inn) * 0.86), z + (pz - z) * 0.84]);
  K.prism(PALE, { pts: low, top: high, y0: foot, y1: y - t }); // 托架是實心的錐：1941 年照片上是一整片倒三角
  for (let i = 0; i < ribs; i++) { const pz = z + (i - (ribs - 1) / 2) * r * 0.62; K.prism(GREY, { pts: [[s * (base - 0.2), pz - 0.05], [s * (base + 0.25), pz - 0.05], [s * (base + 0.25), pz + 0.05], [s * (base - 0.2), pz + 0.05]], top: [[s * inn, pz - 0.05], [s * (x + r * 0.8), pz - 0.05], [s * (x + r * 0.8), pz + 0.05], [s * inn, pz + 0.05]], y0: foot - 0.1, y1: y - t }); }
}
const locker = (K, s, x, y, z, w = 0.55, h = 0.8, l = 1.1) => { K.box(GREY, [s * x, y - 0.02, z], [w, h, l]); K.box(PALE, [s * x, y + h - 0.03, z], [w + 0.06, 0.06, l + 0.06]); };
function searchlight(K, s, x, y, z) { K.rod(PALE, [s * x, y - 0.05, z], [s * x, y + 0.5, z], 0.16, 6); K.box(GREY, [s * x, y + 0.45, z], [0.5, 0.12, 1.3]); for (const q of [-0.62, 0.62]) K.box(GREY, [s * x, y + 0.5, z + q], [0.2, 0.75, 0.08]); K.rod(GREY, [s * (x - 0.45), y + 1.1, z], [s * (x + 0.45), y + 1.1, z], 0.6, 14); K.rod(LAMP, [s * (x + 0.44), y + 1.1, z], [s * (x + 0.48), y + 1.1, z], 0.54, 14); }
function director(K, s, x, y, z) { K.rod(PALE, [s * x, y - 0.05, z], [s * x, y + 0.9, z], 0.32, 8); K.box(GREY, [s * x, y + 0.85, z], [0.9, 0.75, 0.95], { taper: 0.12 }); K.rod(DARK, [s * (x + 0.4), y + 1.25, z - 0.25], [s * (x + 0.62), y + 1.25, z - 0.25], 0.09, 6); K.rod(DARK, [s * (x + 0.4), y + 1.25, z + 0.25], [s * (x + 0.62), y + 1.25, z + 0.25], 0.09, 6); }
function boat(K, s, x, y, z, L = 9, c = GREY) {
  const ring = (f, w, h) => [[-w, h], [-w * 0.8, h * 0.35], [0, 0], [w * 0.8, h * 0.35], [w, h]].map(([a, b]) => [s * x + a, y + b + Math.abs(f) ** 3 * 0.35, z + (f * L) / 2]); const secs = [-1, -0.8, -0.45, 0, 0.45, 0.8, 1]; const rings = secs.map((f) => ring(f, 1.1 * Math.sqrt(Math.max(0.03, 1 - Math.abs(f) ** 2.6)), 1.05)); const S = K.s(c); const q = (a, b, cc, dd) => { S.p.push(...a, ...b, ...cc, ...a, ...cc, ...dd); };
  for (let i = 0; i + 1 < rings.length; i++) { const [A, B] = [rings[i], rings[i + 1]]; for (let j = 0; j < 4; j++) q(A[j], A[j + 1], B[j + 1], B[j]); q(A[4], A[0], B[0], B[4]); } for (const [R, f] of [[rings[0], 1], [rings.at(-1), 0]]) for (let j = 1; j < 4; j++) S.p.push(...(f ? [...R[0], ...R[j + 1], ...R[j]] : [...R[0], ...R[j], ...R[j + 1]]));
  for (const p of [-0.28, 0.28]) { K.box(PALE, [s * x, y - 0.25, z + p * L], [1.9, 0.5, 0.3]); }
}
// 舷側走道：平台、斜撐、外側欄杆。gaps 是砲台佔掉的前後範圍
function gallery(K, X, s, [z0, z1], y) {
  const n = Math.max(1, Math.round((z1 - z0) / 6)); for (let i = 0; i < n; i++) { const a = z0 + ((z1 - z0) * i) / n; const b = z0 + ((z1 - z0) * (i + 1)) / n; const [xa, xb] = [X(y - 0.3, a) - 0.1, X(y - 0.3, b) - 0.1]; K.prism(GREY, { pts: [[s * xa, a], [s * 14.9, a], [s * 14.9, b], [s * xb, b]], y0: y - 0.16, y1: y }); const m = (a + b) / 2; const w = X(y - 2, m); K.rod(GREY, [s * (w - 0.1), y - 2, m], [s * 14.7, y - 0.12, m], 0.07); }
  K.rail(DARK, [[s * 14.85, y, z0 + 0.05], [s * 14.85, y, z1 - 0.05]]);
}
// 飛行甲板邊的安全網：斜伸出去的框、支撐、兩條縱索
function net(K, s, z0, z1) {
  const [x0, x1, y0, y1] = [14.45, 16.05, 15.22, 15.42]; const n = Math.max(1, Math.round((z1 - z0) / 2)); for (let i = 0; i <= n; i++) { const z = z0 + ((z1 - z0) * i) / n; K.rod(DARK, [s * x0, y0, z], [s * x1, y1, z], 0.035); }
  for (const [f, r] of [[1, 0.035], [0.62, 0.018], [0.3, 0.018]]) K.rod(DARK, [s * (x0 + (x1 - x0) * f), y0 + (y1 - y0) * f, z0], [s * (x0 + (x1 - x0) * f), y0 + (y1 - y0) * f, z1], r, 3);
}
const holes = (list, z0, z1, min = 1.2) => { const out = []; let at = z0; for (const [a, b] of [...list].sort((p, q) => p[0] - q[0])) { if (a - at > min) out.push([at, a]); at = Math.max(at, b); } if (z1 - at > min) out.push([at, z1]); return out; };

// 舷側哪幾段已經有東西（右舷 s＝1）
export function taken(s) { const C = CLASS; const side = s > 0 ? 'right' : 'left'; const around = (list, r) => list.map((z) => [z - r, z + r]); const f = C.funnels.map((q) => (q.from[0] + q.from[1]) / 2 + q.shift); return [...around(C.ha.z, 3.6), ...around(C.aa[side], 2.5), ...around([...C.director[side], ...C.light[side]], 1.6), ...around(C.masts[side], 0.8), ...(s > 0 ? [[f[0] - 3.6, f[1] + 3.6]] : [])]; }
export function sides(d, K = new Kit()) {
  const X = skin(d); const C = CLASS; const Y = C.aa.y;
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left'; const busy = []; const open = [];
    for (const z of C.ha.z) { sponson(K, X, { s, x: C.ha.x, y: C.ha.y, z, r: C.ha.r, lip: 0.8, foot: 5.6 }); busy.push([z - C.ha.r, z + C.ha.r]); open.push([z - 3.6, z + 3.6]); for (const q of [-2.4, 2.4]) locker(K, s, X(C.ha.y - 0.4, z + q) + 0.45, C.ha.y, z + q, 0.7, 0.95, 1.3); }
    for (const z of C.aa[side]) { sponson(K, X, { s, x: C.aa.x, y: Y, z, r: C.aa.r, lip: 0.95, foot: 8.6 }); busy.push([z - C.aa.r, z + C.aa.r]); open.push([z - 2.5, z + 2.5]); for (const q of [-1.55, 1.55]) locker(K, s, 14.05, Y, z + q); }
    for (const z of C.director[side]) { sponson(K, X, { s, x: 15.2, y: Y, z, r: 1.35, lip: 0.95, foot: 9.8, ribs: 1 }); director(K, s, 15.35, Y, z); busy.push([z - 1.35, z + 1.35]); open.push([z - 1.7, z + 1.7]); }
    for (const z of C.light[side]) { sponson(K, X, { s, x: 15.2, y: Y, z, r: 1.35, lip: 0.6, foot: 9.8, ribs: 1 }); searchlight(K, s, 15.2, Y, z); busy.push([z - 1.35, z + 1.35]); open.push([z - 1.7, z + 1.7]); }
    if (s > 0) { // 煙囪上方的護罩：從甲板邊往外蓋，煙不會直接捲上飛行甲板
      const [a, b] = C.funnels.map((f) => (f.from[0] + f.from[1]) / 2 + f.shift); busy.push([a - 3.6, b + 3.6]); open.push([a - 3.6, b + 3.6]); for (const z of [a, b]) { K.prism(GREY, { pts: [[12.2, z - 3.2], [18.2, z - 3], [18.2, z + 3], [12.2, z + 3.2]], y0: 14.55, y1: 14.85 }); for (const q of [-3.05, 3.05]) K.prism(PALE, { pts: [[12.4, z + q - 0.06], [13.6, z + q - 0.06], [13.6, z + q + 0.06], [12.4, z + q + 0.06]], top: [[12.4, z + q - 0.06], [17.9, z + q - 0.06], [17.9, z + q + 0.06], [12.4, z + q + 0.06]], y0: 10.4, y1: 14.6 }); K.box(GREY, [12.9, 9.8, z], [0.7, 3.4, 5.8]); }
      const w = [a + 3.4, b - 3.4]; K.prism(GREY, { pts: [[X(Y - 0.3, w[0]) - 0.1, w[0]], [14.9, w[0]], [14.9, w[1]], [X(Y - 0.3, w[1]) - 0.1, w[1]]], y0: Y - 0.16, y1: Y }); K.rail(DARK, [[14.85, Y, w[0] + 0.05], [14.85, Y, w[1] - 0.05]]);
    }
    for (const g of holes(busy, -86, 100, 0.8)) gallery(K, X, s, g, Y);
    for (const z of C.masts[side]) { // 無線電桅：飛行作業時往外放平
      K.box(GREY, [s * 14.3, Y, z], [0.7, 0.55, 0.7]); K.rod(PALE, [s * 14.2, Y + 0.5, z], [s * 17.5, Y + 0.62, z], 0.15, 6); K.rod(DARK, [s * 17.4, Y + 0.6, z], [s * 22.6, Y + 0.75, z], 0.09, 5); K.rod(DARK, [s * 20.2, Y + 0.69, z - 0.9], [s * 20.2, Y + 0.69, z + 0.9], 0.05); K.rod(DARK, [s * 14.5, C.deckY - 0.25, z], [s * 20.2, Y + 0.7, z], 0.02, 3); open.push([z - 0.8, z + 0.8]); }
    for (const [q, z] of C.boats) if (q === s) { const w = X(8.9, z); K.box(GREY, [s * (w + 1), 8.75, z], [2.7, 0.16, 8.6]); for (const p of [-3, 0, 3]) { K.rod(GREY, [s * (X(7, z + p) - 0.1), 7, z + p], [s * (w + 2.2), 8.78, z + p], 0.09); K.rod(PALE, [s * (w + 2.2), 8.85, z + p], [s * (w + 2.2), Y - 0.1, z + p], 0.09); } boat(K, s, w + 1.15, 9.3, z, 9, s > 0 ? BUFF : GREY); }
    for (const [a, b] of holes(open, -92, 106, 2)) net(K, s, a + 0.1, b - 0.1);
  } return K;
}
// 舷外的舊東西：整塊在舷側走道的高度、比機庫外牆更外面
const outside = (X) => (l) => { const z = Math.min(104, Math.max(-94, l.mid[2])); return l.lo[1] > 4.9 && (l.lo[1] < 15.35 || Math.max(-l.lo[0], l.hi[0]) > 14.62) && l.lo[1] < 15.6 && l.hi[1] < 16.1 && l.mid[2] > -100 && l.mid[2] < 105.4 && l.hi[2] - l.lo[2] < 60 && Math.min(Math.abs(l.lo[0]), Math.abs(l.hi[0]), l.lo[0] * l.hi[0] < 0 ? 0 : 99) > 9 && Math.max(Math.abs(l.lo[0]), Math.abs(l.hi[0])) > X(12.4, z) + 0.28; };
// 連在一起的三角形是一塊（和 lumps.mjs 同一種算法，這裡要連頂點資料一起搬）
function lumps(tris) {
  const id = new Map(); const up = []; const top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }; const at = (p) => { const k = p.POSITION.map((v) => Math.round(v * 2000)).join(); if (!id.has(k)) { id.set(k, up.length); up.push(up.length); } return id.get(k); };
  const v = tris.map((t) => t.map(at)); for (const [a, b, c] of v) { up[top(a)] = top(b); up[top(b)] = top(c); } const G = new Map(); tris.forEach((t, i) => { const k = top(v[i][0]); (G.get(k) || G.set(k, []).get(k)).push(t); });
  return [...G.values()].map((list) => { const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (const t of list) for (const p of t) p.POSITION.forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }); return { list, lo, hi, mid: lo.map((x, k) => (x + hi[k]) / 2) }; });
}
export function meshFrom(d, prim, tris) { // 換掉一片網格的內容，材質照舊；貼圖座標交給後面統一補
  const names = ['POSITION', 'NORMAL', 'COLOR_0']; const b = d.getRoot().listBuffers()[0]; const id = new Map(); const v = []; const ix = []; for (const t of tris) for (const p of t) { const k = names.map((n) => p[n].map((x) => x.toFixed(4)).join()).join('|'); let i = id.get(k); if (i === undefined) { i = v.length; id.set(k, i); v.push(p); } ix.push(i); }
  for (const n of prim.listSemantics()) if (!names.includes(n)) prim.setAttribute(n, null); for (const n of names) prim.setAttribute(n, d.createAccessor().setType(n === 'COLOR_0' ? 'VEC4' : 'VEC3').setArray(new Float32Array(v.flatMap((p) => (n === 'COLOR_0' ? [...p[n].slice(0, 3), 1] : p[n])))).setBuffer(b)); prim.setIndices(d.createAccessor().setType('SCALAR').setArray(v.length > 65535 ? new Uint32Array(ix) : new Uint16Array(ix)).setBuffer(b));
}
const solid = (l) => { const w = l.hi.map((x, k) => x - l.lo[k]); const [a, b] = [Math.max(...w), Math.min(...w)]; return a > 1.8 && b > 0.12 && a < b * 25; }; // 大件；桿子不算

// 骨架單：把經典版的位置改到實拍量到的位置，舷側重做
export function rebuild(d) {
  const C = CLASS; const X = skin(d); const old = outside(X); const I = C.island.box; const drop = []; const isle = (l) => l.mid[2] > I.z[0] && l.mid[2] < I.z[1] && ((l.mid[0] > I.x[0] && l.mid[0] < I.x[1] && l.lo[1] > I.y[0] && !(l.hi[1] < 15.9 && l.hi[0] > 14.3)) || (l.mid[0] > 0 && l.lo[1] > 16.2));
  const made = sides(d).tris();
  for (const name of ['super', 'fine']) {
    const n = find(d, name); const [p] = n.getMesh().listPrimitives(); const keep = [];
    for (const l of lumps(flatten(p, n.getMatrix()))) {
      const dz = isle(l) ? C.island.shift : C.funnels.find((f) => l.mid[0] > 12.5 && l.lo[1] < 14.3 && l.mid[2] > f.from[0] && l.mid[2] < f.from[1] && (name === 'super' ? l.list.length > 400 : l.list.length === 68))?.shift;
      if (dz !== undefined) { for (const t of l.list) for (const q of t) q.POSITION = [q.POSITION[0], q.POSITION[1], q.POSITION[2] + dz]; keep.push(...l.list); } else if (old(l)) drop.push(l); else keep.push(...l.list);
    }
    // 大件進上層構造，小件進細部：沉沒資料只看上層構造的外形，太細的不要算進去
    const mine = lumps(made).filter((l) => solid(l) === (name === 'super')).flatMap((l) => l.list); meshFrom(d, p, [...keep, ...mine]);
  } return { dropped: drop.length };
}
// 瑞鶴自己那一片細部：單裝機砲、噴進砲。原檔照舊砲位排的，和新砲台撞到的移到最近的空位；drop 是跟著舊砲座拿掉的平台
export function refit(d, from, to, drop) {
  const src = find(d, from); const host = find(d, to); const [p] = host.getMesh().listPrimitives(); const parts = lumps(src.getMesh().listPrimitives().flatMap((q) => flatten(q, src.getMatrix()))); const up = parts.map((_, i) => i); const top = (i) => (up[i] === i ? i : top(up[i])); const near = (a, b) => [0, 1, 2].every((k) => a.lo[k] - 0.25 <= b.hi[k] && b.lo[k] - 0.25 <= a.hi[k]);
  parts.forEach((a, i) => { for (let j = 0; j < i; j++) if (near(a, parts[j])) up[top(i)] = top(j); }); const G = new Map(); parts.forEach((l, i) => (G.get(top(i)) || G.set(top(i), []).get(top(i))).push(l)); const used = { 1: taken(1), '-1': taken(-1) }; const out = []; const log = { moved: 0, dropped: 0 };
  const sets = [...G.values()].map((list) => { const lo = [0, 1, 2].map((k) => Math.min(...list.map((l) => l.lo[k]))); const hi = [0, 1, 2].map((k) => Math.max(...list.map((l) => l.hi[k]))); return { tris: list.flatMap((l) => l.list), lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2) }; }).sort((a, b) => a.mid[2] - b.mid[2]);
  for (const g of sets) {
    if (drop(g)) { log.dropped++; continue; } let dz = 0; const s = Math.sign(g.mid[0]); const half = (g.hi[2] - g.lo[2]) / 2 + 0.1;
    if (g.lo[1] > 16) dz = CLASS.island.shift; else if (Math.abs(g.mid[0]) > 9) { const free = (z) => used[s].every(([a, b]) => z + half <= a || z - half >= b); let q = 0; while (!free(g.mid[2] + dz)) { q += 0.1; dz = [q, -q].find((v) => free(g.mid[2] + v) && Math.abs(g.mid[2] + v) < 113) ?? 0; if (q > 60) throw new Error('舷側沒有空位'); if (dz) break; } used[s].push([g.mid[2] + dz - half, g.mid[2] + dz + half]); }
    if (dz) log.moved++; for (const t of g.tris) out.push(t.map((v) => ({ ...v, POSITION: [v.POSITION[0], v.POSITION[1], v.POSITION[2] + dz] })));
  } meshFrom(d, p, [...flatten(p, host.getMatrix()), ...out]); src.getMesh().dispose(); src.dispose(); return log;
}
const HA = (i) => CLASS.ha.z[i];
export const MOVED = { // 舊代號 → 新位置；沒列的不動，null 是拿掉
  aa1: ['right', 0], aa3: ['right', 1], aa5: ['right', 2], aa7: ['right', 3], aa9: ['right', 4], aa11: ['right', 5], aa2: ['left', 0], aa4: ['left', 1], aa6: ['left', 2], aa8: ['left', 3], aa10: ['left', 4], aa12: ['left', 5], aa13: null, aa14: null, aa15: null, aa16: null,
};
export function mounts(d, gone = []) {
  const L0 = find(d, 'LOD0'); const C = CLASS; const zone = (s, z) => (z < -66 ? 'F' : z > 44 ? 'A' : s > 0 ? 'MR' : 'ML'); const lost = new Set([...gone, ...Object.keys(MOVED).filter((k) => MOVED[k] === null)]); const list = mountsOf(L0.getExtras()).filter((q) => !lost.has(q.id)); const get = (id) => { const q = list.find((x) => x.id === id); if (!q) throw new Error(`沒有砲座 ${id}`); return q; };
  for (const [id, m] of Object.entries(MOVED)) if (m) { const s = m[0] === 'right' ? 1 : -1; const z = C.aa[m[0]][m[1]]; Object.assign(get(id), { at: [s * C.aa.x, C.aa.y, z], yaw: s * -(1.571 + (z < 0 ? -0.25 : 0.2)), zone: zone(s, z) }); }
  for (let i = 0; i < 8; i++) { const s = i % 2 ? -1 : 1; Object.assign(get(`ha${i + 1}`), { at: [s * C.ha.x, C.ha.y, HA(i >> 1)], yaw: s * -1.571 }); }
  C.bow.forEach((at, i) => Object.assign(get(['aa19', 'aa20', 'aa21'][i]), { at, yaw: [0, 0.45, -0.45][i] })); C.stern.forEach((at, i) => Object.assign(get(['aa22', 'aa17', 'aa18'][i]), { at, yaw: [3.14, -2.5, 2.5][i], zone: 'A' }));
  for (const id of ['aa23', 'aa24']) { const q = get(id); q.at = [q.at[0], q.at[1], q.at[2] + C.island.shift]; }
  const x = L0.getExtras(); const lay = typeof x.layout === 'string' ? JSON.parse(x.layout) : structuredClone(x.layout); const dz = C.island.shift; lay.island = [lay.island[0], lay.island[1], lay.island[2] + dz]; lay.funnel = [lay.funnel[0], lay.funnel[1], 7.8]; lay.boxes = lay.boxes.map((b) => [b[0], b[1], b[2], b[3] + dz, b[4] + dz, b[5]]); L0.setExtras({ ...x, layout: lay, mounts: list });
}
