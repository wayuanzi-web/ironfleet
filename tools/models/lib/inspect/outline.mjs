// 側影：把三角形投影成一張黑白圖，比重疊、比地標。遠距層和最細那一層比、模型和線圖描的外形比，用同一套。
export class Mask {
  constructor(lo, hi, cell) { this.lo = lo; this.cell = cell; this.w = Math.max(1, Math.ceil((hi[0] - lo[0]) / cell)) + 2; this.h = Math.max(1, Math.ceil((hi[1] - lo[1]) / cell)) + 2; this.d = new Uint8Array(this.w * this.h); }
  u(z) { return (z - this.lo[0]) / this.cell + 1; } v(y) { return (y - this.lo[1]) / this.cell + 1; } z(u) { return this.lo[0] + (u - 1) * this.cell; } y(v) { return this.lo[1] + (v - 1) * this.cell; }
  // 多邊形（一圈 [z, y]）填滿：每一列找交點，奇偶填。三角形也走這裡
  fill(ring) {
    const P = ring.map(([z, y]) => [this.u(z), this.v(y)]); let a = Infinity; let b = -Infinity; for (const [, y] of P) { a = Math.min(a, y); b = Math.max(b, y); }
    for (let r = Math.max(0, Math.floor(a)); r <= Math.min(this.h - 1, Math.ceil(b)); r++) { const y = r + 0.5; const x = []; for (let i = 0; i < P.length; i++) { const [p, q] = [P[i], P[(i + 1) % P.length]]; if ((p[1] <= y) !== (q[1] <= y)) x.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); } x.sort((m, n) => m - n); for (let i = 0; i + 1 < x.length; i += 2) for (let c = Math.max(0, Math.round(x[i])); c < Math.min(this.w, Math.round(x[i + 1])); c++) this.d[r * this.w + c] = 1; } return this;
  }
  soup(p) { for (let i = 0; i < p.length; i += 9) this.fill([[p[i + 2], p[i + 1]], [p[i + 5], p[i + 4]], [p[i + 8], p[i + 7]]]); return this; }
  same() { const m = Object.create(Mask.prototype); Object.assign(m, this, { d: new Uint8Array(this.d.length) }); return m; }
  // 先縮再脹：比 2n+1 格細的東西（天線、索具、旗桿）不見
  open(n) { if (n < 1) return this; const pass = (src, dx, dy, want) => { const o = new Uint8Array(src.length); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { let hit = false; for (let k = -n; k <= n && !hit; k++) { const [i, j] = [x + dx * k, y + dy * k]; const v = i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : src[j * this.w + i]; hit = v === want; } o[y * this.w + x] = hit ? want : 1 - want; } return o; }; const m = this.same(); m.d = pass(pass(pass(pass(this.d, 1, 0, 0), 0, 1, 0), 1, 0, 1), 0, 1, 1); return m; }
}
export function overlap(a, b, { above = -Infinity } = {}) { let i = 0; let u = 0; for (let r = 0; r < a.h; r++) if (a.y(r + 0.5) >= above) for (let c = 0; c < a.w; c++) { const k = r * a.w + c; if (a.d[k] || b.d[k]) u++; if (a.d[k] && b.d[k]) i++; } return u ? i / u : 1; }
const edges = (m) => { const out = []; for (let r = 0; r < m.h; r++) for (let c = 0; c < m.w; c++) { const k = r * m.w + c; if (m.d[k] && (!c || !r || c === m.w - 1 || r === m.h - 1 || !m.d[k - 1] || !m.d[k + 1] || !m.d[k - m.w] || !m.d[k + m.w])) out.push([c, r]); } return out; };
// 兩條輪廓平均差幾公尺（兩個方向都量，取平均）
export function contourGap(a, b) {
  const far = (m) => { const D = new Float32Array(m.w * m.h).fill(1e9); for (const [c, r] of edges(m)) D[r * m.w + c] = 0; const go = (y0, y1, s) => { for (let r = y0; r !== y1; r += s) for (let c = s > 0 ? 0 : m.w - 1; c >= 0 && c < m.w; c += s) { const k = r * m.w + c; for (const [dx, dy, w] of [[-s, 0, 1], [0, -s, 1], [-s, -s, Math.SQRT2], [s, -s, Math.SQRT2]]) { const [x, y] = [c + dx, r + dy]; if (x >= 0 && y >= 0 && x < m.w && y < m.h) D[k] = Math.min(D[k], D[y * m.w + x] + w); } } }; go(0, m.h, 1); go(m.h - 1, -1, -1); return D; };
  const one = (m, D) => { const e = edges(m); return e.length ? e.reduce((t, [c, r]) => t + D[r * m.w + c], 0) / e.length : 1e9; }; return ((one(a, far(b)) + one(b, far(a))) / 2) * a.cell;
}
// 地標：end 最前／最後（在 y 的範圍裡）、top 最高（在 z 的範圍裡）、edge 從前面或後面數第一個碰到的（在高度 y、z 的範圍裡）
export function measure(m, k) {
  const at = (c, r) => m.d[r * m.w + c]; const col = (z) => Math.min(m.w - 1, Math.max(0, Math.floor(m.u(z)))); const row = (y) => Math.min(m.h - 1, Math.max(0, Math.floor(m.v(y))));
  if (k.end) { const y = [].concat(k.y); const [a, b] = [row(y[0]), row(y.at(-1))]; const bow = k.end === 'bow'; for (let i = 0; i < m.w; i++) { const c = bow ? i : m.w - 1 - i; for (let r = a; r <= b; r++) if (at(c, r)) return m.z(bow ? c : c + 1); } return null; }
  if (k.top) { for (let r = m.h - 1; r >= 0; r--) for (let c = col(k.top[0]); c <= col(k.top[1]); c++) if (at(c, r)) return m.y(r + 1); return null; }
  if (k.edge) { const r = row(k.y); const [a, b] = [col(k.z[0]), col(k.z[1])]; const fore = k.edge === 'fore'; for (let i = 0; i <= b - a; i++) { const c = fore ? a + i : b - i; if (at(c, r)) return m.z(fore ? c : c + 1); } return null; } return null;
}
