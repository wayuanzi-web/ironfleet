// 畫面用的兩張雜訊：水面細紋（法線加高低，四邊接得起來）、雲霧細節（立體）。都由固定的算式產生，不用下載。
import * as THREE from 'three';
import { dice } from '../num.js';

/** 水面細紋：RGB 是法線、A 是高低。做法照經典版的梯度雜訊 */
export function ripples(size = 256) {
  const roll = dice(3, 'ripple'), h = new Float32Array(size * size), fade = (/** @type {number} */ t) => t * t * t * (t * (t * 6 - 15) + 10); let top = 0;
  for (let oct = 0, nx = 4, ny = 2, w = 1; oct < 5; oct++, nx *= 2, ny *= 2, w *= .5) {
    const g = new Float32Array(nx * ny * 2); for (let i = 0; i < nx * ny; i++) { const a = roll() * 2 * Math.PI; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
    const dot = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ x, /** @type {number} */ y) => { const k = (j % ny * nx + i % nx) * 2; return g[k] * x + g[k + 1] * y; };
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const u = i / size * nx, v = j / size * ny, a = Math.floor(u), b = Math.floor(v), x = u - a, y = v - b, p = fade(x), q = fade(y); h[j * size + i] += w * (.5 + .7 * ((dot(a, b, x, y) * (1 - p) + dot(a + 1, b, x - 1, y) * p) * (1 - q) + (dot(a, b + 1, x, y - 1) * (1 - p) + dot(a + 1, b + 1, x - 1, y - 1) * p) * q)); }
  }
  for (let i = 0; i < h.length; i++) top = Math.max(top, h[i] = Math.max(0, h[i]));
  const d = new Uint8Array(size * size * 4), M = size - 1;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const x = (h[j * size + ((i + 1) & M)] - h[j * size + ((i - 1) & M)]) * 4.2, y = (h[((j + 1) & M) * size + i] - h[((j - 1) & M) * size + i]) * 4.2, l = Math.hypot(x, y, 1), k = (j * size + i) * 4; d[k] = (-x / l * .5 + .5) * 255; d[k + 1] = (-y / l * .5 + .5) * 255; d[k + 2] = (1 / l * .5 + .5) * 255; d[k + 3] = h[j * size + i] / top * 255; }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** 地面的粒與叢：沒有方向的雜訊，RG 是坡向、B 是一叢一叢（離最近的一點多遠）、A 是高低；四邊接得起來 */
export function grain(size = 256) {
  const h = new Float32Array(size * size), b = new Float32Array(size * size), M = size - 1, level = (/** @type {Float32Array} */ a) => { let lo = 9, hi = -9; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) / (hi - lo); };
  for (let n = 5, w = 1; n <= 80; n *= 2, w *= .56) {
    const roll = dice(n, 'grain'), g = Float32Array.from({ length: n * n }, () => roll()), at = (/** @type {number} */ i, /** @type {number} */ j) => g[j % n * n + i % n];
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const u = i / size * n, v = j / size * n, x = Math.floor(u), y = Math.floor(v), p = u - x, q = v - y, a = p * p * (3 - 2 * p), c = q * q * (3 - 2 * q); h[j * size + i] += w * ((at(x, y) * (1 - a) + at(x + 1, y) * a) * (1 - c) + (at(x, y + 1) * (1 - a) + at(x + 1, y + 1) * a) * c); }
  }
  for (const [n, w] of [[14, .65], [34, .35]]) {
    const roll = dice(n, 'clump'), g = Float32Array.from({ length: n * n * 2 }, () => roll());
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const u = i / size * n, v = j / size * n, x = Math.floor(u), y = Math.floor(v); let near = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((y + q + n) % n * n + (x + p + n) % n) * 2, dx = x + p + g[k] - u, dy = y + q + g[k + 1] - v; near = Math.min(near, dx * dx + dy * dy); } b[j * size + i] += w * (1 - Math.sqrt(near)); }
  }
  level(h); level(b); const d = new Uint8Array(size * size * 4), k = (/** @type {number} */ i, /** @type {number} */ j) => { const o = (j & M) * size + (i & M); return h[o] * .7 + b[o] * .5; };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const x = (k(i + 1, j) - k(i - 1, j)) * 5, y = (k(i, j + 1) - k(i, j - 1)) * 5, l = Math.hypot(x, y, 1), o = (j * size + i) * 4; d[o] = (-x / l * .5 + .5) * 255; d[o + 1] = (-y / l * .5 + .5) * 255; d[o + 2] = b[j * size + i] * 255; d[o + 3] = h[j * size + i] * 255; }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** 白浪的濃淡 `sea.js` 怎麼加，這裡就怎麼加：回傳一張表，第 i 格＝有 i/200 的海面超過的門檻 @param {Uint8Array} rgba @returns {number[]} */
export function foamTable(rgba) {
  const roll = dice(4, 'foam'), n = 20000, v = [], a = () => rgba[Math.floor(roll() * rgba.length / 4) * 4 + 3] / 255, w = () => Math.sin(roll() * 2 * Math.PI);
  for (let i = 0; i < n; i++) v.push(a() * FOAM.lace + a() * FOAM.fine + a() * FOAM.big + (.52 * w() + .35 * w() + .21 * w() + .125 * w()) * FOAM.crest);
  v.sort((p, q) => q - p); return Array.from({ length: 101 }, (_, i) => v[Math.min(n - 1, Math.round(i / 200 * n))]);
}
/** 白浪看哪幾樣、各占多少：大塊的風斑、兩層細紋、浪峰 */
export const FOAM = { lace: .55, fine: .45, big: .30, crest: .13 };
/** 雲霧細節：一格一格的泡泡（離最近的點多遠），三種大小疊起來；四面接得起來 */
export function puffs(size = 32) {
  const v = new Float32Array(size ** 3); let lo = 9, hi = -9;
  for (const [cells, w] of [[4, .6], [8, .28], [16, .12]]) {
    const roll = dice(cells, 'puff'), p = Float32Array.from({ length: cells ** 3 * 3 }, () => roll());
    for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * cells, s = y / size * cells, t = z / size * cells, a = Math.floor(u), b = Math.floor(s), c = Math.floor(t); let near = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const o = (((c + k + cells) % cells * cells + (b + j + cells) % cells) * cells + (a + i + cells) % cells) * 3, dx = a + i + p[o] - u, dy = b + j + p[o + 1] - s, dz = c + k + p[o + 2] - t; near = Math.min(near, dx * dx + dy * dy + dz * dz); }
      v[(z * size + y) * size + x] += w * (1 - Math.sqrt(near));
    }
  }
  for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  const t = new THREE.Data3DTexture(Uint8Array.from(v, x => (x - lo) / (hi - lo) * 255), size, size, size); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
