// 導引武器在核心的那一半：誘餌騙不騙得走、近炸在哪一刻炸。兩樣都要同時看到彈和真的單位，武器模組看不到，所以在這裡算；數字都從武器檔來。
import { dist, toHull } from './geom.js';
import { next, stream } from './rng.js';
/** @typedef {import('./shots.js').Shot} Shot */
/** @typedef {import('./roster.js').Unit} Unit */

/** 丟出來多久以內、離彈多近、從彈看過去和目標差幾弧度以內，才騙得了；離彈最多是目標的幾倍遠〔照設計書第 12 節〕 */
export const BAIT = { ageSteps: 156, rangeM: 3000, rad: 0.35, times: 1.4, cap: 0.9, beam: 2.2, side: 0.3 };
/** 這種武器是誘餌：`store`，而且 `guidance.decoyClass` 寫它騙哪一種。不打人、碰到單位不算 @param {any} w */
export const isBait = w => w?.class === 'store' && !!w.guidance?.decoyClass;
/** 近炸幾公尺；沒有的是 0 @param {any} w */
export const proxOf = w => w?.fuzeSpec?.proxM ?? 0;
/** 目標正橫著飛：從彈看過去，迎面或遠離的速度不到三成 @param {readonly number[]} vel @param {readonly number[]} to @param {number} far */
const beaming = (vel, to, far) => Math.abs((vel[0] * to[0] + vel[1] * to[1] + vel[2] * to[2]) / far) / (Math.hypot(vel[0], vel[1], vel[2]) + 1) < BAIT.side;

/**
 * 導引頭正看著目標的這一刻，有沒有被它丟的誘餌騙走。每一枚彈對每一組（同一次丟的）只擲一次，擲過的記在 `s.tried`，跟著存檔走；骰子由場的種子、彈與那一組的編號算出，不動別人的亂數。
 * 敵我同一套，差別只有機率 `p`（難度表給）。回騙走它的那一枚的編號，沒有是 0
 * @param {Shot} s @param {any} w @param {Unit} u @param {readonly Shot[]} live @param {(id: string) => any} spec @param {number} p @param {number} step @param {number} seed
 */
export function lured(s, w, u, live, spec, p, step, seed) {
  const g = w.guidance; if (!g?.decoyClass) return 0; const a = [0, 0, 0], b = [0, 0, 0]; let far = 0;
  for (const f of live) {
    if (!f.on || f.cls !== 'store' || f.by !== u.id || step - f.born > BAIT.ageSteps || s.tried.includes(f.rel.salvo)) continue; const x = spec(f.weapon); if (!isBait(x) || x.guidance.decoyClass !== g.decoyClass) continue;
    if (!far) { for (let i = 0; i < 3; i++) a[i] = u.body.pos[i] - s.pos[i]; far = Math.hypot(a[0], a[1], a[2]) || 1; }
    for (let i = 0; i < 3; i++) b[i] = f.pos[i] - s.pos[i]; const m = Math.hypot(b[0], b[1], b[2]); if (m < 1 || m > BAIT.rangeM || m > far * BAIT.times || a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < Math.cos(BAIT.rad) * far * m) continue;
    s.tried.push(f.rel.salvo); const k = p * (1 - (g.decoyResist ?? 0)) * (g.type === 'radar' && beaming(u.body.vel, a, far) ? BAIT.beam : 1);
    if (next(stream(seed, `bait.${s.id}.${f.rel.salvo}`)) < Math.min(BAIT.cap, k)) return f.id;
  }
  return 0;
}

const P = [0, 0, 0];
/**
 * 近炸：這一步裡離哪一個單位最近、已經開始遠離了，就在最近的那一刻炸；還在靠近就先不炸，讓它有機會直接撞上。掃到誰都算，只有射的人自己不算。
 * @param {Shot} s @param {number} prox 幾公尺 @param {readonly Unit[]} units @returns {{ tau: number, at: number[] } | null}
 */
export function brush(s, prox, units) {
  let best = /** @type {{ tau: number, at: number[] } | null} */ (null); const run = dist(s.pos, s.prev);
  for (const u of units) {
    if (!u.entered || u.left !== null || u.id === s.by || u.body.life === 'gone') continue; const b = u.body, r = b.reach + run + prox + dist(b.pos, b.prevPos); if (dist(s.pos, b.pos) > r) continue;
    // 離外殼多遠沿著一段直線是凸的，三分法找最小
    const at = (/** @type {number} */ t) => { for (let i = 0; i < 3; i++) P[i] = b.pos[i] + s.prev[i] + (s.pos[i] - s.prev[i]) * t - (b.prevPos[i] + (b.pos[i] - b.prevPos[i]) * t); return toHull(P, b); };
    let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const x = lo + (hi - lo) / 3, y = hi - (hi - lo) / 3; if (at(x) <= at(y)) hi = y; else lo = x; } const t = (lo + hi) / 2, d = at(t); if (d < s.near) s.near = d;
    if (d < prox && t < 0.999 && (!best || t < best.tau)) best = { tau: t, at: [0, 1, 2].map(i => s.prev[i] + (s.pos[i] - s.prev[i]) * t) };
  }
  return best;
}
