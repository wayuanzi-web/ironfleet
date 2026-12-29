// 亂數串：每個單位兩條（ai、weapon），全場三條（world、sense、spawn）。都從場的種子與名字算出，狀態是 4 個整數，跟著存檔走。
/** @typedef {number[]} Stream sfc32 的四個 32 位元整數 */

/** 字串 → 32 位元整數 @param {string} s @param {number} h */
function mix(s, h) {
  for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 0x9e3779b1); h ^= h >>> 15; }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
/** 一條新的亂數串。同一個種子、同一個名字，永遠是同一條 @param {number} seed @param {string} name @returns {Stream} */
export function stream(seed, name) {
  const s = [mix(name, seed | 0), mix(name, (seed | 0) ^ 0x5bf03635), mix(name, ~seed), 1];
  for (let i = 0; i < 12; i++) next(s);
  return s;
}
/** 下一個 0–1（不含 1）；直接改 s @param {Stream} s */
export function next(s) {
  const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
  s[3] = (s[3] + 1) >>> 0;
  s[0] = (s[1] ^ (s[1] >>> 9)) >>> 0;
  s[1] = (s[2] + (s[2] << 3)) >>> 0;
  s[2] = (((s[2] << 21) | (s[2] >>> 11)) + t) >>> 0;
  return (t >>> 0) / 4294967296;
}
/** 平均 0、標準差 1 的常態 @param {Stream} s */
export function normal(s) { const a = 1 - next(s), b = next(s); return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b); }
