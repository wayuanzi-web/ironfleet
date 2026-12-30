// 保持隊形：自己這一隊每一艘該在哪、往哪走。七種隊形的位置只有核心的 `station()` 一份；這裡管帶頭的一轉彎，其他人怎麼跟。
import { clamp, wrap } from '../core/geom.js';
import { station } from '../core/roster.js';
/** @typedef {import('../core/guns.js').Mate} Mate */
/** 該在哪、那個位置現在往哪走多快、順著路往前看的那一點、離了幾公尺 @typedef {{ x: number, z: number, vx: number, vz: number, ax: number, az: number, off: number }} Spot */
/**
 * 跟隊形的記憶。`frame`＝整個隊形朝哪裡（帶頭的轉了，隊形慢慢才跟著轉）；`trail`＝帶頭的走過的路，每 50 公尺一點［x, z, …］，舊的在前；`lead`＝上次是誰帶頭；`at`＝上次想是第幾步
 * @typedef {{ frame: number, trail: number[], lead: number, at: number }} Keep
 */

/** 航跡幾公尺記一點 */
const MARK_M = 50;
/** 隊形轉向時，最外面那一艘最多要比帶頭的快幾成〔預設值〕。轉得比這個快的，各艘先就地一起轉，隊形再慢慢轉過去 */
const OUTER = 0.2;
/** 一直不轉的隊形：圓陣各艘守著固定的方位，一起轉向，誰都不用繞半圈 */
const FIXED = ['ring'];

/** @param {number} hdg @param {number} step @returns {Keep} */
export const openKeep = (hdg, step) => ({ frame: hdg, trail: [], lead: -1, at: step });

/** 往右、往後幾公尺，換成往東、往南 @param {number} h @param {readonly [number, number]} o @param {number} sign @param {number[]} out */
const add = (h, [r, b], sign, out) => { const s = Math.sin(h), c = Math.cos(h); out[0] += sign * (c * r - s * b); out[1] += sign * (s * r + c * b); };
const P = [0, 0];

/** 每次想的時候叫一次：隊形朝向與航跡跟著帶頭的走 @param {Keep} k @param {readonly Mate[]} mates @param {any} f @param {number} count 整隊本來有幾艘 @param {number} step */
export function follow(k, mates, f, count, step) {
  const L = mates[0], dt = Math.max(0, step - k.at) / 60; k.at = step; if (!L) return;
  if (f?.type !== 'column') {
    if (FIXED.includes(f?.type)) return; let wide = 1; const [r0, b0] = station(f, L.index, count); for (const m of mates) { const [r, b] = station(f, m.index, count); wide = Math.max(wide, Math.hypot(r - r0, b - b0)); }
    const w = Math.max(2, Math.abs(L.speed)) * OUTER / wide * dt; k.frame = wrap(k.frame + clamp(wrap(L.hdg - k.frame), -w, w)); return;
  }
  const T = k.trail, n = T.length;
  // 換人帶頭：它本來就在同一條航跡上，把它前面的那一段丟掉
  if (k.lead !== L.index && n) { let best = 0, d = Infinity; for (let i = 0; i < n; i += 2) { const m = (T[i] - L.pos[0]) ** 2 + (T[i + 1] - L.pos[2]) ** 2; if (m < d) { d = m; best = i; } } if (d < 400 ** 2) T.length = best; else T.length = 0; }
  k.lead = L.index;
  if (!T.length) { const back = (f.spacingM ?? 60) * count; for (let m = Math.ceil(back / MARK_M); m > 0; m--) T.push(L.pos[0] - Math.sin(L.hdg) * m * MARK_M, L.pos[2] + Math.cos(L.hdg) * m * MARK_M); }
  const m = T.length; if (Math.hypot(L.pos[0] - T[m - 2], L.pos[2] - T[m - 1]) >= MARK_M) T.push(L.pos[0], L.pos[2]);
  const most = 2 * (Math.ceil((f.spacingM ?? 60) * count / MARK_M) + 12); if (T.length > most) T.splice(0, T.length - most);
}
/** 沿著帶頭的航跡往回走 d 公尺在哪裡；`out[2]`、`out[3]`＝那裡的方向 @param {Keep} k @param {Mate} L @param {number} d @param {number[]} out */
function back(k, L, d, out) {
  let x = L.pos[0], z = L.pos[2], left = d; const T = k.trail; out[2] = Math.sin(L.hdg); out[3] = -Math.cos(L.hdg);
  for (let i = T.length - 2; i >= 0; i -= 2) { const dx = x - T[i], dz = z - T[i + 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; if (l > 1) { out[2] = dx / l; out[3] = dz / l; } if (l >= left) { out[0] = x - dx / l * left; out[1] = z - dz / l * left; return; } left -= l; x = T[i]; z = T[i + 1]; }
  out[0] = x - out[2] * left; out[1] = z - out[3] * left;
}
const A = [0, 0, 0, 0], B = [0, 0, 0, 0];
/**
 * 我該在哪裡。帶頭的不用問。縱隊少了一艘，後面的往前補。`look`＝順著路往前看幾公尺。
 * @param {Keep} k @param {readonly Mate[]} mates @param {number} index 我是第幾艘 @param {any} f @param {number} count @param {readonly number[]} pos @param {number} look @param {Spot} out
 */
export function place(k, mates, index, f, count, pos, look, out) {
  const L = mates[0], v = L.speed;
  if (f?.type === 'column') {
    const d = mates.findIndex(m => m.index === index) * (f.spacingM ?? 60); back(k, L, d, A); back(k, L, Math.max(d * 0.3, d - look), B);
    out.x = A[0]; out.z = A[1]; out.vx = A[2] * v; out.vz = A[3] * v; out.ax = B[0]; out.az = B[1];
  } else {
    P[0] = L.pos[0]; P[1] = L.pos[2]; add(k.frame, station(f, L.index, count), -1, P); add(k.frame, station(f, index, count), 1, P);
    out.x = P[0]; out.z = P[1]; out.vx = L.speed * Math.sin(L.hdg); out.vz = -L.speed * Math.cos(L.hdg); out.ax = P[0] + Math.sin(L.hdg) * look; out.az = P[1] - Math.cos(L.hdg) * look;
  }
  out.off = Math.hypot(out.x - pos[0], out.z - pos[2]); return out;
}
/** 圓陣圍著別人：圓心給了，我在圓上的哪一點 @param {Keep} k @param {number} index @param {any} f @param {number} count @param {number} x @param {number} z @returns {[number, number]} */
export function onRing(k, index, f, count, x, z) { P[0] = x; P[1] = z; add(k.frame, station(f, index, count), 1, P); return [P[0], P[1]]; }
