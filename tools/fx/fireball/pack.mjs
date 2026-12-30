// 把算好的火球排成遊戲用的圖：火（熱、厚）一張、光（右左上前、往哪動）一張，灰階 WebP；再寫一份說明 rolls.json。
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
/** 一格火多寬、一格光多寬、一格動向多寬（點） */
export const FIRE = 256, LIGHT = 128, MOVE = 64;
/** 盒子只留中間這幾成：外面是空的 */
const CROP = 0.88;
const { abs, floor, max, min, round } = Math, NEED = { fire: [[0, 0, 0], [1, 0, 8 * FIRE]], light: [[2, 0, 0], [3, 8 * LIGHT, 0], [4, 0, 8 * LIGHT], [5, 8 * LIGHT, 8 * LIGHT], [6, 0, 16 * LIGHT], [7, 8 * MOVE, 16 * LIGHT]] };

/** 沒有煙的地方抄旁邊的，縮小放大時邊上才不會變暗 @param {Float32Array} q @param {Float32Array} thick @param {number} N */
function spread(q, thick, N) { const on = Uint8Array.from(thick, v => +(v > 0.04)), a = q.slice(); for (let pass = 0; pass < 14; pass++) { const was = on.slice(), b = a.slice(); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const o = y * N + x; if (was[o]) continue; let s = 0, n = 0; for (const d of [-1, 1, -N, N]) if (was[o + d]) { s += b[o + d]; n++; } if (n) { a[o] = s / n; on[o] = 1; } } } return a; }
/** 三次曲線重新取樣；縮小時先平均 @param {Float32Array} q @param {number} N @param {number} M */
function fit(q, N, M) {
  const W = (/** @type {number} */ t) => { t = abs(t); return t < 1 ? (1.5 * t - 2.5) * t * t + 1 : t < 2 ? ((-0.5 * t + 2.5) * t - 4) * t + 2 : 0; }, k = N * CROP / M, wide = max(1, k), tab = Array.from({ length: M }, (_, i) => { const c = N / 2 + (i + 0.5 - M / 2) * k - 0.5, lo = Math.ceil(c - 2 * wide), hi = floor(c + 2 * wide), w = []; let s = 0; for (let j = lo; j <= hi; j++) { const v = W((j - c) / wide); w.push([min(N - 1, max(0, j)), v]); s += v; } return w.map(([j, v]) => [j, v / s]); });
  const mid = new Float32Array(M * N), out = new Float32Array(M * M); for (let y = 0; y < N; y++) for (let x = 0; x < M; x++) { let s = 0; for (const [j, v] of tab[x]) s += q[y * N + j] * v; mid[y * M + x] = s; } for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { let s = 0; for (const [j, v] of tab[y]) s += mid[j * M + x] * v; out[y * M + x] = s; } return out;
}
/** @param {string} kind @param {any} K 這一種的設定 @param {{ N: number, shots: Float32Array[], track: number[][] }} r @param {string} dir */
export async function pack(kind, K, { N, shots, track }, dir) {
  mkdirSync(dir, { recursive: true }); const N2 = N * N, part = (/** @type {Float32Array} */ s, /** @type {number} */ k) => s.subarray(k * N2, (k + 1) * N2); let most = 0;
  for (const s of shots) for (const k of [6, 7]) { const q = part(s, k), t = part(s, 1); for (let i = 0; i < N2; i++) if (t[i] > 0.3) most = max(most, abs(q[i])); } most = min(0.12, most / CROP);
  const files = /** @type {Record<string, string>} */ ({}), sizes = { fire: [8 * FIRE, 16 * FIRE, FIRE], light: [16 * LIGHT, 16 * LIGHT + 8 * MOVE, LIGHT] };
  for (const [name, list] of Object.entries(NEED)) {
    const [W, H, side] = sizes[/** @type {'fire' | 'light'} */ (name)], p = new Uint8Array(W * H).fill(name === 'light' ? 128 : 0);
    for (const [k, X, Y] of list) { const M = k > 5 ? MOVE : side; shots.forEach((s, f) => { const q = k === 1 ? part(s, 1) : spread(part(s, k), part(s, 1), N), t = fit(q, N, M), ox = X + f % 8 * M, oy = Y + (f >> 3) * M; for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { let v = t[y * M + x]; if (k > 5) v = v / CROP / most * 0.5 + 0.5; else if (k === 1) v = max(0, (v - 0.02) / 0.98) * min(1, 6 * (1 - abs(2 * (x + 0.5) / M - 1)), 6 * (1 - abs(2 * (y + 0.5) / M - 1))); p[(oy + y) * W + ox + x] = round(255 * min(1, max(0, v))); } }); }
    files[name] = `roll-${kind}-${name}.webp`; await sharp(p, { raw: { width: W, height: H, channels: 1 } }).webp({ quality: name === 'fire' ? 86 : 82, effort: 6 }).toFile(join(dir, files[name]));
  }
  const at = join(dir, 'rolls.json'), all = existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')) : {}; all[kind] = { files, warp: K.warp, sec: K.sec, move: +most.toFixed(4), ref: +(CROP * 0.9 * track[round(63 * (K.full / K.sec) ** (1 / K.warp))][0]).toFixed(3), track: track.filter((_, i) => i % 3 === 0).map(([h, y]) => [+(h * CROP).toFixed(3), +y.toFixed(3)]) };
  writeFileSync(at, `${JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 1).replace(/\[\s+([-\d.]+),\s+([-\d.]+)\s+\]/g, '[$1, $2]')}\n`);
}
