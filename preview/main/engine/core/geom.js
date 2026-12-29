// 幾何。座標：x 東、y 上、z 南；方位 0＝北、順時針為正。單位自己的座標：x 右、y 上、z 後（負的是船頭）。
export const STEP = 1 / 60;
export const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => v < lo ? lo : v > hi ? hi : v;
/** 轉到 −π～π @param {number} a */
export const wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** 從 (x,z) 看 (tx,tz) 的方位 */
export const bearing = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ tx, /** @type {number} */ tz) => Math.atan2(tx - x, z - tz);
export const flat = (/** @type {ArrayLike<number>} */ a, /** @type {ArrayLike<number>} */ b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const dist = (/** @type {ArrayLike<number>} */ a, /** @type {ArrayLike<number>} */ b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** 用四元數把向量轉到世界 @param {ArrayLike<number>} q @param {number} x @param {number} y @param {number} z @param {number[]} out */
export function turn(q, x, y, z, out) {
  const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
  out[0] = x + q[3] * tx + q[1] * tz - q[2] * ty; out[1] = y + q[3] * ty + q[2] * tx - q[0] * tz; out[2] = z + q[3] * tz + q[0] * ty - q[1] * tx;
  return out;
}
/** 反過來：世界的向量轉成單位自己的 @param {ArrayLike<number>} q @param {number} x @param {number} y @param {number} z @param {number[]} out */
export function unturn(q, x, y, z, out) {
  const tx = 2 * (q[2] * y - q[1] * z), ty = 2 * (q[0] * z - q[2] * x), tz = 2 * (q[1] * x - q[0] * y);
  out[0] = x + q[3] * tx - q[1] * tz + q[2] * ty; out[1] = y + q[3] * ty - q[2] * tx + q[0] * tz; out[2] = z + q[3] * tz - q[0] * ty + q[1] * tx;
  return out;
}
/** 航向、俯仰（抬頭正）、橫傾（右傾正）→ 四元數 @param {number} hdg @param {number} pitch @param {number} bank @param {number[]} out */
export function quat(hdg, pitch, bank, out) {
  const cy = Math.cos(-hdg / 2), sy = Math.sin(-hdg / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), cr = Math.cos(-bank / 2), sr = Math.sin(-bank / 2);
  const x = cy * sp, y = sy * cp, z = -sy * sp, w = cy * cp;           // 先航向再俯仰
  out[0] = x * cr + y * sr; out[1] = y * cr - x * sr; out[2] = z * cr + w * sr; out[3] = w * cr - z * sr;
  return out;
}

const A = [0, 0, 0], B = [0, 0, 0];
/** 一點到一個單位外殼（方盒）最近幾公尺；在裡面是 0。`box`＝自己座標的 {lo, hi} @param {ArrayLike<number>} p @param {{ pos: number[], rot: number[], box: Box }} u */
export function toHull(p, u) {
  unturn(u.rot, p[0] - u.pos[0], p[1] - u.pos[1], p[2] - u.pos[2], A);
  let s = 0; for (let i = 0; i < 3; i++) { const d = A[i] - clamp(A[i], u.box.lo[i], u.box.hi[i]); s += d * d; }
  return Math.sqrt(s);
}
/** 兩個單位最近的外殼距離：交替投影，盒子是凸的，會收斂 @param {{ pos: number[], rot: number[], box: Box }} a @param {{ pos: number[], rot: number[], box: Box }} b */
export function hullGap(a, b) {
  B[0] = b.pos[0]; B[1] = b.pos[1]; B[2] = b.pos[2]; let last = Infinity;
  for (let i = 0; i < 24; i++) {
    near(B, a, B); const d = toHull(B, b); if (last - d < 0.01) return d; last = d;
    near(B, b, B);
  }
  return last;
}
/** 單位外殼上離 p 最近的點 @param {number[]} p @param {{ pos: number[], rot: number[], box: Box }} u @param {number[]} out */
export function near(p, u, out) {
  unturn(u.rot, p[0] - u.pos[0], p[1] - u.pos[1], p[2] - u.pos[2], A);
  turn(u.rot, clamp(A[0], u.box.lo[0], u.box.hi[0]), clamp(A[1], u.box.lo[1], u.box.hi[1]), clamp(A[2], u.box.lo[2], u.box.hi[2]), A);
  out[0] = A[0] + u.pos[0]; out[1] = A[1] + u.pos[1]; out[2] = A[2] + u.pos[2]; return out;
}
/** @typedef {{ lo: ArrayLike<number>, hi: ArrayLike<number> }} Box */

const P = [0, 0, 0], Q = [0, 0, 0];
/**
 * 這一步之內彈有沒有打到單位：兩邊都從上一步走到這一步，在單位自己的座標裡掃，所以對飛再快也不會穿過去。
 * @param {ArrayLike<number>} a0 @param {ArrayLike<number>} a1 彈的上一步與這一步 @param {any} u 單位的 body：pos rot prevPos prevRot box @param {{ tau: number, local: number[], normal: number[] }} out @returns {boolean}
 */
export function sweep(a0, a1, u, out) {
  unturn(u.prevRot, a0[0] - u.prevPos[0], a0[1] - u.prevPos[1], a0[2] - u.prevPos[2], P);
  unturn(u.rot, a1[0] - u.pos[0], a1[1] - u.pos[1], a1[2] - u.pos[2], Q);
  let t0 = 0, t1 = 1, axis = -1;
  for (let i = 0; i < 3; i++) {
    const d = Q[i] - P[i], lo = u.box.lo[i], hi = u.box.hi[i];
    if (Math.abs(d) < 1e-12) { if (P[i] < lo || P[i] > hi) return false; continue; }
    let a = (lo - P[i]) / d, b = (hi - P[i]) / d; if (a > b) { const c = a; a = b; b = c; }
    if (a > t0) { t0 = a; axis = i; } if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  out.tau = t0;
  for (let i = 0; i < 3; i++) { out.local[i] = P[i] + (Q[i] - P[i]) * t0; out.normal[i] = 0; }
  if (axis >= 0) out.normal[axis] = Q[axis] > P[axis] ? -1 : 1; else out.normal[1] = 1;
  return true;
}
