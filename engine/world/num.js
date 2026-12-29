// 小算式與亂數。這一塊不能引用核心，所以自己有一份很小的。
export const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => v < lo ? lo : v > hi ? hi : v;
export const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;
/** 0–1 的平滑階梯 */
export const smooth = (/** @type {number} */ lo, /** @type {number} */ hi, /** @type {number} */ v) => { const t = clamp((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
/** 照表內插，表是由小到大的 [x, y] @param {readonly (readonly number[])[]} table @param {number} x */
export function table(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (x <= table[i][0]) { const [a, p] = table[i - 1], [b, q] = table[i]; return p + (q - p) * (x - a) / (b - a); }
  return table[table.length - 1][1];
}
/** 同一個種子、同一個名字，永遠是同一串 0–1 @param {number} seed @param {string} name @returns {() => number} */
export function dice(seed, name) {
  let h = (seed | 0) ^ 0x5bf03635;
  for (let i = 0; i < name.length; i++) { h = Math.imul(h ^ name.charCodeAt(i), 0x9e3779b1); h ^= h >>> 15; }
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
