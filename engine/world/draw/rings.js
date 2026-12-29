// 地面挑格子：四圈、三種看法、鏡頭看不看得到。純計算，不碰顯示卡，所以測得到。圈界的數字讀上限檔的 `view.sceneRings`，這裡不另寫一份。
// 地面切成方格，每一格都是 32×32 個小方塊；離鏡頭越遠，小方塊越大，每退一層大一倍。
import { clamp } from '../num.js';
/** @typedef {import('../terrain.js').Ground} Ground */
/** `sceneRings` 那一塊 @typedef {{ looks: Record<'ground' | 'pass' | 'high', { belowM: number | null, stepM: number, tris: number[], draws: number[] }>, outM: { near: number[], mid: number, far: number }, back: number, autoStart: number, nearLoad: { tileM: number, aheadSec: number, releaseM: number } }} Rings */
/** @typedef {'ground' | 'pass' | 'high'} Look */
/** @typedef {'near' | 'mid' | 'far' | 'outline'} Ring */

/** 一格幾個小方塊；第 k 層的小方塊邊長 2 的 k 次方公尺，最粗 512 */
export const CELLS = 32, LEVELS = 10, ROOT = CELLS * 512;
/** 一格幾個三角形：面，加四邊的裙邊 */
export const TILE_TRIS = CELLS * CELLS * 2 + CELLS * 8;
/** 高過這裡，離地的高度才開始算進遠近；以下只看水平距離，不然從三公里高往下看全是最粗的 */
const LIFT = 3000;
/** 圈界變了，幾秒滑過去 */
const EASE = .8;
/** 鏡頭背後的先準備到這個比例的距離就好：轉過去時，這之外的本來就快變成粗一層的樣子，補上看不出來；省下的位子給眼前的 */
const BEHIND = .75;
export const RINGS = /** @type {Ring[]} */ (['near', 'mid', 'far', 'outline']);
export const ringOf = (/** @type {number} */ level) => level <= 2 ? 0 : level <= 4 ? 1 : level <= 6 ? 2 : 3;
const TIER = /** @type {Record<string, number>} */ ({ low: 0, standard: 1, fine: 2, auto: 1, unlimited: 2 });
/** 這個畫質是上限檔三個數裡的第幾個 @param {string} tier */
export const tierAt = tier => TIER[tier] ?? 1;

/** 離地多高 → 哪一種看法；往回換要多退一成五，才不會在邊界來回跳 @param {Rings} o @param {number} up @param {Look | null} was @returns {Look} */
export function lookOf(o, up, was) {
  const g = /** @type {number} */ (o.looks.ground.belowM), p = /** @type {number} */ (o.looks.pass.belowM);
  if (was !== 'ground' && was !== null && up > g / o.back && up < g) return 'pass';
  if (was === 'high' && up > p / o.back && up < p) return 'high';
  return up < g ? 'ground' : up < p ? 'pass' : 'high';
}
/**
 * 每一層用到離鏡頭多遠；0＝這一層不用。第 0 層（1 公尺）只給有彈坑的格子
 * @param {Rings} o @param {string} tier @param {Look} look @param {{ near?: number, finest?: boolean }} [give] `near`＝近圈縮成幾成；`finest: false`＝最細的那一份給了別人，近圈退成中圈
 */
export function reach(o, tier, look, { near = 1, finest = true } = {}) {
  const push = tier === 'auto' || tier === 'unlimited' ? o.autoStart : 1, n = o.outM.near[tierAt(tier)] * push * near, m = o.outM.mid * push, f = o.outM.far * push, least = Math.max(o.looks[look].stepM, finest ? 1 : 8);
  return [n * .2, n / 2, n, m * .6, m, f / 2, f, f * 2, f * 4, Infinity].map((r, k) => k === 0 ? least <= 2 ? r : 0 : 2 ** k < least ? 0 : r);
}

/** 每一塊地面最低、最高多少：一層一層合起來，問一格只要查一次 @param {Ground} g */
export function relief(g) {
  const w = g.wide, half = Math.max(-w.x0, w.x1, -w.n0, w.n1), M = Math.ceil(half / ROOT), S = 2 * M * ROOT; let leaf = 64; while (S / leaf > 512) leaf *= 2;
  const n = S / leaf, lo = new Float32Array(n * n).fill(Infinity), hi = new Float32Array(n * n).fill(-Infinity), at = (/** @type {number} */ v) => (v + M * ROOT) / leaf;
  for (const b of g.blocks) {
    // 列是南北：資料第一列在最南，格子第一列在最北
    const put = (/** @type {number} */ p, /** @type {number} */ q, /** @type {number} */ i0, /** @type {number} */ i1, /** @type {number} */ j0, /** @type {number} */ j1) => { let a = 32767, z = -32768; for (let j = j0; j <= j1; j++) for (let k = j * b.nx + i0, e = j * b.nx + i1; k <= e; k++) { const h = b.v[k]; if (h < a) a = h; if (h > z) z = h; } const k = q * n + p; lo[k] = Math.min(lo[k], a * b.scale + b.base); hi[k] = Math.max(hi[k], z * b.scale + b.base); };
    for (let q = Math.floor(at(-b.n1)); q < at(-b.n0); q++) for (let p = Math.floor(at(b.x0)); p < at(b.x1); p++) {
      const x = p * leaf - M * ROOT, z = q * leaf - M * ROOT; put(p, q, clamp(Math.floor((x - b.x0) / b.step), 0, b.nx - 1), clamp(Math.ceil((x + leaf - b.x0) / b.step), 0, b.nx - 1), clamp(Math.floor((-z - leaf - b.n0) / b.step), 0, b.ny - 1), clamp(Math.ceil((-z - b.n0) / b.step), 0, b.ny - 1));
    }
  }
  const pyramid = [{ n, lo, hi }];
  for (let m = n, size = leaf; size < ROOT; size *= 2) { const a = pyramid[pyramid.length - 1], h = m / 2, l = new Float32Array(h * h), t = new Float32Array(h * h); for (let j = 0; j < h; j++) for (let i = 0; i < h; i++) { const k = 2 * j * m + 2 * i; l[j * h + i] = Math.min(a.lo[k], a.lo[k + 1], a.lo[k + m], a.lo[k + m + 1]); t[j * h + i] = Math.max(a.hi[k], a.hi[k + 1], a.hi[k + m], a.hi[k + m + 1]); } pyramid.push({ n: h, lo: l, hi: t }); m = h; }
  const first = Math.log2(leaf / CELLS);
  return { half, M, bytes: pyramid.reduce((s, p) => s + p.lo.byteLength * 2, 0),
    /** 第 `level` 層、由西北角數起第 (i, j) 格：寫進 `out` 的［最低, 最高］ @param {number} level @param {number} i @param {number} j @param {number[]} out */
    ask(level, i, j, out) { const d = level - first, p = pyramid[Math.max(0, d)], k = d < 0 ? (j >> -d) * p.n + (i >> -d) : j * p.n + i; out[0] = p.lo[k]; out[1] = p.hi[k]; } };
}
/** @typedef {ReturnType<typeof relief>} Relief */

/** 一格的代號：層、由西北角數起第幾格 */
export const keyOf = (/** @type {number} */ level, /** @type {number} */ i, /** @type {number} */ j) => (level * 65536 + i) * 65536 + j;
/** @typedef {{ key: number, level: number, i: number, j: number, x: number, z: number, step: number }} Tile `x` `z`＝西北角 */
/** @typedef {{ tile: Tile, seen: boolean, d: number }} Ask 還沒準備好、想要的格子 */
/** 一個鏡頭自己記著的：上一次的看法、哪些格子切開了、圈界滑到哪 @typedef {{ look: Look | null, open: Set<number>, reach: number[] | null, t: number }} Eye */
/** @returns {Eye} */
export const newEye = () => ({ look: null, open: new Set(), reach: null, t: 0 });

/** 圈界慢慢滑到新的位置，換看法、讓路都不會一格跳掉。第一次、時間往回或跳很遠就直接到 @param {Eye} e @param {number[]} want @param {number} t */
export function ease(e, want, t) {
  const dt = t - e.t; e.t = t; if (!e.reach || dt < 0 || dt > 1) { e.reach = want.slice(); return e.reach; }
  for (let k = 0; k < want.length - 1; k++) { const most = Math.max(e.reach[k], want[k], 60 * 2 ** k) * dt / EASE; e.reach[k] += clamp(want[k] - e.reach[k], -most, most); if (e.reach[k] < 1) e.reach[k] = want[k]; } return e.reach;
}

/**
 * 這一格畫面要哪些格子。切得開而且看得到的小格都準備好才切；沒準備好就先畫粗的，並把想要的寫進 `asks`
 * @param {{ relief: Relief, back: number, ready: (key: number, seen: boolean, d: number) => boolean, pitted: (x: number, z: number, size: number) => boolean }} w
 * @param {{ x: number, y: number, z: number, planes: readonly (readonly number[])[], sink: number }} c `sink`＝整格都低於這裡就不畫（在水面下，看不到）
 * @param {Eye} eye @param {Tile[]} out @param {Ask[]} asks
 */
export function pick(w, c, eye, out, asks) {
  const { relief: r, ready } = w, R = /** @type {number[]} */ (eye.reach), H = r.half, O = r.M * ROOT, box = [0, 0], was = eye.open, open = new Set(); out.length = asks.length = 0;
  /** @param {number} level @param {number} i @param {number} j @returns {{ tile: Tile, d: number, seen: boolean } | null} */
  const look = (level, i, j) => {
    const step = 2 ** level, size = CELLS * step, x = i * size - O, z = j * size - O; if (x >= H || z >= H || x + size <= -H || z + size <= -H) return null;
    r.ask(level, i, j, box); if (!(box[1] > c.sink)) return null;
    const x0 = Math.max(x, -H), x1 = Math.min(x + size, H), z0 = Math.max(z, -H), z1 = Math.min(z + size, H), d = Math.hypot(Math.max(x0 - c.x, 0, c.x - x1), Math.max(z0 - c.z, 0, c.z - z1), Math.max(0, c.y - LIFT - box[1])), lo = box[0] - 2 * step - 6, hi = box[1] + 2;
    let seen = true; for (const [p, q, s, o] of c.planes) if (p * (p > 0 ? x1 : x0) + q * (q > 0 ? hi : lo) + s * (s > 0 ? z1 : z0) + o < 0) { seen = false; break; }
    return { tile: { key: keyOf(level, i, j), level, i, j, x, z, step }, d, seen };
  };
  /** @param {{ tile: Tile, d: number, seen: boolean }} a */
  const walk = a => {
    const { tile: t, d } = a, k = t.level - 1;
    if (k >= 0 && d < R[k] * (was.has(t.key) ? w.back : 1) * (a.seen ? 1 : BEHIND) && (k > 0 || w.pitted(t.x, t.z, CELLS * t.step))) {
      const kids = []; let all = true;
      for (let n = 0; n < 4; n++) { const b = look(k, t.i * 2 + (n & 1), t.j * 2 + (n >> 1)); if (!b) continue; kids.push(b); if (!ready(b.tile.key, b.seen, b.d)) { if (b.seen) all = false; asks.push(b); } }
      if (all) { open.add(t.key); for (const b of kids) if (ready(b.tile.key, b.seen, b.d)) walk(b); return; }
    }
    if (a.seen) out.push(t);
  };
  for (let j = 0; j < 2 * r.M; j++) for (let i = 0; i < 2 * r.M; i++) { const a = look(LEVELS - 1, i, j); if (!a) continue; if (ready(a.tile.key, a.seen, a.d)) walk(a); else asks.push(a); }
  eye.open = open;
  // 看得到的先、粗的先、近的先
  asks.sort((a, b) => Number(b.seen) - Number(a.seen) || b.tile.level - a.tile.level || a.d - b.d);
}
/** 這一層從多遠開始、到多遠完全變成下一層的樣子 @param {readonly number[]} R @param {number} level @returns {[number, number]} */
export function morphOf(R, level) { const end = R[level]; if (!Number.isFinite(end)) return [1e9, 2e9]; if (end <= 1) return [0, 1]; const inner = level > 0 ? R[level - 1] : 0; return [Math.max(.7 * end, Math.min(inner * 1.05, .95 * end)), end]; }
