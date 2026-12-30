// F/A-18E 的造形工具：內插表、翼面、放樣、零件收集。只有 fa18e*.mjs 用。座標：公尺，機頭朝 −Z、右翼 +X、上 +Y。
import { shade } from '../lib/geom.mjs';
import { linear } from '../lib/mesh.mjs';

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a) => Math.hypot(...a);
export const unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); };
export const mix = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * t) : a + (b - a) * t);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
export const flipX = (p) => [-p[0], p[1], p[2]];

// 一串 [位置, 值] → 平滑曲線（單調三次內插，不會在兩點之間凸出去）
export function table(rows) {
  const x = rows.map((r) => r[0]); const y = rows.map((r) => r[1]); const n = x.length; const d = []; const m = [];
  for (let i = 0; i + 1 < n; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) m.push(d[i ? n - 2 : 0]);
    else if (d[i - 1] * d[i] <= 0) m.push(0);
    else { const [a, b] = [x[i] - x[i - 1], x[i + 1] - x[i]]; m.push((3 * (a + b)) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i])); }
  }
  return (v) => {
    if (v <= x[0]) return y[0]; if (v >= x[n - 1]) return y[n - 1];
    let i = 0; while (v > x[i + 1]) i++; const h = x[i + 1] - x[i]; const t = (v - x[i]) / h; const u = t * t; const w = u * t;
    return y[i] * (2 * w - 3 * u + 1) + h * m[i] * (w - 2 * u + t) + y[i + 1] * (3 * u - 2 * w) + h * m[i + 1] * (w - u);
  };
}

// 顏色（sRGB）、粗糙度、金屬度。skin 那一種另外掛貼圖
export const PAINTS = {
  skin: ['paint', [1, 1, 1], 0.62, 0], grey: ['paint', [0.55, 0.575, 0.595], 0.6, 0.05], dark: ['paint', [0.12, 0.125, 0.13], 0.6, 0.05], black: ['paint', [0.022, 0.023, 0.025], 0.6, 0.05], white: ['paint', [0.84, 0.845, 0.84], 0.6, 0.05],
  duct: ['paint', [0.72, 0.73, 0.73], 0.6, 0.05], panel: ['paint', [0.31, 0.325, 0.335], 0.6, 0.05], red: ['paint', [0.55, 0.07, 0.05], 0.6, 0.05], yellow: ['paint', [0.8, 0.62, 0.1], 0.6, 0.05], helmet: ['paint', [0.5, 0.52, 0.5], 0.6, 0.05],
  strut: ['metal', [0.8, 0.81, 0.82], 0.45, 0.3], chrome: ['metal', [0.75, 0.76, 0.78], 0.42, 0.8], steel: ['metal', [0.34, 0.33, 0.32], 0.42, 0.8], burnt: ['metal', [0.2, 0.18, 0.165], 0.42, 0.8], soot: ['metal', [0.045, 0.04, 0.038], 0.42, 0.8], zinc: ['metal', [0.47, 0.5, 0.3], 0.45, 0.3],
  bare: ['metal', [0.62, 0.63, 0.64], 0.45, 0.8], scorch: ['metal', [0.3, 0.275, 0.17], 0.45, 0.3], char: ['metal', [0.125, 0.105, 0.085], 0.45, 0.3], // 斷面的裸鋁與由淺到深的燒痕
  tire: ['rubber', [0.05, 0.05, 0.052], 0.9, 0], seal: ['rubber', [0.09, 0.09, 0.095], 0.9, 0], suit: ['canvas', [0.29, 0.32, 0.22], 0.9, 0], seat: ['canvas', [0.13, 0.135, 0.12], 0.9, 0], strap: ['canvas', [0.42, 0.4, 0.33], 0.9, 0],
  glass: ['glass', [0.44, 0.47, 0.47], 0.05, 0], visor: ['glass', [0.03, 0.03, 0.04], 0.08, 0], lens: ['glass', [0.08, 0.1, 0.12], 0.06, 0],
  lens2: ['glass', [0.3, 0.5, 0.42], 0.05, 0],
  navR: ['emissive', [0.9, 0.08, 0.06], 0.4, 0, 0.6], navG: ['emissive', [0.1, 0.85, 0.25], 0.4, 0, 0.6], navW: ['emissive', [0.95, 0.95, 0.9], 0.4, 0, 0.6], strip: ['emissive', [0.6, 0.72, 0.5], 0.6, 0, 0.22], screen: ['emissive', [0.04, 0.3, 0.12], 0.4, 0, 0.7], ember: ['emissive', [0.35, 0.09, 0.03], 0.7, 0, 0.35],
};

// 收集三角形：每種材質一堆；貼圖的面自己帶座標
export class Part {
  constructor() { this.m = new Map(); }
  of(mat) { if (!PAINTS[mat]) throw new Error(`沒有材質 ${mat}`); let s = this.m.get(mat); if (!s) this.m.set(mat, (s = { p: [], uv: [] })); return s; }
  tri(mat, a, b, c, ua = null, ub = null, uc = null) {
    if (len(cross(sub(b, a), sub(c, a))) < 1e-9) return this;
    const s = this.of(mat); s.p.push(...a, ...b, ...c); s.uv.push(...(ua || [0, 0]), ...(ub || [0, 0]), ...(uc || [0, 0])); return this;
  }
  quad(mat, a, b, c, d, U = []) { const [ua, ub, uc, ud] = U; return this.tri(mat, a, b, c, ua, ub, uc).tri(mat, a, c, d, ua, uc, ud); }
  // 另一份搬過來：f 換位置，flip 面要翻（鏡射時），g 換貼圖座標
  take(o, f = (p) => p, flip = false, g = (u) => u) {
    for (const [mat, s] of o.m) for (let i = 0; i < s.p.length / 9; i++) {
      const v = [0, 1, 2].map((k) => f(s.p.slice(i * 9 + k * 3, i * 9 + k * 3 + 3))); const u = [0, 1, 2].map((k) => g(s.uv.slice(i * 6 + k * 2, i * 6 + k * 2 + 2)));
      if (flip) this.tri(mat, v[0], v[2], v[1], u[0], u[2], u[1]); else this.tri(mat, v[0], v[1], v[2], ...u);
    } return this;
  }
  mirror(o, g) { return this.take(o, flipX, true, g); }
  get tris() { return [...this.m.values()].reduce((t, s) => t + s.p.length / 9, 0); }
  // 環接環：每環點數相同、由前往後排、從前面看逆時針。uv(i, j) 給貼圖座標；closed＝false 不接頭尾
  loft(mat, rings, { uv = null, closed = true, cap0 = false, cap1 = false, flip = false } = {}) {
    const n = rings[0].length; const N = closed ? n : n - 1;
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < N; j++) {
      const k = (j + 1) % n; const [a, b, c, d] = [rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]]; const U = uv ? [uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)] : [];
      if (flip) this.quad(mat, a, b, c, d, U); else this.quad(mat, d, c, b, a, uv ? [U[3], U[2], U[1], U[0]] : []);
    }
    const fan = (R, i, up) => { const c = R.reduce((t, p) => add(t, p), [0, 0, 0]).map((x) => x / R.length); const uc = uv ? uv(i, 0) : null; for (let j = 0; j < R.length; j++) { const [a, b] = [R[j], R[(j + 1) % R.length]]; if (up !== flip) this.tri(mat, c, a, b, uc, uc, uc); else this.tri(mat, c, b, a, uc, uc, uc); } };
    if (cap0) fan(rings[0], 0, true); if (cap1) fan(rings.at(-1), rings.length - 1, false); return this;
  }
  // 沿一條線的管子：每一點一個半徑
  tube(mat, pts, r, { seg = 10, cap = true } = {}) {
    const R = [].concat(r); const rings = []; let up = null;
    pts.forEach((p, i) => {
      const d = unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])); let u = up ? sub(up, d.map((x) => x * (up[0] * d[0] + up[1] * d[1] + up[2] * d[2]))) : cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d); u = unit(u); up = u; const v = cross(d, u); const q = R[Math.min(i, R.length - 1)];
      rings.push(Array.from({ length: seg }, (_, k) => { const t = (2 * Math.PI * k) / seg; return add(add(p, u, Math.cos(t) * q), v, Math.sin(t) * q); }));
    });
    return this.loft(mat, rings, { cap0: cap, cap1: cap, flip: true });
  }
  rod(mat, a, b, r, seg = 10) { return this.tube(mat, [a, b], r, { seg }); }
  // 方塊：中心、尺寸，可以轉（弧度，先 x 再 y 再 z）
  box(mat, c, size, rot = [0, 0, 0], taper = 0) {
    const [w, h, l] = size.map((x) => x / 2); const f = (x, y, z) => add(turn([x, y, z], rot), c); const k = 1 - taper;
    const P = [[-w, -h, -l], [w, -h, -l], [w, h, -l], [-w, h, -l], [-w, -h, l], [w, -h, l], [w, h, l], [-w, h, l]].map(([x, y, z]) => f(y > 0 ? x * k : x, y, y > 0 ? z * k : z));
    for (const [a, b, c2, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]) this.quad(mat, P[a], P[b], P[c2], P[d]); return this;
  }
  // 旋轉體：沿軸 [位置, 半徑] 一串，axis 是單位向量
  spin(mat, at, axis, prof, { seg = 20 } = {}) {
    const d = unit(axis); const u = unit(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d)); const v = cross(d, u);
    const rings = prof.map(([t, r]) => Array.from({ length: seg }, (_, k) => { const a = (2 * Math.PI * k) / seg; return add(add(add(at, d, t), u, Math.cos(a) * r), v, Math.sin(a) * r); })); return this.loft(mat, rings, { flip: true });
  }
  // 板：平面外形（世界座標一圈，凸的）往 n 方向長 t
  plate(mat, pts, n, t, uv = null) {
    const c = pts.reduce((s, p) => add(s, p), [0, 0, 0]).map((x) => x / pts.length); const nn = unit(n); let P = pts; let area = [0, 0, 0]; pts.forEach((p, i) => { area = add(area, cross(sub(p, c), sub(pts[(i + 1) % pts.length], c))); }); if (area[0] * nn[0] + area[1] * nn[1] + area[2] * nn[2] < 0) P = pts.slice().reverse();
    const T = P.map((p) => add(p, nn, t)); const u = (p) => (uv ? uv(p) : null); const ct = add(c, nn, t);
    P.forEach((p, i) => { const j = (i + 1) % P.length; this.tri(mat, ct, T[i], T[j], u(ct), u(T[i]), u(T[j])).tri(mat, c, P[j], p, u(c), u(P[j]), u(p)).quad(mat, p, P[j], T[j], T[i], [u(p), u(P[j]), u(T[j]), u(T[i])]); }); return this;
  }
}
export function turn([x, y, z], [a, b, c]) { let t; if (a) { t = y * Math.cos(a) - z * Math.sin(a); z = y * Math.sin(a) + z * Math.cos(a); y = t; } if (b) { t = x * Math.cos(b) + z * Math.sin(b); z = -x * Math.sin(b) + z * Math.cos(b); x = t; } if (c) { t = x * Math.cos(c) - y * Math.sin(c); y = x * Math.sin(c) + y * Math.cos(c); x = t; } return [x, y, z]; }
export function spinAbout(p, at, axis, a) { const k = unit(axis); const v = sub(p, at); const c = Math.cos(a); const d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2]; return add(at, add(add(v.map((x) => x * c), cross(k, v), Math.sin(a)), k, d * (1 - c))); }

// ---------- 翼面 ----------
const NACA = (f) => Math.max(0, (0.2969 * Math.sqrt(f) - 0.126 * f - 0.3516 * f ** 2 + 0.2843 * f ** 3 - 0.1036 * f ** 4) * 10); // 最厚處＝1
// 一片翼：span 是 [{ s, le, te, t }]（s 0～1；t 最厚幾公尺），n 是上面的方向
export class Wing {
  constructor(span, n) { this.span = span; this.n = unit(n); }
  at(s) { const S = this.span; let i = 0; while (i + 2 < S.length && s > S[i + 1].s) i++; const [a, b] = [S[i], S[i + 1]]; const t = (s - a.s) / (b.s - a.s); return { le: mix(a.le, b.le, t), te: mix(a.te, b.te, t), t: mix(a.t, b.t, t) }; }
  mid(s, f) { const q = this.at(s); return mix(q.le, q.te, f); }
  half(s, f) { return (this.at(s).t / 2) * Math.max(NACA(f), 0.05); }
  // 弦向 fa(s)～fb(s) 的一塊。round：那一頭做成半圓（繞轉軸），另一片就貼著它轉
  part(P, mat, ss, fa, fb, { chord = 8, roundA = false, roundB = false, uv = null, capA = true, capB = true, thin = 1 } = {}) {
    const F = (f, s) => (typeof f === 'function' ? f(s) : f);
    const rings = ss.map((s) => {
      const a = F(fa, s); const b = F(fb, s); const fs = range(0, 1, chord).map((t) => (a === 0 ? t ** 1.7 : t)).map((t) => a + (b - a) * t); const up = fs.map((f) => add(this.mid(s, f), this.n, this.half(s, f) * thin)); const dn = fs.map((f) => add(this.mid(s, f), this.n, -this.half(s, f) * thin)).reverse();
      const arc = (f, sign) => { const h = this.half(s, f) * thin; const c = this.mid(s, f); const d = unit(sub(this.at(s).te, this.at(s).le)); return [1, 2, 3, 4, 5].map((k) => { const q = (Math.PI * k) / 6; return add(add(c, this.n, Math.cos(q) * h * sign), d, Math.sin(q) * h * sign); }); };
      return [...up, ...(roundB ? arc(b, 1) : []), ...dn, ...(roundA ? arc(a, -1) : [])];
    });
    // 面朝外的方向看翼展往哪邊走
    const e = sub(this.mid(ss.at(-1), 0.5), this.mid(ss[0], 0.5)); const d = sub(this.at(ss[0]).te, this.at(ss[0]).le); const c = cross(d, this.n); const flip = c[0] * e[0] + c[1] * e[1] + c[2] * e[2] < 0;
    return P.loft(mat, rings, { uv: uv ? (i, j) => uv(rings[i][j % rings[i].length], j < rings[i].length / 2) : null, cap0: capA, cap1: capB, flip });
  }
}

// ---------- 收進模型檔 ----------
const buf = (d) => d.getRoot().listBuffers()[0] || d.createBuffer();
export const srgb = (c) => linear(c);
export function matOf(d, name, skin) {
  if (name === 'skin') return skin; const key = `fa18e-${name}`; const have = d.getRoot().listMaterials().find((m) => m.getExtras().from === key); if (have) return have;
  const [kind, c, rough, metal, glow] = PAINTS[name]; const m = d.createMaterial(kind).setBaseColorFactor([...linear(c), { glass: 0.2, lens2: 0.14 }[name] || 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setExtras({ from: key });
  if (glow) m.setEmissiveFactor(linear(c).map((x) => Math.min(1, x * glow))); if (name === 'glass' || name === 'lens2') m.setAlphaMode('BLEND').setDoubleSided(true); return m;
}
// Part → 網格。at：節點放在哪（可動件的轉軸），網格寫成相對座標。hard：幾度以上算硬邊
export function meshOfPart(d, name, part, { at = [0, 0, 0], skin = null, hard = 38 } = {}) {
  const mesh = d.createMesh(name); const acc = (type, a) => d.createAccessor().setType(type).setArray(a).setBuffer(buf(d));
  for (const [mat, s] of part.m) {
    if (!s.p.length) continue; const g = shade(s.p, hard); const pos = []; const nrm = []; const uv = []; const idx = []; const seen = new Map(); const tex = mat === 'skin';
    g.idx.forEach((v, i) => { const u = tex ? [s.uv[i * 2], s.uv[i * 2 + 1]] : null; const k = tex ? `${v}|${u[0].toFixed(5)}|${u[1].toFixed(5)}` : v; let q = seen.get(k); if (q === undefined) { q = pos.length / 3; seen.set(k, q); pos.push(g.pos[v * 3] - at[0], g.pos[v * 3 + 1] - at[1], g.pos[v * 3 + 2] - at[2]); nrm.push(g.nrm[v * 3], g.nrm[v * 3 + 1], g.nrm[v * 3 + 2]); if (tex) uv.push(...u); } idx.push(q); });
    const p = d.createPrimitive().setMaterial(matOf(d, mat, skin)).setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nrm))).setIndices(acc('SCALAR', pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
    if (tex) p.setAttribute('TEXCOORD_1', acc('VEC2', new Float32Array(uv))); mesh.addPrimitive(p);
  }
  return mesh;
}
