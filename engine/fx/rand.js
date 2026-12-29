// 效果自己的亂數。和模擬的亂數完全分開：種子來自事件，同一個種子每次演得一樣。
/** 文字變成一個整數 @param {string} s */
export function hash(s) { let a = 2166136261; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 16777619); return a >>> 0; }
/** 一條亂數串，每次給 0–1 @param {number} seed @returns {() => number} */
export function stream(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 兩個數字混成一個新的種子 @param {number} a @param {number} b */
export const blend = (a, b) => (Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b) ^ (a >>> 13)) >>> 0;
