// 誰碰得到誰：把三角形分成「塊」，塊和塊之間距離在容許值內就算接在一起。懸空、斷開、可動件都靠這一份。
// 塊＝頂點相連的一片。穿過去也算碰到（桿子插進甲板，頂點離得遠，面是交叉的）。
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const at = (p, i) => [p[i], p[i + 1], p[i + 2]]; const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
function pointTri(p, a, b, c) { // 點到三角形的距離平方
  const ab = sub(b, a); const ac = sub(c, a); const ap = sub(p, a); const d1 = dot(ab, ap); const d2 = dot(ac, ap); const far = (q) => { const d = sub(p, q); return dot(d, d); }; const on = (o, d, t) => far([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]); if (d1 <= 0 && d2 <= 0) return far(a);
  const bp = sub(p, b); const d3 = dot(ab, bp); const d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return far(b); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return on(a, ab, d1 / (d1 - d3 || 1));
  const cp = sub(p, c); const d5 = dot(ab, cp); const d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return far(c); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return on(a, ac, d2 / (d2 - d6 || 1));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return on(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6 || 1)); const k = 1 / (va + vb + vc); const v = vb * k; const w = vc * k; return far([0, 1, 2].map((i) => a[i] + ab[i] * v + ac[i] * w));
}
function edgeEdge(p, q, r, s) { // 兩條線段的距離平方
  const d1 = sub(q, p); const d2 = sub(s, r); const w = sub(p, r); const a = dot(d1, d1); const e = dot(d2, d2); const f = dot(d2, w); const c = dot(d1, w); const b = dot(d1, d2); const den = a * e - b * b; let u = den > 1e-14 ? clamp((b * f - c * e) / den) : 0; let t = e > 1e-14 ? (b * u + f) / e : 0; if (t < 0) { t = 0; u = a > 1e-14 ? clamp(-c / a) : 0; } else if (t > 1) { t = 1; u = a > 1e-14 ? clamp((b - c) / a) : 0; }
  const d = [0, 1, 2].map((i) => w[i] + d1[i] * u - d2[i] * t); return dot(d, d);
}
function pierce(p, q, a, b, c) { // 線段穿過三角形：回傳在線段上的比例，沒穿過是 null
  const d = sub(q, p); const e1 = sub(b, a); const e2 = sub(c, a); const h = cross(d, e2); const det = dot(e1, h); if (Math.abs(det) < 1e-14) return null; const s = sub(p, a); const u = dot(s, h) / det; if (u < 0 || u > 1) return null; const g = cross(s, e1); const v = dot(d, g) / det; if (v < 0 || u + v > 1) return null; const t = dot(e2, g) / det; return t >= 0 && t <= 1 ? t : null;
}
const NEXT = [1, 2, 0];
export function crosses(p, i, q, j, hit = null) { // 兩個三角形有沒有交叉；hit＝收交叉點的清單
  const A = [0, 3, 6].map((k) => at(p, i + k)); const B = [0, 3, 6].map((k) => at(q, j + k)); let any = false; for (const [U, V] of [[A, B], [B, A]]) for (let k = 0; k < 3; k++) { const t = pierce(U[k], U[NEXT[k]], ...V); if (t === null) continue; any = true; if (!hit) return true; hit.push([0, 1, 2].map((x) => U[k][x] + (U[NEXT[k]][x] - U[k][x]) * t)); } return any;
}
export function triGap(p, i, q, j) { // 兩個三角形的距離（交叉＝0）
  if (crosses(p, i, q, j)) return 0; const A = [0, 3, 6].map((k) => at(p, i + k)); const B = [0, 3, 6].map((k) => at(q, j + k)); let m = Infinity; for (let k = 0; k < 3; k++) { m = Math.min(m, pointTri(A[k], ...B), pointTri(B[k], ...A)); for (let l = 0; l < 3; l++) m = Math.min(m, edgeEdge(A[k], A[NEXT[k]], B[l], B[NEXT[l]])); } return Math.sqrt(m);
}
// 三角形的包圍盒樹：找出盒子碰得到的三角形
export class Tree {
  constructor(p) { // p：每 9 個數字一個三角形
    this.p = p; const n = p.length / 9; this.ids = Uint32Array.from({ length: n }, (_, i) => i); this.lo = new Float64Array(n * 3); this.hi = new Float64Array(n * 3);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const [a, b, c] = [p[t * 9 + k], p[t * 9 + 3 + k], p[t * 9 + 6 + k]]; this.lo[t * 3 + k] = Math.min(a, b, c); this.hi[t * 3 + k] = Math.max(a, b, c); } this.nodes = []; if (n) this.split(0, n);
  }
  split(a, b) {
    const lo = [1e30, 1e30, 1e30]; const hi = [-1e30, -1e30, -1e30]; for (let i = a; i < b; i++) for (let k = 0; k < 3; k++) { const t = this.ids[i] * 3 + k; if (this.lo[t] < lo[k]) lo[k] = this.lo[t]; if (this.hi[t] > hi[k]) hi[k] = this.hi[t]; } const nd = { lo, hi, a, b, l: -1, r: -1 }; const id = this.nodes.push(nd) - 1;
    if (b - a > 8) { const d = [0, 1, 2].map((k) => hi[k] - lo[k]); const x = d.indexOf(Math.max(...d)); const m = (a + b) >> 1; this.ids.subarray(a, b).sort((s, t) => this.lo[s * 3 + x] + this.hi[s * 3 + x] - this.lo[t * 3 + x] - this.hi[t * 3 + x] || s - t); nd.l = this.split(a, m); nd.r = this.split(m, b); } return id;
  }
  near(lo, hi, pad, visit) { // visit 回傳 true 就停
    if (!this.nodes.length) return false; const st = [0]; while (st.length) { const n = this.nodes[st.pop()]; let out = false; for (let k = 0; k < 3; k++) if (n.lo[k] > hi[k] + pad || n.hi[k] < lo[k] - pad) { out = true; break; } if (out) continue; if (n.l >= 0) { st.push(n.l, n.r); continue; }
      for (let i = n.a; i < n.b; i++) { const t = this.ids[i]; let far = false; for (let k = 0; k < 3; k++) if (this.lo[t * 3 + k] > hi[k] + pad || this.hi[t * 3 + k] < lo[k] - pad) { far = true; break; } if (!far && visit(t)) return true; } } return false;
  }
  // 三角形湯 q 的第 j 個（單位：三角形）離這一棵最近幾公尺；超過 max 就回 max
  gap(q, j, max, skip = () => false) { const lo = [0, 1, 2].map((k) => Math.min(q[j * 9 + k], q[j * 9 + 3 + k], q[j * 9 + 6 + k])); const hi = [0, 1, 2].map((k) => Math.max(q[j * 9 + k], q[j * 9 + 3 + k], q[j * 9 + 6 + k])); let m = max; this.near(lo, hi, max, (t) => { if (!skip(t)) m = Math.min(m, triGap(q, j * 9, this.p, t * 9)); return m === 0; }); return m; }
}
export class Sets { constructor(n) { this.up = Int32Array.from({ length: n }, (_, i) => i); } top(i) { while (this.up[i] !== i) { this.up[i] = this.up[this.up[i]]; i = this.up[i]; } return i; } join(a, b) { const [x, y] = [this.top(a), this.top(b)]; if (x !== y) this.up[x] = y; return x !== y; } }
// 三角形 → 塊的編號（頂點取到 weld 公尺算同一點）；group 不同的三角形不會算成同一塊
export function lumpIds(p, { weld = 0.002, group = () => 0 } = {}) {
  const n = p.length / 9; const ids = new Map(); const S = new Sets(n); for (let t = 0; t < n; t++) { const g = group(t); for (let k = 0; k < 9; k += 3) { const i = t * 9 + k; const q = `${g}|${Math.round(p[i] / weld)},${Math.round(p[i + 1] / weld)},${Math.round(p[i + 2] / weld)}`; const o = ids.get(q); if (o === undefined) ids.set(q, t); else S.join(t, o); } }
  const no = new Map(); return Int32Array.from({ length: n }, (_, t) => { const a = S.top(t); if (!no.has(a)) no.set(a, no.size); return no.get(a); });
}
// 塊和塊的接觸：回傳 [a, b] 清單（a < b），距離 ≤ tol。quick＝已經連在一起的不再量，只求連通
export function contacts(p, lump, tol, { tree = new Tree(p), quick = false } = {}) {
  const n = p.length / 9; const seen = new Set(); const N = lump.reduce((m, x) => Math.max(m, x), -1) + 1; const S = new Sets(N); const out = [];
  for (let t = 0; t < n; t++) { const a = lump[t]; tree.near([0, 1, 2].map((k) => tree.lo[t * 3 + k]), [0, 1, 2].map((k) => tree.hi[t * 3 + k]), tol, (o) => { const b = lump[o]; if (b <= a) return false; const k = a * N + b; if (seen.has(k) || (quick && S.top(a) === S.top(b))) return false; if (triGap(p, t * 9, p, o * 9) <= tol) { seen.add(k); S.join(a, b); out.push([a, b]); } return false; }); } return out;
}
