// 機槍、機砲：初速加上自己的速度，散開一點，之後只有重力和空氣阻力。命中由核心用線段掃，這裡只管怎麼飛。
import { STEP, turn } from '../../core/geom.js';
import { normal } from '../../core/rng.js';
/** @typedef {import('../../core/parts.js').Weapon} Weapon */
/** @typedef {import('../../core/parts.js').Mark} Mark */
export const G0 = 9.81;
/** 沒寫壽命的，飛幾秒收掉〔預設值〕 */
const LIFE = 1.7;
const F = [0, 0, 0], R = [0, 0, 0], U = [0, 0, 0], D = [0, 0, 0], A = { x: 0, y: 0, z: 0 };

/**
 * 提前點：從 `at`（跟著 `mine` 走）用 `speed` 的彈打一個等速走的目標，現在要瞄哪個方向（單位向量）。算進目標與自己的速度、彈往下掉多少；阻力不算。回飛幾秒，追不上是 −1
 * @param {ArrayLike<number>} at @param {ArrayLike<number>} mine @param {{ pos: ArrayLike<number>, vel: ArrayLike<number> }} foe @param {number} speed @param {number[]} out
 */
export function lead(at, mine, foe, speed, out) {
  let t = 0, off = 0; const p = [0, 0, 0];
  for (let k = 0; k < 8; k++) {
    for (let i = 0; i < 3; i++) p[i] = foe.pos[i] - at[i] + (foe.vel[i] - mine[i]) * t; p[1] += G0 * t * t / 2;
    const n = Math.hypot(p[0], p[1], p[2]) / speed; if (!(n < 60)) return -1; off = n - t; t = n;
  }
  // 一次比一次久、收不攏的，就是追不上
  if (Math.abs(off) > 0.05) return -1;
  const d = Math.hypot(p[0], p[1], p[2]) || 1; for (let i = 0; i < 3; i++) out[i] = p[i] / d; return t;
}
/** 空氣阻力與重力走一步。速度照這一步的中間算，沒有阻力時和拋物線逐步相同；風只透過阻力推它 @param {{ pos: number[], vel: number[] }} s @param {number} k @param {import('../../core/parts.js').World | null} world @param {number} [dt] */
export function fall(s, k, world, dt = STEP) {
  const v = s.vel; let ax = 0, ay = -G0, az = 0;
  if (k > 0) { A.x = A.y = A.z = 0; world?.wind(s.pos[0], s.pos[1], s.pos[2], A); const x = v[0] - A.x, y = v[1] - A.y - G0 * dt / 2, z = v[2] - A.z, m = k * Math.hypot(x, y, z); ax -= m * x; ay -= m * y; az -= m * z; }
  s.pos[0] += (v[0] + ax * dt / 2) * dt; s.pos[1] += (v[1] + ay * dt / 2) * dt; s.pos[2] += (v[2] + az * dt / 2) * dt; v[0] += ax * dt; v[1] += ay * dt; v[2] += az * dt;
}
/** 打到了多少：武器檔的傷害原樣交出去 @param {any} w */
export const harm = w => ({ kind: w.damage?.kind ?? 'blast', power: w.damage?.power ?? 0, radiusM: w.damage?.radiusM ?? 0, holeM2: w.damage?.holeM2 ?? 0, igniteP: w.damage?.igniteP ?? 0 });
/** 飛幾步 @param {any} w */
const steps = w => Math.round((w.flight?.lifeSec ?? LIFE) / STEP);

/** 逐座開砲的那一座：砲口在世界的哪裡、瞄準誤差（弧度）；沒有就是固定在機頭的 @param {any} from @returns {{ at: ArrayLike<number>, errRad?: number } | null} */
const mount = from => from.gun ?? null;
/** @type {Weapon} */
export const gun = {
  canFire(w, from, to) { const far = w.release?.maxRangeM, o = mount(from)?.at ?? from.body.pos; return to && far && Math.hypot(to.body.pos[0] - o[0], to.body.pos[1] - o[1], to.body.pos[2] - o[2]) > far ? 'too-far' : ''; },
  /** 固定在機頭的朝機頭射；`aim[0].lead` 的（會轉的砲座）自己算提前點；`aim[0].dir` 是直接給方向。有 `from.gun` 的從那座砲口出去，有目標就自己算提前點 */
  spawn(w, from, to, aim, rng, s) {
    const b = from.body, a = aim?.[0], g = mount(from), o = g?.at ?? b.pos; turn(b.rot, 0, 0, -1, F); if (a?.dir) for (let i = 0; i < 3; i++) F[i] = a.dir[i];
    else if (to && (g || a?.lead) && lead(o, b.vel, to.body, w.speed, D) > 0) for (let i = 0; i < 3; i++) F[i] = D[i];
    // 兩個和射向垂直的方向，散布各自常態；砲座的瞄準誤差和彈的散布是兩回事，照平方和加在一起
    const flat = Math.hypot(F[0], F[2]); if (flat > 1e-6) { R[0] = -F[2] / flat; R[1] = 0; R[2] = F[0] / flat; } else { R[0] = 1; R[1] = 0; R[2] = 0; } U[0] = R[1] * F[2] - R[2] * F[1]; U[1] = R[2] * F[0] - R[0] * F[2]; U[2] = R[0] * F[1] - R[1] * F[0];
    const e = g?.errRad ?? 0, wide = (/** @type {number} */ k) => (e ? Math.hypot(k, e) : k), x = normal(rng) * wide(w.dispersion?.deflFrac ?? 0) * w.speed, y = normal(rng) * wide(w.dispersion?.rangeFrac ?? 0) * w.speed, nose = g ? 0 : -(b.box?.lo?.[2] ?? 0);
    for (let i = 0; i < 3; i++) { s.pos[i] = o[i] + F[i] * nose; s.vel[i] = b.vel[i] + F[i] * w.speed + R[i] * x + U[i] * y; } s.dies = steps(w);
  },
  step(w, s, _to, world) { fall(s, w.dragK ?? 0, world); },
  onHit: harm,
};
