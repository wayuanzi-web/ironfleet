// 方格與平面幾何。座標一律 [東, 北] 公尺；方格的第一列在最南邊，一列之內由西往東。
// 只用加減乘除與開根號（結果每台機器都一樣）；三角函數只用在一筆一次的旋轉。
'use strict';

function make(at, stepM, nx, ny) { return { at, stepM, nx, ny, v: new Float64Array(nx * ny) }; }
// 雙線性取值，超出範圍取邊上的
function sample(g, e, n) {
  const x = Math.min(Math.max((e - g.at[0]) / g.stepM, 0), g.nx - 1);
  const y = Math.min(Math.max((n - g.at[1]) / g.stepM, 0), g.ny - 1);
  const i = Math.min(Math.floor(x), g.nx - 2);
  const j = Math.min(Math.floor(y), g.ny - 2);
  const u = x - i;
  const w = y - j;
  const k = j * g.nx + i;
  return (g.v[k] * (1 - u) + g.v[k + 1] * u) * (1 - w) + (g.v[k + g.nx] * (1 - u) + g.v[k + g.nx + 1] * u) * w;
}
// 平滑取值（Catmull-Rom），高度檔的格子比成品粗時用，坡面才不會一折一折
function curve(g, e, n) {
  const x = Math.min(Math.max((e - g.at[0]) / g.stepM, 0), g.nx - 1); const y = Math.min(Math.max((n - g.at[1]) / g.stepM, 0), g.ny - 1);
  const i = Math.min(Math.floor(x), g.nx - 2); const j = Math.min(Math.floor(y), g.ny - 2);
  const w = (t) => [((2 - t) * t - 1) * t * 0.5, ((3 * t - 5) * t * t + 2) * 0.5, ((4 - 3 * t) * t + 1) * t * 0.5, (t - 1) * t * t * 0.5];
  const a = w(x - i); const b = w(y - j); const c = (v, m) => Math.min(m, Math.max(0, v));
  let s = 0;
  for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) s += g.v[c(j + q - 1, g.ny - 1) * g.nx + c(i + p - 1, g.nx - 1)] * a[p] * b[q];
  return s;
}
const inside = (g, e, n) => e >= g.at[0] && n >= g.at[1] && e <= g.at[0] + (g.nx - 1) * g.stepM && n <= g.at[1] + (g.ny - 1) * g.stepM;

// 每一格到最近一個「是」的格子有幾公尺（精確距離，不是近似）。全都不是就回傳無限大
function distance(yes, nx, ny, stepM) {
  const INF = 1e20;
  const d = new Float64Array(nx * ny);
  for (let i = 0; i < d.length; i++) d[i] = yes[i] ? 0 : INF;
  const long = Math.max(nx, ny);
  const f = new Float64Array(long);
  const hull = new Int32Array(long);
  const z = new Float64Array(long + 1);
  const pass = (off, step, count) => {
    for (let i = 0; i < count; i++) f[i] = d[off + i * step];
    let k = -1;
    for (let q = 0; q < count; q++) {
      if (f[q] >= INF) continue;
      let s = -INF;
      while (k >= 0) {
        const p = hull[k];
        s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p));
        if (s > z[k]) break;
        k--;
      }
      if (k < 0) s = -INF;
      hull[++k] = q; z[k] = s; z[k + 1] = INF;
    }
    if (k < 0) return;
    let at = 0;
    for (let q = 0; q < count; q++) { while (z[at + 1] < q && at < k) at++; const p = hull[at]; d[off + q * step] = (q - p) * (q - p) + f[p]; }
  };
  for (let i = 0; i < nx; i++) pass(i, nx, ny);
  for (let j = 0; j < ny; j++) pass(j * nx, 1, nx);
  for (let i = 0; i < d.length; i++) d[i] = d[i] >= INF ? Infinity : Math.sqrt(d[i]) * stepM;
  return d;
}

// 點到線段：[距離, 走到線段的幾成]
function toSegment(e, n, a, b) {
  const x = b[0] - a[0];
  const y = b[1] - a[1];
  const l = x * x + y * y;
  const t = l === 0 ? 0 : Math.min(1, Math.max(0, ((e - a[0]) * x + (n - a[1]) * y) / l));
  const p = e - a[0] - x * t;
  const q = n - a[1] - y * t;
  return [Math.sqrt(p * p + q * q), t];
}
// 點到折線：{ d 距離, i 第幾段, t 那一段走了幾成 }
function toLine(e, n, line) {
  let best = { d: Infinity, i: 0, t: 0 };
  for (let i = 0; i + 1 < line.length; i++) { const [d, t] = toSegment(e, n, line[i], line[i + 1]); if (d < best.d) best = { d, i, t }; }
  return best;
}
function inPoly(e, n, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i];
    const [p, q] = poly[j];
    if ((b > n) !== (q > n) && e < ((p - a) * (n - b)) / (q - b) + a) c = !c;
  }
  return c;
}
// 多邊形的有號距離：裡面是正的
function toPoly(e, n, poly) {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, toSegment(e, n, poly[j], poly[i])[0]);
  return inPoly(e, n, poly) ? d : -d;
}
function crosses(a, b, c, d) {
  const s = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0;
}
// 邊有沒有自己交叉
function selfCross(poly) {
  const m = poly.length;
  for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) if (!(i === 0 && j === m - 1) && crosses(poly[i], poly[i + 1], poly[j], poly[(j + 1) % m])) return true;
  return false;
}
function bounds(points, pad = 0) {
  const e = points.map((p) => p[0]);
  const n = points.map((p) => p[1]);
  return [Math.min(...e) - pad, Math.min(...n) - pad, Math.max(...e) + pad, Math.max(...n) + pad];
}
// 航向（度，0＝北、順時針）的單位向量 [東, 北]
const dir = (hdg) => [Math.sin((hdg * Math.PI) / 180), Math.cos((hdg * Math.PI) / 180)];
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
// 沿折線每隔幾公尺取一點，頭尾都有：[東, 北, 第三個數或 null]
function along(line, every) {
  const out = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const l = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
    const k = Math.max(1, Math.ceil(l / every));
    for (let q = 0; q < k; q++) out.push([0, 1, 2].map((c) => (a[c] === undefined || b[c] === undefined ? null : a[c] + ((b[c] - a[c]) * q) / k)));
  }
  const z = line[line.length - 1];
  out.push([z[0], z[1], z[2] ?? null]);
  return out;
}
// 自己的亂數：同一顆種子每次一樣
function seed(text) { let h = 2166136261; for (const c of Buffer.from(String(text))) h = Math.imul(h ^ c, 16777619) >>> 0; return h; }
function random(s) {
  let a = s >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
module.exports = { make, sample, curve, inside, distance, toSegment, toLine, inPoly, toPoly, crosses, selfCross, bounds, dir, smooth, along, seed, random };
