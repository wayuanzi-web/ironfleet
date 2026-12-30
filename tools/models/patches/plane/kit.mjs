// 做飛機外形的小工具：三角形帶貼圖座標與法線，可以切、挖洞、搬、鏡射，最後寫進 glTF。
// 頂點是 [x, y, z, u, v, nx, ny, nz]；三角形是三個頂點，由外面看逆時針。u、v 是整張塗裝貼圖上的位置（0–1），沒有就填 0。
import { ShapeUtils, Vector2 } from 'three';
import { linear } from '../../lib/mesh.mjs';

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
export const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
// 折線查表：rows 是 [[z, 值]…]，由小到大；兩頭以外取端點
export function table(rows) { return (z) => { if (z <= rows[0][0]) return rows[0][1]; for (let i = 1; i < rows.length; i++) if (z <= rows[i][0]) { const [a, b] = [rows[i - 1], rows[i]]; return mix(a[1], b[1], (z - a[0]) / (b[0] - a[0] || 1)); } return rows.at(-1)[1]; }; }
// 平滑曲線查表：一樣通過每一個點，但不會在點上折一下（單調三次）
export function curve(rows) {
  const n = rows.length; const x = rows.map((r) => r[0]); const y = rows.map((r) => r[1]); const h = x.slice(1).map((v, i) => v - x[i] || 1e-6); const s = h.map((v, i) => (y[i + 1] - y[i]) / v); const m = x.map((_, i) => (i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / s[i - 1] + (h[i] + 2 * h[i - 1]) / s[i])));
  return (z) => { if (z <= x[0]) return y[0]; if (z >= x[n - 1]) return y[n - 1]; let i = 0; while (z > x[i + 1]) i++; const t = (z - x[i]) / h[i]; const u = t * t; const w = u * t; return y[i] * (2 * w - 3 * u + 1) + h[i] * m[i] * (w - 2 * u + t) + y[i + 1] * (3 * u - 2 * w) + h[i] * m[i + 1] * (w - u); };
}
// 固定的亂數：同一個種子每次都一樣，重建才會逐字相同
export function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const V = (p, uv = [0, 0]) => [p[0], p[1], p[2], uv[0], uv[1], 0, 0, 0];
const area = (a, b, c) => { const n = cross(sub(b, a), sub(c, a)); return Math.hypot(...n); };
const put = (out, a, b, c) => { if (area(a, b, c) > 1e-9) out.push([a, b, c]); };
// 一格一格的面：rows 是一排一排的頂點（[x,y,z] 或帶 u、v）。flip 換邊
export function grid(rows, { flip = false, wrap = false } = {}) {
  const R = rows.map((r) => r.map((p) => (p.length >= 8 ? p : V(p, p.length > 3 ? [p[3], p[4]] : undefined)))); const out = [];
  for (let i = 0; i + 1 < R.length; i++) { const n = R[i].length; for (let j = 0; j < (wrap ? n : n - 1); j++) { const [a, b, c, d] = [R[i][j], R[i][(j + 1) % n], R[i + 1][(j + 1) % n], R[i + 1][j]]; if (flip) { put(out, a, c, b); put(out, a, d, c); } else { put(out, a, b, c); put(out, a, c, d); } } }
  return out;
}
// 平面外形封口：pts 是一圈空間點，差不多在同一個平面上。way 是要朝哪裡
export function face(pts, way, holes = [], uv = () => [0, 0]) {
  const w = unit(way); const u = unit(cross(Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], w)); const v = cross(w, u); const flat = (l) => l.map((p) => new Vector2(dot(p, u), dot(p, v)));
  let ring = pts.map((p) => p); let f = flat(ring); if (ShapeUtils.area(f) < 0) { ring = ring.slice().reverse(); f = flat(ring); } const hs = holes.map((h) => { const q = flat(h); return ShapeUtils.area(q) > 0 ? h.slice().reverse() : h; }); const all = [...ring, ...hs.flat()];
  const out = []; for (const [a, b, c] of ShapeUtils.triangulateShape(f, hs.map(flat))) put(out, V(all[a], uv(all[a])), V(all[b], uv(all[b])), V(all[c], uv(all[c]))); return out.map((t) => (dot(cross(sub(t[1], t[0]), sub(t[2], t[0])), w) < 0 ? [t[0], t[2], t[1]] : t));
}
// 板：外形往 way 的反方向長 t 厚。holes 會穿過去
export function plate(pts, way, t, holes = [], uv) {
  const w = unit(way); const back = (l) => l.map((p) => add(p, w, -t)); const out = [...face(pts, w, holes, uv), ...face(back(pts), w.map((x) => -x), holes.map(back))];
  const rim = (l, inside) => { const n = cross(sub(l[1], l[0]), sub(l[2], l[1])); let turn = [0, 0, 0]; l.forEach((p, i) => { turn = add(turn, cross(p, l[(i + 1) % l.length])); }); const ccw = dot(turn, w) > 0; void n; for (let i = 0; i < l.length; i++) { const a = l[i]; const b = l[(i + 1) % l.length]; const [p, q] = ccw !== inside ? [a, b] : [b, a]; put(out, V(add(p, w, -t)), V(add(q, w, -t)), V(q)); put(out, V(add(p, w, -t)), V(q), V(p)); } };
  rim(pts, false); holes.forEach((h) => rim(h, true)); return out;
}
export const circle = (c, u, v, r, n = 16, from = 0, to = Math.PI * 2) => { const full = Math.abs(to - from) > 6.28; return Array.from({ length: full ? n : n + 1 }, (_, i) => { const t = mix(from, to, i / n); return add(add(c, u, Math.cos(t) * r), v, Math.sin(t) * r); }); };
// 方塊：中心 at、尺寸 [寬, 高, 長]；ax 是三個軸（擺斜用）；bevel 四邊倒角
export function box(at, size, { ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], bevel = 0 } = {}) {
  const [w, h, l] = size.map((x) => x / 2); const b = Math.min(bevel, w * 0.9, h * 0.9); const ring = b ? [[w, -h + b], [w, h - b], [w - b, h], [-w + b, h], [-w, h - b], [-w, -h + b], [-w + b, -h], [w - b, -h]] : [[w, -h], [w, h], [-w, h], [-w, -h]];
  const P = (x, y, z) => add(add(add(at, ax[0], x), ax[1], y), ax[2], z); const rows = [l, -l].map((z) => ring.map(([x, y]) => P(x, y, z))); return [...grid(rows, { wrap: true, flip: true }), ...face(rows[0], ax[2]), ...face(rows[1], ax[2].map((x) => -x))];
}
// 管：沿一串點走，半徑 r（數字或每點各自的）；兩頭封起來
export function tube(path, r, n = 8, { caps = true } = {}) {
  const R = Array.isArray(r) ? r : path.map(() => r); let up = null; const rows = path.map((p, i) => { const d = unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])); if (!up) up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const u = unit(cross(up, d)); const v = cross(d, u); up = v; return circle(p, u, v, R[i], n); });
  const out = grid(rows, { wrap: true }); if (caps) { const d0 = unit(sub(path[0], path[1])); const d1 = unit(sub(path.at(-1), path.at(-2))); if (R[0] > 1e-4) out.push(...face(rows[0], d0)); if (R.at(-1) > 1e-4) out.push(...face(rows.at(-1), d1)); } return out;
}
// 車削：繞 ax 軸轉一圈。rows 是 [沿軸多遠, 半徑]
export function lathe(at, ax, rows, n = 16, { from = 0, to = Math.PI * 2, uv = null, up = null } = {}) {
  const d = unit(ax); const u = unit(cross(up || (Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), d)); const v = cross(d, u); const full = to - from > 6.28;
  return grid(rows.map(([s, r]) => { const c = add(at, d, s); const ring = circle(c, u, v, r, n, from, to); return uv ? ring.map((p, i) => [...p, ...uv(i / n, s, r)]) : ring; }), { wrap: full && !uv });
}
// 照夾角算法線：小於 crease 度的面共用，其餘是硬邊
export function smooth(tris, crease = 38) {
  const cos = Math.cos((crease * Math.PI) / 180); const at = new Map(); const key = (p) => `${Math.round(p[0] * 5e3)},${Math.round(p[1] * 5e3)},${Math.round(p[2] * 5e3)}`; const N = tris.map(([a, b, c]) => cross(sub(b, a), sub(c, a))); const U = N.map(unit); const keys = tris.map((t) => t.map(key)); keys.forEach((k, i) => k.forEach((q) => (at.get(q) || at.set(q, []).get(q)).push(i)));
  return tris.map((t, i) => t.map((p, k) => { const n = [0, 0, 0]; for (const o of at.get(keys[i][k])) if (dot(U[o], U[i]) >= cos) { n[0] += N[o][0]; n[1] += N[o][1]; n[2] += N[o][2]; } return [p[0], p[1], p[2], p[3], p[4], ...unit(n)]; }));
}
const blend = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
// 用一個面切：f(頂點) ≥ 0 的留在 a，其餘在 b
export function split(tris, f) {
  const a = []; const b = []; for (const t of tris) { const d = t.map((p) => { const x = f(p); return Math.abs(x) < 1e-7 ? 0 : x; }); if (d.every((x) => x >= 0)) { a.push(t); continue; } if (d.every((x) => x <= 0)) { b.push(t); continue; }
    const P = []; const Q = []; for (let i = 0; i < 3; i++) { const [p, q, x, y] = [t[i], t[(i + 1) % 3], d[i], d[(i + 1) % 3]]; if (x >= 0) P.push(p); if (x <= 0) Q.push(p); if (x * y < 0) { const m = blend(p, q, x / (x - y)); P.push(m); Q.push(m); } } for (const [ring, out] of [[P, a], [Q, b]]) for (let i = 1; i + 1 < ring.length; i++) put(out, ring[0], ring[i], ring[i + 1]); } return [a, b];
}
// 挖洞：poly 是凸的外形 [x, z]；回傳 [洞裡, 洞外]。只看 x、z，要挖哪幾片先自己挑好
export function punch(tris, poly) {
  let sum = 0; poly.forEach(([x, z], i) => { const [u, w] = poly[(i + 1) % poly.length]; sum += x * w - u * z; }); const P = sum > 0 ? poly : poly.slice().reverse(); const lo = [0, 1].map((k) => Math.min(...P.map((q) => q[k]))); const hi = [0, 1].map((k) => Math.max(...P.map((q) => q[k]))); const out = []; let inn = [];
  for (const t of tris) if (Math.max(t[0][0], t[1][0], t[2][0]) <= lo[0] || Math.min(t[0][0], t[1][0], t[2][0]) >= hi[0] || Math.max(t[0][2], t[1][2], t[2][2]) <= lo[1] || Math.min(t[0][2], t[1][2], t[2][2]) >= hi[1]) out.push(t); else inn.push(t);
  P.forEach(([x, z], i) => { const [u, w] = P[(i + 1) % P.length]; const [a, b] = split(inn, (p) => (u - x) * (p[2] - z) - (w - z) * (p[0] - x)); inn = a; out.push(...b); }); return [inn, out];
}
// 搬：m 是 { r 三個軸的像（列向量）, t 平移 }；繞軸轉用 spin
export const spin = (axis, ang, at = [0, 0, 0]) => { const [i, j, k] = unit(axis); const c = Math.cos(ang); const s = Math.sin(ang); const d = 1 - c; const r = [[c + i * i * d, i * j * d - k * s, i * k * d + j * s], [j * i * d + k * s, c + j * j * d, j * k * d - i * s], [k * i * d - j * s, k * j * d + i * s, c + k * k * d]]; return { r, t: sub(at, r.map((q) => dot(q, at))) }; };
export const at = (m, p) => [dot(m.r[0], p) + m.t[0], dot(m.r[1], p) + m.t[1], dot(m.r[2], p) + m.t[2]];
export const move = (tris, m) => tris.map((t) => t.map((p) => [...at(m, p), p[3], p[4], dot(m.r[0], p.slice(5)), dot(m.r[1], p.slice(5)), dot(m.r[2], p.slice(5))]));
export const shift = (tris, d) => tris.map((t) => t.map((p) => [p[0] + d[0], p[1] + d[1], p[2] + d[2], p[3], p[4], p[5], p[6], p[7]]));
export const turned = (tris) => tris.map(([a, b, c]) => [a, c, b].map((p) => [p[0], p[1], p[2], p[3], p[4], -p[5], -p[6], -p[7]]));
// 左右鏡射。uv 把右邊的貼圖座標換成左邊那一格
export const mirror = (tris, uv = (u, v) => [u, v]) => tris.map(([a, b, c]) => [a, c, b].map((p) => [-p[0], p[1], p[2], ...uv(p[3], p[4]), -p[5], p[6], p[7]]));
// 沿法線推一層：做門、襟翼的厚度。回傳 內面＋邊
export function thick(tris, t) {
  const key = (p) => `${Math.round(p[0] * 2e3)},${Math.round(p[1] * 2e3)},${Math.round(p[2] * 2e3)}`; const inner = (p) => [p[0] - p[5] * t, p[1] - p[6] * t, p[2] - p[7] * t, p[3], p[4], -p[5], -p[6], -p[7]]; const cnt = new Map(); for (const q of tris) for (let i = 0; i < 3; i++) { const [a, b] = [key(q[i]), key(q[(i + 1) % 3])]; const k = a < b ? `${a}|${b}` : `${b}|${a}`; cnt.set(k, (cnt.get(k) || 0) + 1); }
  const back = tris.map(([a, b, c]) => [inner(a), inner(c), inner(b)]); const rim = []; for (const q of tris) for (let i = 0; i < 3; i++) { const [p, r] = [q[i], q[(i + 1) % 3]]; const [a, b] = [key(p), key(r)]; if (cnt.get(a < b ? `${a}|${b}` : `${b}|${a}`) !== 1) continue; const [x, y] = [inner(p), inner(r)]; put(rim, r, p, x); put(rim, r, x, y); } return { back, rim: smooth(rim, 20) };
}

// 一個節點的網格：依材質收三角形
export class Part { constructor() { this.by = new Map(); } put(mat, tris) { if (!mat) throw new Error('沒有材質'); if (tris.length) { const l = this.by.get(mat) || this.by.set(mat, []).get(mat); for (const t of tris) l.push(t); } return this; } get tris() { return [...this.by.values()].flat(); } get count() { return [...this.by.values()].reduce((n, l) => n + l.length, 0); } }
// 顏色寫 sRGB 0–255
export function paints(doc) { const have = new Map(); return (kind, lib, rgb, { rough = 0.7, metal = 0, alpha = 1, both = false } = {}) => { const k = [kind, lib, rgb, rough, metal, alpha, both].join(); if (!have.has(k)) { const m = doc.createMaterial(kind).setBaseColorFactor([...linear(rgb.map((x) => x / 255)), alpha]).setRoughnessFactor(rough).setMetallicFactor(metal).setDoubleSided(both); if (lib) m.setExtras({ lib }); if (alpha < 1) m.setAlphaMode('BLEND'); have.set(k, m); } return have.get(k); }; }
export function mesh(doc, name, part, off = [0, 0, 0]) {
  const buf = doc.getRoot().listBuffers()[0]; const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf); const m = doc.createMesh(name);
  for (const [mat, tris] of part.by) { const ids = new Map(); const pos = []; const nrm = []; const uv = []; const idx = []; const tex = Boolean(mat.getBaseColorTexture());
    for (const t of tris) for (const p of t) { const k = p.map((x, i) => (i < 3 ? x.toFixed(4) : i < 5 ? (tex ? x.toFixed(5) : '') : x.toFixed(2))).join(); let v = ids.get(k); if (v === undefined) { v = pos.length / 3; ids.set(k, v); pos.push(p[0] - off[0], p[1] - off[1], p[2] - off[2]); nrm.push(...unit([p[5], p[6], p[7]])); uv.push(p[3], p[4]); } idx.push(v); }
    const q = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nrm))).setIndices(acc('SCALAR', pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx))); if (tex) q.setAttribute('TEXCOORD_1', acc('VEC2', new Float32Array(uv))); m.addPrimitive(q); }
  return m;
}
