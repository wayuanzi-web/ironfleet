// 試飛頁的圈：在哪、朝哪、有沒有穿過去。不碰畫面，測試也用這一份
export const R = 110, DEG = Math.PI / 180;
/** [東, 高, 南, 面向幾度] */
export const RINGS = [[0, 900, -2500, 0], [900, 950, -5200, 35], [2900, 1150, -6900, 70], [5400, 1500, -6700, 110], [7000, 1100, -4600, 160], [6800, 500, -2000, 190], [5600, 180, 400, 215], [3200, 260, 2000, 260]];
/** 從 `was` 飛到 `p` 有沒有穿過第 `i` 個圈：從正面穿到背面，而且離圓心夠近 @param {number} i @param {readonly number[] | null} was @param {readonly number[]} p */
export function crossed(i, was, p) {
  if (!was) return false; const [x, y, z, h] = RINGS[i], n = [Math.sin(h * DEG), -Math.cos(h * DEG)], side = (/** @type {readonly number[]} */ q) => (q[0] - x) * n[0] + (q[2] - z) * n[1], a = side(was), c = side(p); if (a > 0 || c <= 0) return false;
  const k = a / (a - c), q = p.map((v, j) => was[j] + (v - was[j]) * k); return Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= R;
}
