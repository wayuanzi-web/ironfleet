// 火球的貼圖序列：熱 → 顏色的那一條，離線拍照與遊戲裡的著色器共用。
/** 存成 0–1 的熱，1 是多熱；厚度 1 是多厚 */
export const DEPTH = 1.75, THICK = 6;
const { max, min } = Math, step = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const RED = [0.30, 0.022, 0.003], ORANGE = [1.35, 0.22, 0.018], GOLD = [3.0, 1.02, 0.13], WHITE = [6.0, 3.9, 1.5];
/** 熱 → 顏色（線性）。和 `shade/hot.js` 的 `ember` 同一條公式 @param {number} h @returns {number[]} */
export function ember(h) { const a = step(0.5, 0.95, h), b = step(1.0, 1.75, h), c = step(0.10, 0.55, h), d = step(0.0, 0.22, h); return [0, 1, 2].map(i => { const x = ORANGE[i] + (GOLD[i] - ORANGE[i]) * a, y = x + (WHITE[i] - x) * b; return (RED[i] + (y - RED[i]) * c) * d; }); }
/** 那個顏色有多亮 @param {number} h */
export const luma = h => { const [r, g, b] = ember(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
