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
  island: { shift: 10.1, box: { x: [9.8, 17], y: [15.2, 40], z: [-57, -29.8] } }, // 艦橋
  director: 12, // 艦橋頂的方位盤、測距儀、雷達
  mast: 11.7, tubs: { aa23: 14.8, aa24: 11 }, isle: { aa23: [12.6, 15.46, -39.7], aa24: [12.6, 15.46, -20.5] }, // 艦橋後的桅杆、前後兩座機砲各自搬多少
  funnels: [{ from: [-17.3, -10.7], shift: 14.7 }, { from: [-9.6, -3.4], shift: 21.4 }], // 兩個煙囪各自搬到 0.7、14.9
  ha: { x: 16, y: 11.3, r: 3.35, z: [-31, -16, 53, 66] },
  aa: { x: 16, y: 12.9, r: 2.25, right: [-72, -53, 21.5, 28.5, 35.5, 42.5], left: [-72, -53, 13, 20.5, 36, 43.5] },
  bow: [[0, 12.05, -118], [-4.6, 12.15, -114.6], [4.6, 12.15, -114.6]], stern: [[0, 6.85, 121], [4.9, 6.77, 116.4], [-4.9, 6.77, 116.4]],
  directors: { left: [5.5, 28.2], right: [-62.5, 75] }, light: { left: [-62.5, 75], right: [47.8, 81] },
  boats: [[1, 88], [-1, 84]], masts: { left: [-4.5, 48.4, 71.5], right: [-42, 59.5, 71.5] },
  // 單裝機砲：兩艘都有的 10 挺（舷側 8、飛行甲板前端兩側的小平台 2）；瑞鶴再多 26 挺。舷側的寫想要的位置，被佔了就移到最近的空位
  singles: { side: { right: [-46, -5, 51, 88], left: [-44, -8, 28, 59] }, bow: [[10.75, 14.26, -108], [-10.75, 14.26, -108]], stern: [] },
  more: { side: { right: [-86, -58, -38, -24, -2, 25, 32, 57, 91, 96, 101], left: [-98, -92, -87, -78, -58, -39, -23, 0, 49, 77] }, bow: [['left', -65], ['right', -65]], stern: [[7.9, 6.75, 115], [-7.9, 6.75, 115], ['left', 84]] },
  // 射界：方位角（度），0 是正前方、左邊為正，從小掃到大。舷側的砲在飛行甲板下緣，轉到內側會隔著船身開火，所以只給朝外的一半；其餘照船身實際擋住的地方（細支柱與鋼索不算）
  arc: { side: [10, 170], less: { aa5: [-170, -35], aa32: [-130, -10] }, aa19: [-105, 105], aa20: [-30, 85], aa21: [-85, 30], aa22: [100, 260], aa17: [-200, -90], aa18: [90, 200], aa23: [-105, 95], aa24: [-270, -30], aa39: [-180, 0], aa40: [0, 180], aa64: [-155, -20], aa65: [20, 155] },
  gaff: { foot: [12.6, 27.2, -22.3], tip: [12.6, 30.15, -19.9], tie: [12.6, 26, -21.3] },
  rockets: { right: [-101.5, -97.5, -93.5, -89.5], left: [90.6, 94.6, 98.6, 102.6] }, // 瑞鶴 12 公分 28 連裝噴進砲
};
const DARK = [0.012, 0.013, 0.014]; const GREY = [0.1, 0.116, 0.13]; const PALE = [0.15, 0.17, 0.19]; const LAMP = [0.52, 0.57, 0.6]; const BUFF = [0.42, 0.34, 0.2]; export const COLOR = { DARK, GREY, PALE, LAMP, BUFF, BRONZE: [0.5, 0.33, 0.09] };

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
// 斜放的方塊：at 中心、size 三邊、dir 是「前」的方向（水平角、仰角）
export function tilted(K, c, at, [w, h, l], yaw, pitch) {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]; const f = [-sy * cp, sp, -cy * cp]; const u = [sy * sp, cp, cy * sp]; const q = [cy, 0, -sy];
  const P = (a, b, e) => at.map((v, k) => v + q[k] * a * w * 0.5 + u[k] * b * h * 0.5 + f[k] * e * l * 0.5); const S = K.s(c); const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const n of F) { const i = n.findIndex((v) => v); const [j, k] = [(i + 1) % 3, (i + 2) % 3]; const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const o = [0, 0, 0]; o[i] = n[i]; o[j] = a; o[k] = b; return P(...o); }); const g = n[i] > 0 ? v : [...v].reverse(); S.p.push(...g[0], ...g[2], ...g[1], ...g[0], ...g[3], ...g[2]); }
  return P;
}
// 12 公分 28 連裝噴進砲：四排七管的箱子架在腳座上
export function rockets(K, [x, y, z], yaw, pitch = 0.6) {
  K.rod(GREY, [x, y - 0.06, z], [x, y + 0.12, z], 0.85, 12); K.rod(GREY, [x, y, z], [x, y + 0.75, z], 0.4, 8); const c = [x, y + 1.5, z]; for (const a of [-1, 1]) K.box(GREY, [x + Math.cos(yaw) * a * 0.95, y + 0.6, z - Math.sin(yaw) * a * 0.95], [0.16, 0.95, 0.5]); K.box(GREY, [x, y + 0.55, z], [2, 0.2, 0.6]);
  const P = tilted(K, PALE, c, [1.75, 1.05, 1.5], yaw, pitch); for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) K.rod(DARK, P((i - 3) / 3.7, (j - 1.5) / 2.05, 0.8), P((i - 3) / 3.7, (j - 1.5) / 2.05, 1.05), 0.085, 6);
}
// 舷側的空位：離想要的位置最近、兩邊都不碰到別人
function slot(used, want, half, lo = -94, hi = 104) { const free = (z) => z - half > lo && z + half < hi && used.every(([a, b]) => z + half <= a || z - half >= b); for (let q = 0; q < 60; q += 0.1) for (const v of [q, -q]) if (free(want + v)) { used.push([want + v - half, want + v + half]); return want + v; } throw new Error('舷側沒有空位'); }
// 單裝機砲的位置：舷側的在小砲台上，艦首艦尾的直接站在甲板上。砲是零件庫的 jp-25mm-single-open，每一挺都是一個砲座
function place(d, list, used) {
  const X = skin(d); const out = []; const hang = (side, want) => { const s = side === 'right' ? 1 : -1; const z = slot(used[side], want, 1.15); const x = Math.max(X(12.5, z) + 1.9, 15.5); out.push({ s, x, at: [s * x, CLASS.aa.y, z], yaw: -s * 1.571 }); };
  for (const side of ['right', 'left']) for (const want of list.side[side]) hang(side, want);
  for (const [spots, yaw] of [[list.bow, 0.6], [list.stern, 1.571]]) for (const at of spots) if (typeof at[0] === 'string') hang(...at); else out.push({ at, yaw: at[0] > 0 ? -yaw : yaw }); return out;
}
const busy = () => ({ right: taken(1), left: taken(-1) }); const rocketSlots = (used) => { for (const side of ['right', 'left']) for (const z of CLASS.rockets[side]) used[side].push([z - 1.95, z + 1.95]); return used; };
// 裝備：照擺放表有哪些砲座、有沒有會掉的左舷雷達。年代版本少裝的，砲台、圍板、人員跟著不做；母檔全都有。位置與空位照全部算，少裝時其餘的不會跑掉
export const FULL = { has: () => true, port: true };
export function fitOf(d) { const x = (find(d, 'LOD0') || find(d, 'CLOSE')).getExtras(); const ids = new Set(mountsOf(x).map((q) => q.id)); const drops = typeof x.drops === 'string' ? JSON.parse(x.drops) : x.drops; return { has: (id) => ids.has(id), port: Boolean(drops?.radar_port) }; }
// both＝瑞鶴：翔鶴那幾挺再加 more
export function singles(d, both = false, fit = FULL) { const used = busy(); const out = place(d, CLASS.singles, used); return (both ? [...out, ...place(d, CLASS.more, rocketSlots(used))] : out).filter((_, i) => fit.has(`aa${31 + i}`)); }
function arm(d, K, spots) { const X = skin(d); for (const { s, x, at } of spots) if (s) sponson(K, X, { s, x, y: CLASS.aa.y, z: at[2], r: 1.05, lip: 0.85, foot: 10.6, ribs: 1 }); }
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
export function taken(s) { const C = CLASS; const side = s > 0 ? 'right' : 'left'; const around = (list, r) => list.map((z) => [z - r, z + r]); const f = C.funnels.map((q) => (q.from[0] + q.from[1]) / 2 + q.shift); return [...around(C.ha.z, 3.6), ...around(C.aa[side], 2.5), ...around([...C.directors[side], ...C.light[side]], 1.6), ...around(C.masts[side], 0.8), ...(s > 0 ? [[f[0] - 3.6, f[1] + 3.6]] : [])]; }
export function sides(d, K = new Kit(), fit = FULL) {
  const X = skin(d); const C = CLASS; const Y = C.aa.y;
  for (const s of [1, -1]) {
    const side = s > 0 ? 'right' : 'left'; const busy = []; const open = [];
    for (const z of C.ha.z) { sponson(K, X, { s, x: C.ha.x, y: C.ha.y, z, r: C.ha.r, lip: 0.8, foot: 5.6 }); busy.push([z - C.ha.r, z + C.ha.r]); open.push([z - 3.6, z + 3.6]); for (const q of [-2.4, 2.4]) locker(K, s, X(C.ha.y - 0.4, z + q) + 0.45, C.ha.y, z + q, 0.7, 0.95, 1.3); }
    for (const z of C.aa[side]) { sponson(K, X, { s, x: C.aa.x, y: Y, z, r: C.aa.r, lip: 0.95, foot: 8.6 }); busy.push([z - C.aa.r, z + C.aa.r]); open.push([z - 2.5, z + 2.5]); for (const q of [-1.55, 1.55]) locker(K, s, 14.05, Y, z + q); }
    for (const z of C.directors[side]) { sponson(K, X, { s, x: 15.2, y: Y, z, r: 1.35, lip: 0.95, foot: 9.8, ribs: 1 }); director(K, s, 15.35, Y, z); busy.push([z - 1.35, z + 1.35]); open.push([z - 1.7, z + 1.7]); }
    for (const z of C.light[side]) { sponson(K, X, { s, x: 15.2, y: Y, z, r: 1.35, lip: 0.6, foot: 9.8, ribs: 1 }); searchlight(K, s, 15.2, Y, z); busy.push([z - 1.35, z + 1.35]); open.push([z - 1.7, z + 1.7]); }
    if (s > 0) { // 煙囪上方的護罩：從甲板邊往外蓋，煙不會直接捲上飛行甲板
      const [a, b] = C.funnels.map((f) => (f.from[0] + f.from[1]) / 2 + f.shift); busy.push([a - 3.6, b + 3.6]); open.push([a - 3.6, b + 3.6]); for (const z of [a, b]) { K.prism(GREY, { pts: [[12.2, z - 3.2], [18.2, z - 3], [18.2, z + 3], [12.2, z + 3.2]], y0: 14.55, y1: 14.85 }); for (const q of [-3.05, 3.05]) K.prism(PALE, { pts: [[12.4, z + q - 0.06], [13.6, z + q - 0.06], [13.6, z + q + 0.06], [12.4, z + q + 0.06]], top: [[12.4, z + q - 0.06], [17.9, z + q - 0.06], [17.9, z + q + 0.06], [12.4, z + q + 0.06]], y0: 10.4, y1: 14.6 }); K.box(GREY, [12.9, 9.8, z], [0.7, 3.4, 5.8]); }
      const w = [a + 3.4, b - 3.4]; K.prism(GREY, { pts: [[X(Y - 0.3, w[0]) - 0.1, w[0]], [14.9, w[0]], [14.9, w[1]], [X(Y - 0.3, w[1]) - 0.1, w[1]]], y0: Y - 0.16, y1: Y }); K.rail(DARK, [[14.85, Y, w[0] + 0.05], [14.85, Y, w[1] - 0.05]]);
    }
    for (const g of holes(busy, -86, 100, 0.8)) gallery(K, X, s, g, Y);
    for (const z of C.masts[side]) { K.box(GREY, [s * 15.05, Y - 0.1, z], [0.7, 0.25, 1.3]); for (const q of [-0.5, 0.5]) K.box(GREY, [s * 15.45, Y - 0.1, z + q], [0.36, 0.72, 0.1]); open.push([z - 1.4, z + 1.4]); } // 無線電桅的鉸鏈座；桅杆本身在 shokaku-moving.mjs
    for (const [q, z] of C.boats) if (q === s) { const w = X(8.9, z); K.box(GREY, [s * (w + 1), 8.75, z], [2.7, 0.16, 8.6]); for (const p of [-3, 0, 3]) { K.rod(GREY, [s * (X(7, z + p) - 0.1), 7, z + p], [s * (w + 2.2), 8.78, z + p], 0.09); K.rod(PALE, [s * (w + 2.2), 8.85, z + p], [s * (w + 2.2), Y - 0.1, z + p], 0.09); } boat(K, s, w + 1.15, 9.3, z, 9, s > 0 ? BUFF : GREY); }
    for (const [a, b] of holes(open, -92, 106, 2)) net(K, s, a + 0.1, b - 0.1);
  } arm(d, K, singles(d, false, fit)); return K;
}
// 舷外的舊東西：整塊在舷側走道的高度、比機庫外牆更外面
const outside = (X) => (l) => { const z = Math.min(104, Math.max(-94, l.mid[2])); return l.lo[1] > 4.9 && (l.lo[1] < 15.35 || Math.max(-l.lo[0], l.hi[0]) > 14.62) && l.lo[1] < 15.6 && l.hi[1] < 16.1 && l.mid[2] > -100 && l.mid[2] < 105.4 && l.hi[2] - l.lo[2] < 60 && Math.min(Math.abs(l.lo[0]), Math.abs(l.hi[0]), l.lo[0] * l.hi[0] < 0 ? 0 : 99) > 9 && Math.max(Math.abs(l.lo[0]), Math.abs(l.hi[0])) > X(12.4, z) + 0.28; };
// 連在一起的三角形是一塊（和 lumps.mjs 同一種算法，這裡要連頂點資料一起搬）
export function lumps(tris) {
  const id = new Map(); const up = []; const top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }; const at = (p) => { const k = p.POSITION.map((v) => Math.round(v * 2000)).join(); if (!id.has(k)) { id.set(k, up.length); up.push(up.length); } return id.get(k); };
  const v = tris.map((t) => t.map(at)); for (const [a, b, c] of v) { up[top(a)] = top(b); up[top(b)] = top(c); } const G = new Map(); tris.forEach((t, i) => { const k = top(v[i][0]); (G.get(k) || G.set(k, []).get(k)).push(t); });
  return [...G.values()].map((list) => { const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (const t of list) for (const p of t) p.POSITION.forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }); return { list, lo, hi, mid: lo.map((x, k) => (x + hi[k]) / 2) }; });
}
export function meshFrom(d, prim, tris) { // 換掉一片網格的內容，材質照舊；貼圖座標交給後面統一補
  const names = ['POSITION', 'NORMAL', 'COLOR_0']; const b = d.getRoot().listBuffers()[0]; const id = new Map(); const v = []; const ix = []; for (const t of tris) for (const p of t) { const k = names.map((n) => p[n].map((x) => x.toFixed(4)).join()).join('|'); let i = id.get(k); if (i === undefined) { i = v.length; id.set(k, i); v.push(p); } ix.push(i); }
  for (const n of prim.listSemantics()) if (!names.includes(n)) prim.setAttribute(n, null); for (const n of names) prim.setAttribute(n, d.createAccessor().setType(n === 'COLOR_0' ? 'VEC4' : 'VEC3').setArray(new Float32Array(v.flatMap((p) => (n === 'COLOR_0' ? [...p[n].slice(0, 3), 1] : p[n])))).setBuffer(b)); prim.setIndices(d.createAccessor().setType('SCALAR').setArray(v.length > 65535 ? new Uint32Array(ix) : new Uint16Array(ix)).setBuffer(b));
}
export const solid = (l) => { const w = l.hi.map((x, k) => x - l.lo[k]); const [a, b] = [Math.max(...w), Math.min(...w)]; return a > 1.8 && b > 0.12 && a < b * 25; }; // 大件；桿子不算

// 艦橋補的東西：頂上防空指揮所往前伸到照片的位置，原檔沒接到的梯子、望遠鏡、雷達接起來
export function bridge(K, fit = FULL) {
  const y = 22.4; const plan = [[10.1, -34.2], [10.1, -36.9], [11.2, -38.1], [14, -38.1], [15.1, -36.9], [15.1, -34.2]]; K.prism(GREY, { pts: plan, y0: y - 0.18, y1: y }); K.wall(PALE, { pts: plan, y0: y - 0.02, y1: y + 1.25, t: 0.07 });
  for (const x of [11, 14.2]) K.rod(GREY, [x, y - 0.1, -37.3], [x, 20.9, -35.2], 0.08); K.prism(GREY, { pts: [[11.2, -38.12], [14, -38.12], [14, -38.05], [11.2, -38.05]], top: [[11, -38.75], [14.2, -38.75], [14.2, -38.68], [11, -38.68]], y0: y + 1.1, y1: y + 1.75 }); // 導風板
  for (const q of [-0.39, 0.39]) K.rod(DARK, [10.1, 15.36, -28.5 + q], [10.1, 18.1, -28.5 + q], 0.035); for (const h of [15.7, 17.9]) for (const q of [-0.39, 0.39]) K.rod(DARK, [10.1, h, -28.5 + q], [10.1, h, -28.95 + q], 0.03);
  K.box(GREY, [9.75, 21.05, -36.3], [1.3, 0.14, 2.1]); for (const z of [-36.8, -35.8]) K.rod(GREY, [9.4, 21.15, z], [9.4, 21.75, z], 0.09, 6);
  K.rod(DARK, [-4.6, 15.45, -91.3], [4.6, 15.45, -91.3], 0.06);
  K.box(GREY, [12.6, 22.35, -29.75], [2.3, 2.1, 1.7]); // 方位盤底座後半
  const ring = [[10.02, -37.3], [11.2, -38.62], [14, -38.62], [15.2, -37.3], [15.2, -28.5], [14, -27.18], [11.2, -27.18], [10.02, -28.5], [10.02, -37.3]]; K.wall(BUFF, { pts: ring, y0: 18.18, y1: 19.1, t: 0.05 }); // 下層平台欄杆綁的帆布
  K.prism(GREY, { pts: [[11.2, -27.3], [14, -27.3], [13.6, -26.1], [11.6, -26.1]], y0: 18.05, y1: 18.2 }); K.wall(PALE, { pts: [[11.2, -27.2], [11.6, -26.12], [13.6, -26.12], [14, -27.2]], y0: 18.18, y1: 20.2, t: 0.06 }); // 往艦尾伸的瞭望台
  // 甲板上的三聯裝：防彈圍。艦島前後兩座靠艦島、桅杆那一側是開的
  for (const [at, a0, a1] of [...[...CLASS.bow, ...CLASS.stern].map((q, i) => [q, 0, 1, TUBS[i]]), [CLASS.isle.aa23, 0.52, 0.98, 'aa23'], [CLASS.isle.aa24, 0.02, 0.48, 'aa24']].filter((q) => fit.has(q[3]))) { const n = Math.round(20 * (a1 - a0)); K.wall(PALE, { pts: Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + ((a1 - a0) * i) / n) * Math.PI * 2; return [at[0] + Math.cos(a) * 1.95, at[2] + Math.sin(a) * 1.95]; }), y0: at[1] - 0.12, y1: at[1] + 0.95, t: 0.08 }); }
  { const { foot, tip, tie } = CLASS.gaff; K.rod(GREY, foot, tip, 0.07, 6); K.rod(DARK, [tip[0], tip[1] - 0.02, tip[2] - 0.03], tie, 0.015, 3); } // 桅杆後掛軍艦旗的斜桁與旗索
  nose(K);
  if (fit.port) { for (const z of [20.6, 23.4]) { K.rod(PALE, [-14.35, C15, z], [-14.35, 16.12, z], 0.1, 6); K.rod(PALE, [-16.4, 16.1, z], [-14.4, 14.7, z], 0.08); } K.box(GREY, [-15.4, 15.96, 22], [1.2, 0.5, 2.9]); } // 左舷雷達的平台
  return K;
}
const C15 = 15.25; const TUBS = ['aa19', 'aa20', 'aa21', 'aa22', 'aa17', 'aa18']; // 艦首、艦尾甲板上的三聯裝，和 CLASS.bow、CLASS.stern 同一個順序
function antenna(K) { // 雷達的振子接到後面的框
  for (let i = 0; i < 7; i++) K.rod(DARK, [11.2 + i * 0.467, 26.5, -30.6], [11.2 + i * 0.467, 27.75, -30.6], 0.03); for (const h of [26.75, 27.6]) K.rod(DARK, [11, h, -30.6], [14.25, h, -30.6], 0.03); K.rod(DARK, [11.63, 24.9, -29.06], [11.63, 25.2, -29.06], 0.04); K.rod(DARK, [11.63, 24.95, -29.06], [12.3, 24.95, -29.95], 0.04); return K;
}
// 飛行甲板最前端：經典版的甲板是圓頭，照片與識別圖是平頭、多 1.5 公尺，前端是鋼板。甲板網格凍結不動，這一段另外接上去
function nose(K) {
  const half = [[4.45, -112.45], [7.4, -110.95], [8.75, -109.45], [9.6, -108.3], [10.6, -108.3], [9, -114.05], [0, -114.05], [0, -112.45]]; for (const s of [1, -1]) { K.prism(GREY, { pts: half.map(([x, z]) => [s * x, z]), y0: 14.85, y1: 15.38 }); }
  K.box([0.75, 0.75, 0.72], [0, 15.37, -113.75], [17.6, 0.03, 0.35]); K.rod(GREY, [-8.95, 14.95, -114.05], [8.95, 14.95, -114.05], 0.16, 6);
  for (const s of [1, -1]) { K.rod(PALE, [s * 6.4, 11.95, -113.3], [s * 6.4, 14.9, -113.3], 0.42, 10); K.rod(GREY, [s * 6.4, 12.4, -113.3], [s * 8.4, 14.9, -113.3], 0.14, 6); K.rod(GREY, [s * 6.4, 12.4, -113.3], [s * 2.6, 14.9, -113.3], 0.14, 6); K.rod(GREY, [s * 6.4, 12.1, -113.3], [s * 6.4, 14.9, -110.6], 0.12, 6); }
}
// 骨架單：把經典版的位置改到實拍量到的位置，舷側重做
export function rebuild(d) {
  const C = CLASS; const X = skin(d); const old = outside(X); const I = C.island.box; const drop = []; const director = []; const isle = (l) => l.mid[2] > I.z[0] && l.mid[2] < I.z[1] && ((l.mid[0] > I.x[0] && l.mid[0] < I.x[1] && l.lo[1] > I.y[0] && !(l.hi[1] < 15.9 && l.hi[0] > 14.3)) || (l.mid[0] > 0 && l.lo[1] > 16.2));
  const stub = (l) => { const x = Math.abs(l.mid[0]); return x > 10 && x < 12.8 && l.mid[2] > -109.2 && l.mid[2] < -107 && l.lo[1] > 14.2 && l.lo[1] < 15.6 && !(l.lo[1] < 14.25 && Math.abs(l.hi[1] - 14.94) < 0.01); }; // 飛行甲板前端小平台上的舊單裝，換成零件庫的
  const made = bridge(sides(d)).tris();
  for (const name of ['super', 'fine']) {
    const n = find(d, name); const [p] = n.getMesh().listPrimitives(); const keep = [];
    for (const l of lumps(flatten(p, n.getMatrix()))) {
      const dz = isle(l) ? (l.mid[2] < -50 ? C.tubs.aa23 : l.mid[2] < -36.9 ? (l.lo[1] > 24.1 && l.hi[1] > 24.8 && l.hi[2] - l.lo[2] < 5 ? C.director : C.island.shift) : l.hi[1] < 16.3 ? C.tubs.aa24 : C.mast) : C.funnels.find((f) => l.mid[0] > 12.5 && l.lo[1] < 14.3 && l.mid[2] > f.from[0] && l.mid[2] < f.from[1] && (name === 'super' ? l.list.length > 400 : l.list.length === 68))?.shift;
      if (dz !== undefined) { for (const t of l.list) for (const q of t) q.POSITION = [q.POSITION[0], q.POSITION[1], q.POSITION[2] + dz]; (dz === C.director ? director : keep).push(...l.list); } else if (old(l) || stub(l)) drop.push(l); else keep.push(...l.list);
    }
    // 大件進上層構造，小件進細部：沉沒資料只看上層構造的外形，太細的不要算進去
    const mine = lumps(made).filter((l) => (solid(l) && l.mid[2] > -108) === (name === 'super')).flatMap((l) => l.list); meshFrom(d, p, [...keep, ...mine]);
  } return { dropped: drop.length, director: [...director, ...antenna(new Kit()).tris()] };
}
// 瑞鶴多的：八座噴進砲與 26 挺單裝的小砲台
export function extras(d, K) {
  const X = skin(d); for (const side of ['right', 'left']) { const s = side === 'right' ? 1 : -1; for (const z of CLASS.rockets[side]) { const x = Math.max(X(11, z) + 2.1, z > 0 ? 15.9 : 0); /* 後段船殼收窄，砲口不能在飛行甲板底下 */ sponson(K, X, { s, x, y: 11.4, z, r: 1.7, lip: 0.35, foot: 7.4 }); rockets(K, [s * x, 11.4, z], -s * 1.2); } }
  arm(d, K, singles(d, true).slice(singles(d).length));
}
// 瑞鶴自己那一片細部：只留艦橋上那一塊，單裝機砲與噴進砲照史料的數量與位置重做（原檔 26 挺、左右各 4 座而且散開）
export function refit(d, from, to) {
  const C = CLASS; const src = find(d, from); const host = find(d, to); const [p] = host.getMesh().listPrimitives(); const keep = lumps(src.getMesh().listPrimitives().flatMap((q) => flatten(q, src.getMatrix()))).filter((l) => l.lo[1] > 16).flatMap((l) => l.list); for (const t of keep) for (const v of t) v.POSITION = [v.POSITION[0], v.POSITION[1], v.POSITION[2] + C.island.shift];
  const K = new Kit(); extras(d, K); meshFrom(d, p, [...flatten(p, host.getMatrix()), ...keep, ...K.tris()]); src.getMesh().dispose(); src.dispose();
}
const HA = (i) => CLASS.ha.z[i];
export const MOVED = { // 舊代號 → 新位置；沒列的不動，null 是拿掉
  aa1: ['right', 0], aa3: ['right', 1], aa5: ['right', 2], aa7: ['right', 3], aa9: ['right', 4], aa11: ['right', 5], aa2: ['left', 0], aa4: ['left', 1], aa6: ['left', 2], aa8: ['left', 3], aa10: ['left', 4], aa12: ['left', 5], aa13: null, aa14: null, aa15: null, aa16: null,
};
// 射界從方位角換成砲座自己的角度：以 yaw 為 0，弧度
function sweep({ id, at, yaw }) {
  const A = CLASS.arc; const [a, b] = A.less[id] || A[id] || (at[0] < 0 ? A.side : [-A.side[1], -A.side[0]]); const y = (yaw * 180) / Math.PI; const turn = Math.round((y - (a + b) / 2) / 360) * 360; const out = [a + turn - y, b + turn - y];
  if (!(out[0] < 0 && out[1] > 0 && out[0] > -180.5 && out[1] < 180.5)) throw new Error(`${id} 的射界 ${a}～${b} 不含它平常的朝向 ${y.toFixed(0)}`); return out.map((v) => Math.round((v * Math.PI * 1e4) / 180) / 1e4);
}
export function mounts(d, both = false) {
  const L0 = find(d, 'LOD0'); const C = CLASS;  const lost = new Set(Object.keys(MOVED).filter((k) => MOVED[k] === null)); const list = mountsOf(L0.getExtras()).filter((q) => !lost.has(q.id)); const get = (id) => { const q = list.find((x) => x.id === id); if (!q) throw new Error(`沒有砲座 ${id}`); return q; };
  for (const [id, m] of Object.entries(MOVED)) if (m) { const s = m[0] === 'right' ? 1 : -1; const z = C.aa[m[0]][m[1]]; Object.assign(get(id), { at: [s * C.aa.x, C.aa.y, z], yaw: s * -(1.571 + (z < 0 ? -0.25 : 0.2)) }); }
  for (let i = 0; i < 8; i++) { const s = i % 2 ? -1 : 1; Object.assign(get(`ha${i + 1}`), { at: [s * C.ha.x, C.ha.y, HA(i >> 1)], yaw: s * -1.571 }); }
  C.bow.forEach((at, i) => Object.assign(get(['aa19', 'aa20', 'aa21'][i]), { at, yaw: [0, 0.45, -0.45][i] })); C.stern.forEach((at, i) => Object.assign(get(['aa22', 'aa17', 'aa18'][i]), { at, yaw: [3.14, -2.5, 2.5][i] }));
  for (const id of ['aa23', 'aa24']) get(id).at = [...C.isle[id]];
  singles(d, both).forEach(({ at, yaw }, i) => Object.assign(get(`aa${31 + i}`), { at, yaw })); // 單裝：翔鶴 aa31 到 aa40，瑞鶴到 aa66
  for (const q of list) if (q.id.startsWith('aa')) q.arc = sweep(q);
  for (const q of list) { q.zone = q.at[2] < -66 ? 'bow' : q.at[2] < 44 ? 'mid' : 'stern'; delete q.loose; } // 每一座砲屬於哪一區，和 patch.json 的三大區同一組分界
  const x = L0.getExtras(); const lay = typeof x.layout === 'string' ? JSON.parse(x.layout) : structuredClone(x.layout); const dz = C.island.shift; lay.island = [lay.island[0], lay.island[1], lay.island[2] + dz]; lay.funnel = [lay.funnel[0], lay.funnel[1], 7.8]; lay.boxes = lay.boxes.map((b) => [b[0], b[1], b[2], b[3] + dz, b[4] + dz, b[5]]); L0.setExtras({ ...x, layout: lay, mounts: list });
}
// 零件庫的三聯裝帶一圈大和尺寸的防彈圍（直徑 5 公尺）；翔鶴型的砲台照照片只有約 4 公尺、圍板已經在船身上，所以只留砲、彈藥箱與砲員。零件庫有不帶圍的型式以後，改用那一份、刪掉這一段
export function bare(d) {
  const n = find(d, 'part_jp-25mm-triple'); let cut = 0; for (const p of n.getMesh().listPrimitives()) {
    const far = (l) => Math.hypot(Math.max(Math.abs(l.lo[0]), Math.abs(l.hi[0])), Math.max(Math.abs(l.lo[2]), Math.abs(l.hi[2]))); const all = flatten(p, n.getMatrix()); const gone = new Set(lumps(all).filter((l) => { const r = Math.hypot(l.mid[0], l.mid[2]); const loader = Math.abs(l.mid[0] - 0.3) < 0.36 && l.mid[2] > 1.5; const barrel = Math.abs(l.mid[0]) < 0.7 && l.mid[2] < -1.2 && l.lo[1] > 1; return !barrel && (far(l) > 2.45 || (r > 1.7 && !loader)); }).flatMap((l) => l.list)); if (!gone.size) continue; cut += gone.size;
    const ix = p.getIndices().getArray(); const keep = []; all.forEach((t, i) => { if (!gone.has(t)) keep.push(ix[i * 3], ix[i * 3 + 1], ix[i * 3 + 2]); }); // 只拿掉三角形，頂點資料不動
    if (keep.length) p.setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(d.getRoot().listBuffers()[0])); else p.dispose();
  } if (cut < 60) throw new Error(`三聯裝的防彈圍只認出 ${cut} 片，零件庫可能改過`);
}
