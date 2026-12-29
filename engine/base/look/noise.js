// 全部表面細節共用的一張雜訊：四邊接得起來。R 大塊、G 細、B 直的條紋種子、A 斑點。程式算的，不下載。
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
export const SIZE = 256;
/** @returns {Uint8Array} 每格四個位元組；每次都一樣 */
export function noiseData() {
  const S = SIZE, d = new Uint8Array(S * S * 4); let sd = 77; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  const layers = [4, 8, 16, 32, 64, 128].map(c => { const g = Float32Array.from({ length: c * c }, R); return (/** @type {number} */ x, /** @type {number} */ y) => { const u = x / S * c, v = y / S * c, i = u | 0, j = v | 0, a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (/** @type {number} */ m, /** @type {number} */ n) => g[n % c * c + m % c]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; }; });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, v = layers.map(f => f(x, y));
    d[o] = 255 * (v[0] * .4 + v[1] * .3 + v[2] * .2 + v[3] * .1); d[o + 1] = 255 * (v[2] * .2 + v[3] * .3 + v[4] * .3 + v[5] * .2); d[o + 2] = 255 * (v[3] * .5 + v[4] * .5); d[o + 3] = 255 * Math.max(0, Math.min(1, (v[1] * .35 + v[3] * .35 + v[5] * .3 - .5) * 5));
  }
  return d;
}
export function makeNoise() { const t = new DataTexture(noiseData(), SIZE, SIZE); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
