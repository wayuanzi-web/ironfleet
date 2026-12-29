// 海浪：高度與水圈。常數搬自經典版（來源記在 docs/from-classic/sources/09-world.md），查詢和畫面的著色器都從這一份產生，兩邊才會一樣高。
import { table } from './num.js';

const G = 9.81;
/** 四列波。`d` 是方向與疏密（東、南），乘 `k` 才是每公尺幾弧度；`w` 每秒幾弧度；`a` 公尺。`k` 剛好讓整片海每 2048 公尺重複一次 */
export const SWELL = Object.freeze({ k: .00306796, tile: 2048, d: [[26, 9], [33, 28], [64, -12], [60, 88]], w: [.910, 1.141, 1.400, 1.790], ph: [0, 1.7, 4.1, 2.3], a: [.52, .35, .21, .125] });
/** 經典版把波峰放在 0，平均水面在它下面這麼多（倍率 1 時） */
export const BELOW = SWELL.a.reduce((s, a) => s + a, 0);

/** 經典版的浪高：波峰剛好碰到 0，其他都是負的 @param {number} x @param {number} z @param {number} t 秒 @param {number} f 倍率 */
export function swell(x, z, t, f) {
  const { k, d, w, ph, a } = SWELL; let h = 0;
  for (let i = 0; i < 4; i++) h += a[i] * (Math.sin((x * d[i][0] + z * d[i][1]) * k - t * w[i] + ph[i]) - 1);
  return h * f;
}
/** 對平均水面的浪高：`World.wave` 與畫面用的都是這一個 @param {number} x @param {number} z @param {number} t @param {number} f */
export function lift(x, z, t, f) {
  const { k, d, w, ph, a } = SWELL; let h = 0;
  for (let i = 0; i < 4; i++) h += a[i] * Math.sin((x * d[i][0] + z * d[i][1]) * k - t * w[i] + ph[i]);
  return h * f;
}
/** 海況 0–6 → 倍率。海況 4 就是經典版那片海（有義波高約 1.9 公尺），其他照各級海況的有義波高換算；時間表漸變時會是小數 */
const SCALE = [[0, .03], [1, .06], [2, .16], [3, .46], [4, 1], [5, 1.7], [6, 2.6]];
export const scaleOf = (/** @type {number} */ sea) => table(SCALE, sea);

// ════════ 水圈：爆炸、入水、沉沒推出去的一圈圈波 ════════
/** @typedef {{ t: number, x: number, z: number, amp: number, R: number, k: number, cp: number, cg: number, tau: number }} Ring `t` 是開始的秒數 */
export const RINGS_MAX = 40;
/** 加一圈；滿了丟掉最舊的 @param {Ring[]} list @param {{ t: number, x: number, z: number, amp: number, R: number, lam?: number, tau?: number }} o */
export function addRing(list, o) {
  const lam = o.lam || Math.max(14, 3.4 * o.R), k = 2 * Math.PI / lam, cp = Math.sqrt(G / k);
  if (list.length >= RINGS_MAX) list.shift();
  list.push({ t: o.t, x: o.x, z: o.z, amp: o.amp, R: o.R, k, cp, cg: cp * .5, tau: o.tau || Math.max(8, lam * .3) });
}
/** 全部水圈在這一點加起來多高 @param {readonly Ring[]} list @param {number} x @param {number} z @param {number} t */
export function rings(list, x, z, t) {
  let h = 0;
  for (let i = 0; i < list.length; i++) {
    const r = list[i], T = t - r.t; if (T <= 0 || T > r.tau * 4) continue;
    const dx = x - r.x, dz = z - r.z, d = Math.sqrt(dx * dx + dz * dz), s = r.R + .35 * r.cg * T, u = (d - r.cg * T) / s;
    if (u * u > 9) continue;
    h += r.amp * Math.sqrt(r.R / (r.R + d)) * Math.exp(-u * u) * Math.cos(r.k * (d - r.cp * T)) * Math.exp(-T / r.tau) * Math.min(1, T * 1.5);
  }
  return h;
}

// ════════ 靠岸的浪會變小 ════════
/** 水多深浪才是整個高度（公尺） */
export const FULL = 8;
/** 水深 → 0–255 */
export const calm = (/** @type {number} */ depth) => { const t = depth <= 0 ? 0 : depth >= FULL ? 1 : depth / FULL; return Math.round(255 * t * t * (3 - 2 * t)); };
/** 一張方格，一格一個 0–255；查詢與著色器讀同一張，用同一個內插 @typedef {{ n: number, half: number, step: number, v: Uint8Array }} Shoal */
/** @param {Shoal | null} s 沒有地形是 null，全部當開闊海 @param {number} x @param {number} z */
export function shoalAt(s, x, z) {
  if (!s) return 1;
  const top = s.n - 1, u = Math.min(Math.max((x + s.half) / s.step, 0), top), w = Math.min(Math.max((z + s.half) / s.step, 0), top);
  const i = Math.min(Math.floor(u), top - 1), j = Math.min(Math.floor(w), top - 1), p = u - i, q = w - j, k = j * s.n + i;
  return ((s.v[k] * (1 - p) + s.v[k + 1] * p) * (1 - q) + (s.v[k + s.n] * (1 - p) + s.v[k + s.n + 1] * p) * q) / 255;
}
