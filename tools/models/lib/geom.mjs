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
// 任意平面外形 [x, z] 切成三角形（可以凹進去）：回傳頂點編號，三點照 (z, x) 平面的右手方向，朝下
const area2 = (R) => R.reduce((t, [x, z], i) => { const [u, w] = R[(i + 1) % R.length]; return t + x * w - u * z; }, 0);
export function earclip(R) {
  const turn = (a, b, c) => (R[b][0] - R[a][0]) * (R[c][1] - R[a][1]) - (R[b][1] - R[a][1]) * (R[c][0] - R[a][0]); const left = R.map((_, i) => i); const sg = Math.sign(area2(R)) || 1; const out = [];
  while (left.length > 3) {
    const n = left.length; const at = left.findIndex((b, i) => { const a = left[(i + n - 1) % n]; const c = left[(i + 1) % n]; return turn(a, b, c) * sg > 1e-12 && !left.some((p) => p !== a && p !== b && p !== c && turn(a, b, p) * sg >= -1e-12 && turn(b, c, p) * sg >= -1e-12 && turn(c, a, p) * sg >= -1e-12); });
    const i = at < 0 ? left.findIndex((b, k) => Math.abs(turn(left[(k + n - 1) % n], b, left[(k + 1) % n])) <= 1e-12) : at; if (i < 0) throw new Error('外形自己交叉了，切不成三角形'); out.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]]); left.splice(i, 1);
  }
  out.push(left); return sg > 0 ? out : out.map(([a, b, c]) => [c, b, a]);
}
// 外形的角倒成圓弧：半徑 r，每個角 seg 段；邊不夠長就縮小半徑。open＝折線，兩端不倒
export function rounded(pts, r, seg = 6, open = false) {
  const n = pts.length; const cut = (i) => { const [a, b, c] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n]]; const u = [a[0] - b[0], a[1] - b[1]]; const v = [c[0] - b[0], c[1] - b[1]]; const lu = Math.hypot(...u); const lv = Math.hypot(...v); const half = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (lu * lv)))) / 2; return { b, u: u.map((x) => x / lu), v: v.map((x) => x / lv), lu, lv, half }; };
  return pts.flatMap((p, i) => {
    if (open && (i === 0 || i === n - 1)) return [p]; const { b, u, v, lu, lv, half } = cut(i); if (half > Math.PI / 2 - 1e-3 || half < 1e-3) return [p]; const d = Math.min(r / Math.tan(half), lu / 2, lv / 2); const R = d * Math.tan(half);
    const m = [u[0] + v[0], u[1] + v[1]]; const lm = Math.hypot(...m); const c = [0, 1].map((k) => b[k] + (m[k] / lm) * (R / Math.sin(half))); const a0 = Math.atan2(b[1] + u[1] * d - c[1], b[0] + u[0] * d - c[0]); let da = Math.atan2(b[1] + v[1] * d - c[1], b[0] + v[0] * d - c[0]) - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    return Array.from({ length: seg + 1 }, (_, k) => [c[0] + Math.cos(a0 + (da * k) / seg) * R, c[1] + Math.sin(a0 + (da * k) / seg) * R]);
  }).filter(([x, z], i, a) => { const [u, w] = a[(i + a.length - 1) % a.length]; return (open && i === 0) || Math.hypot(x - u, z - w) > 1e-6; });
}
// 柱：外形往上拉。top 頂面另一個外形、shift 頂面平移 [x, z]、tops 每一點各自的頂高（斜頂）
const prismRing = (f) => { const R = f.round ? rounded(f.pts, f.round, f.seg) : f.pts; const T = (f.top ? (f.round ? rounded(f.top, f.topRound ?? f.round, f.seg) : f.top) : R).map(([x, z]) => [x + (f.shift?.[0] || 0), z + (f.shift?.[1] || 0)]); if (T.length !== R.length) throw new Error(`${f.id || '柱'} 倒圓以後上下兩個外形的點數不同（${R.length}、${T.length}）：改用一樣形狀的外形，或自己把圓弧的點寫出來`); return [R, T]; };
export function prism(s, f) {
  let [R, T] = prismRing(f); let H = R.map((_, i) => f.tops?.[i] ?? f.y1); if (area2(R) > 0) [R, T, H] = [R, T, H].map((x) => x.slice().reverse()); const n = R.length;
  const lo = R.map(([x, z]) => [x, f.y0, z]); const hi = T.map(([x, z], i) => [x, H[i], z]); for (let i = 0; i < n; i++) { const j = (i + 1) % n; quad(s, lo[i], lo[j], hi[j], hi[i]); }
  for (const [a, b, c] of earclip(R)) tri(s, lo[a], lo[b], lo[c]); for (const [a, b, c] of earclip(T)) tri(s, hi[c], hi[b], hi[a]);
}
// 放樣：一圈一圈的斷面沿長度接起來（機翼、尾翼、浮筒、機身）。每一圈是 [x, y, z] 的點，點數相同、同一個方向繞、從同一個位置起頭；頭尾可以只寫一點，收成尖的。mirror＝左右各一份
const turnOf = (R) => R.reduce((t, a, i) => { const b = R[(i + 1) % R.length]; return cross(a, b).map((v, k) => t[k] + v); }, [0, 0, 0]);
const twice = (p) => { let v = 0; for (let i = 0; i < p.length; i += 9) { const c = cross(p.slice(i + 3, i + 6), p.slice(i + 6, i + 9)); v += p[i] * c[0] + p[i + 1] * c[1] + p[i + 2] * c[2]; } return v; }; // 體積的六倍，正＝面朝外
export function rings(s, f) {
  const name = f.id || '放樣'; const n = Math.max(...f.rings.map((R) => R.length)); const full = f.rings.map((R) => (R.length === 1 ? Array.from({ length: n }, () => R[0]) : R)); const turns = f.rings.map((R) => (R.length > 1 ? turnOf(R) : null)); let was = null;
  for (const [i, t] of turns.entries()) { if (!t) continue; if (len(t) < 1e-9) throw new Error(`${name} 第 ${i + 1} 圈沒有面積`); if (was && was[0] * t[0] + was[1] * t[1] + was[2] * t[2] <= 0) throw new Error(`${name} 第 ${i + 1} 圈繞的方向和前一圈相反`); was = t; }
  const out = soup(s.kind, s.lib); loft(out, full, { capStart: false, capEnd: false });
  for (const [i, back] of [[0, true], [full.length - 1, false]]) { const t = turns[i]; if (!t) continue; const a = t.map(Math.abs); const k = a.indexOf(Math.max(...a)); const [u, v] = [(k + 1) % 3, (k + 2) % 3]; const R = full[i]; const same = t[k] > 0 !== back; // 蓋子：投影到最正的那一面再切，凹的也行。earclip 給的方向固定，照這一圈繞的方向翻
    for (const [p, q, w] of earclip(R.map((o) => [o[u], o[v]]))) if (same) tri(out, R[p], R[q], R[w]); else tri(out, R[w], R[q], R[p]); }
  const vol = twice(out.p); const put = (p, flip) => { for (let i = 0; i < p.length; i += 9) { const [a, b, c] = [0, 3, 6].map((k) => [p[i + k], p[i + k + 1], p[i + k + 2]]); if (flip) tri(s, a, c, b); else tri(s, a, b, c); } };
  put(out.p, vol < 0); if (f.mirror) put(out.p.map((v, i) => (i % 3 ? v : -v)), vol >= 0);
}
// 板牆：沿折線立一道厚 t 的板（防波板、擋板、圍欄）。closed 圍成一圈；厚度往兩側各一半
export function wall(s, f) {
  const R = f.round ? rounded(f.pts, f.round, f.seg, !f.closed) : f.pts; const n = R.length; const h = f.t / 2; const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]]; const l = Math.hypot(...d); return [d[0] / l, d[1] / l]; };
  const off = R.map((p, i) => { const a = f.closed || i > 0 ? dir(R[(i + n - 1) % n], p) : null; const b = f.closed || i < n - 1 ? dir(p, R[(i + 1) % n]) : null; const u = a || b; const v = b || a; const m = [-(u[1] + v[1]), u[0] + v[0]]; const l = Math.hypot(...m); const k = Math.max(0.35, l / 2); return l < 1e-6 ? [-u[1] * h, u[0] * h] : [(m[0] / l) * (h / k), (m[1] / l) * (h / k)]; });
  const [dx, dz] = f.shift || [0, 0]; const ring = R.map(([x, z], i) => { const [ox, oz] = off[i]; const y1 = f.tops?.[i] ?? f.y1; return [[x + ox, f.y0, z + oz], [x - ox, f.y0, z - oz], [x - ox + dx, y1, z - oz + dz], [x + ox + dx, y1, z + oz + dz]]; });
  if (f.closed) ring.push(ring[0]); loft(s, ring, { capStart: !f.closed, capEnd: !f.closed });
}
// 方塊擺斜：繞自己的 at 先側傾（roll，正＝右舷往上）、再仰俯（pitch，正＝艦艏端往上）、再轉向（yaw，正＝往左）
function tilt(s, from, at, { yaw = 0, pitch = 0, roll = 0 }) {
  if (!yaw && !pitch && !roll) return; const [cy, sy, cp, sp, cr, sr] = [yaw, pitch, roll].flatMap((a) => [Math.cos(a), Math.sin(a)]);
  for (let i = from; i < s.p.length; i += 3) { let [x, y, z] = [0, 1, 2].map((k) => s.p[i + k] - at[k]); [x, y] = [x * cr - y * sr, x * sr + y * cr]; [y, z] = [y * cp - z * sp, y * sp + z * cp]; [x, z] = [x * cy + z * sy, -x * sy + z * cy]; s.p[i] = x + at[0]; s.p[i + 1] = y + at[1]; s.p[i + 2] = z + at[2]; }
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
    if (f.shape === 'box') { const from = s.p.length; box(s, f.at, f.size, f); tilt(s, from, f.at, f); }
    else if (f.shape === 'prism') prism(s, f);
    else if (f.shape === 'wall') wall(s, f);
    else if (f.shape === 'loft') rings(s, f);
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
