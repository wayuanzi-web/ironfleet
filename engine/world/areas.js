// 會動的遮蔽區：雨、煙、沙塵。每一塊是從海面到 `topM` 的直圓柱；漂移、到時間消失由核心做，這裡只回答「看不看得穿」。
import { clamp } from './num.js';

/** 邊緣多寬由淡變濃（公尺）；很小的一塊最多用半徑的一半 */
export const EDGE = 50;
/** 雨讓雷達只剩幾成 */
export const RAIN_RADAR = .6;

/** 一條線穿過這塊多濃：0＝沒碰到，1＝完全擋住 @param {{ at: ArrayLike<number>, radiusM: number, topM: number }} c @param {ArrayLike<number>} a @param {ArrayLike<number>} b */
export function dense(c, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], ex = a[0] - c.at[0], ez = a[2] - c.at[2], r = c.radiusM, A = dx * dx + dz * dz, B = ex * dx + ez * dz, C = ex * ex + ez * ez - r * r;
  let t0 = 0, t1 = 1;
  if (A > 1e-9) { const D = B * B - A * C; if (D <= 0) return 0; const s = Math.sqrt(D); t0 = Math.max(0, (-B - s) / A); t1 = Math.min(1, (-B + s) / A); } else if (C >= 0) return 0;
  if (Math.abs(dy) > 1e-9) { const t = (c.topM - a[1]) / dy; if (dy > 0) t1 = Math.min(t1, t); else t0 = Math.max(t0, t); } else if (a[1] >= c.topM) return 0;
  if (t1 <= t0) return 0;
  const near = A > 1e-9 ? clamp(-B / A, t0, t1) : t0, px = ex + dx * near, pz = ez + dz * near;
  const long = (t1 - t0) * Math.sqrt(A + dy * dy), deep = r - Math.sqrt(px * px + pz * pz);
  return clamp(Math.min(long, deep) / Math.min(EDGE, r / 2), 0, 1);
}
/** 全部遮蔽區讓視線剩多少 0–1 @param {readonly any[]} areas @param {ArrayLike<number>} a @param {ArrayLike<number>} b @param {string} kind */
export function veil(areas, a, b, kind) {
  let s = 1;
  for (let i = 0; i < areas.length && s > 0; i++) {
    const c = areas[i]; if (c.kind === 'cloud-hole') continue;
    const k = c.blocks.includes(kind) ? 1 : kind === 'radar' && c.kind === 'rain' ? 1 - RAIN_RADAR : 0;
    if (k) s *= 1 - k * dense(c, a, b);
  }
  return s;
}
