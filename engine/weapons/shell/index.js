// 艦砲彈與高射砲彈：從那一座砲口朝提前點射出去，之後只有重力和空氣阻力；高射砲彈到了定好的時刻自己炸。命中由核心掃，這裡只管怎麼飛。
import { STEP, turn } from '../../core/geom.js';
import { normal } from '../../core/rng.js';
import { fall, lead, harm } from '../gun/index.js';
/** @typedef {import('../../core/parts.js').Weapon} Weapon */
/** @typedef {import('../../core/parts.js').Crew} Crew */
/** @typedef {import('../../core/parts.js').Mark} Mark */
/** 對水面的一枚最多飛幾秒〔預設值〕 */
const LONG = 90;
const F = [0, 0, 0], R = [0, 0, 0], U = [0, 0, 0];

/** 從哪裡射：有寫是哪一座砲的，用那座的砲口；沒有的用單位中心上面一點 @param {Crew} c @param {number} i */
const at = (c, i) => c.gun ? c.gun.at[i] : c.body.pos[i] + (i === 1 ? 3 : 0);
/** 離目標幾公尺 @param {Crew} c @param {Mark} to */
const far = (c, to) => Math.hypot(to.body.pos[0] - at(c, 0), to.body.pos[1] - at(c, 1), to.body.pos[2] - at(c, 2));
/** @param {any} w @param {Crew} from @param {Mark | null} to */
const canFire = (w, from, to) => { if (!to) return ''; const d = far(from, to); return d > (w.release?.maxRangeM ?? w.maxM ?? Infinity) ? 'too-far' : d < (w.release?.minRangeM ?? 0) ? 'too-close' : to.cls === 'air' && to.body.pos[1] < (w.floorM ?? 0) ? 'release-low' : ''; };
/**
 * 朝提前點射：誤差是那座砲的（沒寫砲的用武器檔的散布）。回要飛幾秒，沒有目標或追不上是 -1
 * @param {any} w @param {Crew} from @param {Mark | null} to @param {readonly any[]} aim @param {number[]} rng @param {import('../../core/shots.js').Round} s
 */
export function launch(w, from, to, aim, rng, s) {
  const b = from.body, p = [at(from, 0), at(from, 1), at(from, 2)], a = aim?.[0]; let t = -1; if (a?.dir) for (let i = 0; i < 3; i++) F[i] = a.dir[i]; else if (!to || (t = lead(p, b.vel, to.body, w.speed, F)) <= 0) { turn(b.rot, 0, 0, -1, F); t = -1; }
  const flat = Math.hypot(F[0], F[2]); if (flat > 1e-6) { R[0] = -F[2] / flat; R[1] = 0; R[2] = F[0] / flat; } else { R[0] = 1; R[1] = 0; R[2] = 0; } U[0] = R[1] * F[2] - R[2] * F[1]; U[1] = R[2] * F[0] - R[0] * F[2]; U[2] = R[0] * F[1] - R[1] * F[0];
  const e = from.gun ? from.gun.errRad : w.dispersion?.deflFrac ?? 0, x = normal(rng) * e * w.speed, y = normal(rng) * e * w.speed; for (let i = 0; i < 3; i++) { s.pos[i] = p[i]; s.vel[i] = b.vel[i] + F[i] * w.speed + R[i] * x + U[i] * y; } return t;
}
/** 打水面的 @type {Weapon} */
export const shell = { canFire, spawn(w, from, to, aim, rng, s) { launch(w, from, to, aim, rng, s); s.dies = Math.round((w.flight?.lifeSec ?? LONG) / STEP); }, step(w, s, _to, world) { fall(s, w.dragK ?? 0, world); }, onHit: harm };
/** 打天上的：引信定在算好的那一刻，準不準看武器檔的 `dispersion.rangeFrac` @type {Weapon} */
export const flak = { ...shell, spawn(w, from, to, aim, rng, s) { const t = launch(w, from, to, aim, rng, s), most = w.flight?.lifeSec ?? 12; s.dies = Math.max(3, Math.round(Math.min(most, t > 0 ? t * (1 + normal(rng) * (w.dispersion?.rangeFrac ?? 0)) : most) / STEP)); } };
