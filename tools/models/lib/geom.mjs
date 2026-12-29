// 幾何工具：三角形湯、方塊、圓柱、放樣、硬邊法線、射線。座標：公尺、Y 朝上、面向 −Z、+X 是右舷。
// Soup：{ kind 材質名稱, lib 共用材質代號, p: [x,y,z …每三點一個三角形] }
export const soup = (kind, lib = null) => ({ kind, lib, p: [] });
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function tri(s, a, b, c) {
  const n = cross(sub(b, a), sub(c, a));
  if (len(n) > 1e-10) s.p.push(...a, ...b, ...c); // 退化的三角形不收
}
export const quad = (s, a, b, c, d) => { tri(s, a, b, c); tri(s, a, c, d); };

// 環接環：每個環點數相同、由外面看逆時針
export function loft(s, rings, { capStart = true, capEnd = true } = {}) {
  for (let i = 0; i + 1 < rings.length; i++) {
    const A = rings[i]; const B = rings[i + 1]; const n = A.length;
    for (let j = 0; j < n; j++) quad(s, A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]);
  }
  const fan = (ring, flip) => {
    const c = ring.reduce((t, p) => [t[0] + p[0], t[1] + p[1], t[2] + p[2]], [0, 0, 0]).map((x) => x / ring.length);
    for (let j = 0; j < ring.length; j++) { const a = ring[j]; const b = ring[(j + 1) % ring.length]; if (flip) tri(s, c, b, a); else tri(s, c, a, b); }
  };
  if (capStart) fan(rings[0], true);
  if (capEnd) fan(rings[rings.length - 1], false);
}
// 方塊：底部中心 at、尺寸 [寬, 高, 長]，taper 頂面縮多少
export function box(s, at, size, { taper = 0 } = {}) {
  const [x, y, z] = at; const [w, h, d] = size.map((v, i) => (i === 1 ? v : v / 2)); const k = 1 - taper;
  const ring = (yy, m) => [[x - w * m, yy, z + d * m], [x + w * m, yy, z + d * m], [x + w * m, yy, z - d * m], [x - w * m, yy, z - d * m]];
  loft(s, [ring(y, 1), ring(y + h, k)]);
}
export function cylinder(s, a, b, r0, { r1 = r0, seg = 12 } = {}) {
  const d = norm(sub(b, a)); const u = norm(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d)); const v = cross(d, u);
  const ring = (c, rad) => Array.from({ length: seg }, (_, i) => {
    const t = (2 * Math.PI * i) / seg; const cs = Math.cos(t) * rad; const sn = Math.sin(t) * rad;
    return [0, 1, 2].map((k) => c[k] + u[k] * cs + v[k] * sn);
  });
  loft(s, [ring(a, r0), ring(b, r1)]);
}
// 一份形狀清單 → 湯。零件與上層構造共用這幾種
export function shapes(list, out = new Map()) {
  for (const f of list) {
    const key = `${f.mat || 'paint'}|${f.lib || ''}`;
    if (!out.has(key)) out.set(key, soup(f.mat || 'paint', f.lib || null));
    const s = out.get(key);
    if (f.shape === 'box') box(s, f.at, f.size, f);
    else if (f.shape === 'cylinder') cylinder(s, f.from, f.to, f.r, { r1: f.r1 ?? f.r, seg: f.seg || 12 });
    else if (f.shape === 'deckhouse') { const R = [...f.pts, ...f.pts.map(([x, z]) => [-x, z]).reverse()].reverse(); loft(s, [f.y0, f.y1].map((y) => R.map(([x, z]) => [x, y, z]))); } // 右舷外形鏡射成一圈；軍艦樣板另外做有欄杆、舷窗的
    else throw new Error(`不認得的形狀 ${f.shape}`);
  }
  return out;
}
export function moved(s, at, yaw = 0) {
  const c = Math.cos(yaw); const n = Math.sin(yaw); const p = new Array(s.p.length);
  for (let i = 0; i < s.p.length; i += 3) {
    const x = s.p[i]; const z = s.p[i + 2];
    p[i] = x * c + z * n + at[0]; p[i + 1] = s.p[i + 1] + at[1]; p[i + 2] = -x * n + z * c + at[2];
  }
  return { ...s, p };
}

// 同一點上夾角小於 crease 的面共用法線；其餘是硬邊。回傳 { pos, nrm, idx }
export function shade(p, crease = 40) {
  const cos = Math.cos((crease * Math.PI) / 180); const nt = p.length / 9; const fn = new Array(nt); const at = new Map();
  const key = (i) => `${Math.round(p[i] * 1e4)},${Math.round(p[i + 1] * 1e4)},${Math.round(p[i + 2] * 1e4)}`;
  const keys = new Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const a = p.slice(t * 9, t * 9 + 3); const b = p.slice(t * 9 + 3, t * 9 + 6); const c = p.slice(t * 9 + 6, t * 9 + 9);
    fn[t] = cross(sub(b, a), sub(c, a)); fn[t].u = norm(fn[t]);
    for (let k = 0; k < 3; k++) { const q = key(t * 9 + k * 3); keys[t * 3 + k] = q; (at.get(q) || at.set(q, []).get(q)).push(t); }
  }
  const pos = []; const nrm = []; const idx = []; const seen = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const q = keys[t * 3 + k]; const n = [0, 0, 0];
    for (const o of at.get(q)) if (fn[o].u[0] * fn[t].u[0] + fn[o].u[1] * fn[t].u[1] + fn[o].u[2] * fn[t].u[2] >= cos) { n[0] += fn[o][0]; n[1] += fn[o][1]; n[2] += fn[o][2]; }
    const m = norm(n); const id = `${q}|${m.map((x) => Math.round(x * 500)).join(',')}`;
    let i = seen.get(id);
    if (i === undefined) { i = pos.length / 3; seen.set(id, i); pos.push(p[t * 9 + k * 3], p[t * 9 + k * 3 + 1], p[t * 9 + k * 3 + 2]); nrm.push(...m); }
    idx.push(i);
  }
  return { pos, nrm, idx };
}

// 射線：給接觸陰影用。中位數切開的包圍盒樹
export class Rays {
  constructor(p) {
    this.p = p; const n = p.length / 9; this.order = Uint32Array.from({ length: n }, (_, i) => i);
    this.c = new Float64Array(n * 3);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) this.c[t * 3 + k] = (p[t * 9 + k] + p[t * 9 + 3 + k] + p[t * 9 + 6 + k]) / 3;
    this.nodes = []; if (n) this.root = this.split(0, n);
  }
  split(a, b) {
    const lo = [1e30, 1e30, 1e30]; const hi = [-1e30, -1e30, -1e30];
    for (let i = a; i < b; i++) for (let v = 0; v < 9; v++) { const x = this.p[this.order[i] * 9 + v]; const k = v % 3; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
    const node = { lo, hi, a, b, l: -1, r: -1 }; const id = this.nodes.push(node) - 1;
    if (b - a > 6) {
      const d = [0, 1, 2].map((k) => hi[k] - lo[k]); const ax = d.indexOf(Math.max(...d)); const c = this.c;
      this.order.subarray(a, b).sort((x, y) => c[x * 3 + ax] - c[y * 3 + ax] || x - y);
      const m = (a + b) >> 1; node.l = this.split(a, m); node.r = this.split(m, b);
    }
    return id;
  }
  hit(o, d, max) {
    if (this.root === undefined) return false;
    const st = [this.root]; const p = this.p;
    while (st.length) {
      const nd = this.nodes[st.pop()]; let t0 = 0; let t1 = max; let miss = false;
      for (let k = 0; k < 3 && !miss; k++) {
        const inv = 1 / (d[k] || 1e-12); let a = (nd.lo[k] - o[k]) * inv; let b = (nd.hi[k] - o[k]) * inv; if (a > b) [a, b] = [b, a];
        if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) miss = true;
      }
      if (miss) continue;
      if (nd.l >= 0) { st.push(nd.l, nd.r); continue; }
      for (let i = nd.a; i < nd.b; i++) {
        const q = this.order[i] * 9; const a = [p[q], p[q + 1], p[q + 2]];
        const e1 = [p[q + 3] - a[0], p[q + 4] - a[1], p[q + 5] - a[2]]; const e2 = [p[q + 6] - a[0], p[q + 7] - a[1], p[q + 8] - a[2]];
        const h = cross(d, e2); const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
        const s = sub(o, a); const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
        const g = cross(s, e1); const v = (d[0] * g[0] + d[1] * g[1] + d[2] * g[2]) / det; if (v < 0 || u + v > 1) continue;
        const t = (e2[0] * g[0] + e2[1] * g[1] + e2[2] * g[2]) / det; if (t > 1e-4 && t < max) return true;
      }
    }
    return false;
  }
}

// 封閉：每條邊剛好兩個面、方向相反。容許同位置的點分開存。回傳破邊數
export function openEdges(p, weld = 1e-3) {
  const k = 1 / weld; const id = (i) => `${Math.round(p[i] * k)},${Math.round(p[i + 1] * k)},${Math.round(p[i + 2] * k)}`; const e = new Map();
  for (let i = 0; i < p.length; i += 9) {
    const v = [id(i), id(i + 3), id(i + 6)]; if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    for (let j = 0; j < 3; j++) { const a = v[j]; const b = v[(j + 1) % 3]; const [q, s] = a < b ? [`${a}|${b}`, 1] : [`${b}|${a}`, -1]; e.set(q, (e.get(q) || 0) + s); }
  }
  return [...e.values()].filter((v) => v !== 0).length;
}
export function volume(p) {
  let v = 0;
  for (let i = 0; i < p.length; i += 9) v += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  return v / 6;
}
