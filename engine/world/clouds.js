// 有破洞的雲層。一張由種子算出來的雲圖（一格 80 公尺、整片 41 公里、四邊接得起來），隨風整片漂；查詢和畫面讀同一張。
// 雲是平底的，頂跟著濃淡起伏。`holes` 個圓洞也由種子決定，跟著雲一起漂；時間表放的 `cloud-hole` 區另外照自己的路線走。
import { clamp, dice, smooth } from './num.js';
import { windAt } from './wind.js';

export const N = 512, CELL = 80, TILE = N * CELL;
/** 雲的濃淡從邊緣到最濃，要跨過雲圖多大的差距 */
export const SOFT = .3;
/** 最濃的地方，光走一公尺剩多少的對數（約 120 公尺就看不穿） */
export const THICK = .03;

/** @typedef {{ x: number, z: number, r: number }} Hole */
/** @typedef {{ map: Uint8Array, holes: Hole[], count: number, base: number, top: number, thr: number, dx: number, dz: number, ox: number, oz: number }} Field `ox` `oz` 現在漂到哪裡 */

/** 四邊接得起來的雲圖。每一格的值是名次，所以「大於 1−雲量」的剛好就是那麼多 @param {number} seed */
export function bake(seed) {
  const v = new Float32Array(N * N), roll = dice(seed, 'cloud');
  let amp = 1;
  for (let cells = 6; cells <= 192; cells *= 2, amp *= .56) {
    const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = roll();
    const ou = roll(), ow = roll(), cols = new Int32Array(N), nexts = new Int32Array(N), fr = new Float32Array(N);
    for (let i = 0; i < N; i++) { const u = i / N * cells + ou, a = Math.floor(u), t = u - a; cols[i] = a % cells; nexts[i] = (a + 1) % cells; fr[i] = t * t * (3 - 2 * t); }
    for (let j = 0; j < N; j++) {
      const w = j / N * cells + ow, a = Math.floor(w), t = w - a, q = t * t * (3 - 2 * t), r0 = a % cells * cells, r1 = (a + 1) % cells * cells;
      for (let i = 0; i < N; i++) { const p = fr[i], c = cols[i], d = nexts[i]; v[j * N + i] += amp * ((g[r0 + c] * (1 - p) + g[r0 + d] * p) * (1 - q) + (g[r1 + c] * (1 - p) + g[r1 + d] * p) * q); }
    }
  }
  // 換成名次：先分 4096 桶，累加起來
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < v.length; i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; }
  const B = 4096, bin = new Uint32Array(B), s = (B - 1) / (hi - lo), out = new Uint8Array(N * N);
  for (let i = 0; i < v.length; i++) bin[(v[i] - lo) * s | 0]++;
  for (let i = 0, n = 0; i < B; i++) { const c = bin[i]; bin[i] = n + c / 2; n += c; }
  for (let i = 0; i < v.length; i++) out[i] = Math.min(255, bin[(v[i] - lo) * s | 0] / v.length * 256);
  return out;
}

/** 一場最多幾個洞 */
export const HOLES = 16;
/** 洞開在離戰場中心不遠的地方，彼此盡量分開；半徑 800–1400 公尺 @param {number} seed @param {number} n @param {number} radiusKm @returns {Hole[]} */
export function punch(seed, n, radiusKm) {
  const roll = dice(seed, 'holes'), far = clamp(radiusKm * 300, 4000, 12000), out = /** @type {Hole[]} */ ([]);
  for (let i = 0; i < n; i++) {
    let best = null, gap = -1;
    for (let k = 0; k < 12; k++) {
      const a = roll() * 2 * Math.PI, d = far * Math.sqrt(roll()), r = 800 + 600 * roll(), h = { x: Math.sin(a) * d, z: Math.cos(a) * d, r };
      let g = Infinity; for (const o of out) g = Math.min(g, Math.hypot(o.x - h.x, o.z - h.z) - o.r - r);
      if (g > gap) { best = h; gap = g; } if (!out.length) break;
    }
    out.push(best ?? { x: 0, z: 0, r: 1000 });
  }
  return out;
}

/** 開場配一次。漂的方向與快慢看開場那一刻、雲那個高度的風，之後不變 @param {{ map: Uint8Array, seed: number, radiusKm: number, env: any }} o @returns {Field} */
export function makeClouds({ map, seed, radiusKm, env }) {
  const w = { x: 0, y: 0, z: 0 }; windAt(env.wind ?? [], env.cloud ? (env.cloud.baseM + env.cloud.topM) / 2 : 1500, w);
  return { map, holes: punch(seed, HOLES, radiusKm), count: 0, base: 0, top: 0, thr: 2, dx: w.x, dz: w.z, ox: 0, oz: 0 };
}
/** 換到這一刻：位置只看時間，雲量、雲底、雲頂只看環境，所以讀檔回來一定一樣 @param {Field} f @param {any} cloud @param {number} t 秒 */
export function setClouds(f, cloud, t) {
  f.ox = f.dx * t; f.oz = f.dz * t;
  if (!cloud || !(cloud.cover > 0)) { f.thr = 2; f.count = 0; f.base = f.top = 0; return; }
  f.base = cloud.baseM; f.top = cloud.topM; f.count = Math.min(f.holes.length, cloud.holes ?? 0);
  f.thr = 1 - cloud.cover - (SOFT + .05) * smooth(.9, 1, cloud.cover); // 雲量 1＝沒有縫
}

/** 雲圖那一格 0–1 @param {Uint8Array} map @param {number} x @param {number} z 雲圖自己的座標（公尺） */
function read(map, x, z) {
  const u = x / CELL, w = z / CELL, a = Math.floor(u), b = Math.floor(w), p = u - a, q = w - b, M = N - 1, i = a & M, k = (a + 1) & M, j = (b & M) * N, l = ((b + 1) & M) * N;
  return ((map[j + i] * (1 - p) + map[j + k] * p) * (1 - q) + (map[l + i] * (1 - p) + map[l + k] * p) * q) / 255;
}
/**
 * 這一點上面的雲多濃：0＝沒有，1＝最濃。高度另外算
 * @param {Field} f @param {readonly any[]} areas 會動的遮蔽區，只看 `cloud-hole` @param {number} x @param {number} z
 */
export function cloudAt(f, areas, x, z) {
  if (f.thr >= 1) return 0;
  let d = clamp((read(f.map, x - f.ox, z - f.oz) - f.thr) / SOFT, 0, 1); if (d <= 0) return 0;
  for (let i = 0; i < f.count; i++) { const h = f.holes[i], e = rim(x - f.ox - h.x, z - f.oz - h.z, h.r); if (e < 1) d *= e; }
  for (let i = 0; i < areas.length; i++) { const a = areas[i]; if (a.kind !== 'cloud-hole') continue; const e = rim(x - a.at[0], z - a.at[2], a.radiusM); if (e < 1) d *= e; }
  return d;
}
/** 洞的邊：外圈 15% 慢慢變濃，裡面完全沒有雲 @param {number} x @param {number} z @param {number} r */
function rim(x, z, r) { const d2 = x * x + z * z; return d2 >= r * r ? 1 : smooth(.85, 1, Math.sqrt(d2) / r); }
/** 那麼濃的地方，雲頂在底到頂之間的幾成 */
export const crown = (/** @type {number} */ d) => .35 + .65 * d;

/** 從 a 看到 b，雲讓光剩多少 0–1。a、b 的先後由呼叫的人排好 @param {Field} f @param {readonly any[]} areas @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export function through(f, areas, a, b) {
  if (f.thr >= 1) return 1;
  const dy = b[1] - a[1]; let t0 = 0, t1 = 1;
  if (Math.abs(dy) < 1e-6) { if (a[1] <= f.base || a[1] >= f.top) return 1; } else { const p = (f.base - a[1]) / dy, q = (f.top - a[1]) / dy; t0 = Math.max(0, Math.min(p, q)); t1 = Math.min(1, Math.max(p, q)); if (t1 <= t0) return 1; }
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) * (t1 - t0), n = clamp(Math.ceil(len / 90), 1, 160), ds = len / n, H = f.top - f.base;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (t1 - t0) * (i + .5) / n, d = cloudAt(f, areas, a[0] + dx * t, a[2] + dz * t);
    if (d > 0 && a[1] + dy * t < f.base + H * crown(d)) { sum += Math.min(1, d * 4) * ds; if (sum * THICK > 4) return 0; }
  }
  const s = Math.exp(-sum * THICK); return s < .02 ? 0 : s;
}
