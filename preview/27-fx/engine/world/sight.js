// 視線：一條線看不看得穿。敵我、先後都同一個答案：先把兩端排好再算，所以「我看不到你」一定等於「你看不到我」。
import { clamp } from './num.js';
import { through } from './clouds.js';
import { veil } from './areas.js';

/** 肉眼看得進水裡多深（公尺）【預設】；水面下 2 公尺內當作在水面 */
const CLEAR = 25, AWASH = 2;
/** 東西貼著地面時，從離地這麼高的地方看 */
const STAND = 1.5;

/** @param {{ earth: ReturnType<typeof import('./terrain.js').liveGround>, clouds: () => import('./clouds.js').Field, areas: () => readonly any[], visibilityM: () => number }} w */
export function makeSight({ earth, clouds, areas, visibilityM }) {
  const p = [0, 0, 0], q = [0, 0, 0];
  /** @param {ArrayLike<number>} a @param {ArrayLike<number>} b @param {string} kind */
  return (a, b, kind) => {
    const s = (a[0] - b[0]) || (a[2] - b[2]) || (a[1] - b[1]), A = s <= 0 ? a : b, B = s <= 0 ? b : a;
    for (let i = 0; i < 3; i++) { p[i] = A[i]; q[i] = B[i]; }
    const wet = Math.min(p[1], q[1]) < -AWASH;
    if (kind === 'sound') return wet && earth.land(p, q) <= 1 ? 0 : 1; // 空氣裡的聲音繞得過去；水裡的被陸地與海底擋住
    const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); let v = 1;
    if (kind !== 'radar') { const far = visibilityM(); if (d >= far) return 0; v = clamp((far - d) / (far * .05), 0, 1); }
    if (wet) { // 有一端在水裡：雷達與鎖定不行，肉眼只看得進淺淺一層
      if (kind !== 'eye') return 0;
      const lo = Math.min(p[1], q[1]), hi = Math.max(p[1], q[1]), part = hi <= 0 ? 1 : -lo / (hi - lo); v *= clamp(1 - d * part / CLEAR, 0, 1); if (v <= 0) return 0;
    }
    v *= veil(areas(), p, q, kind); if (v <= 0) return 0;
    if (kind !== 'radar') { v *= through(clouds(), areas(), p, q); if (v <= 0) return 0; }
    p[1] = Math.max(p[1], earth.height(p[0], p[2]) + STAND); q[1] = Math.max(q[1], earth.height(q[0], q[2]) + STAND);
    return earth.built(p, q, true) <= 1 || earth.wrecks(p, q, true) <= 1 || earth.land(p, q) <= 1 ? 0 : v;
  };
}
