// 快撞地了就自己拉起：先看照現在的彎飛下去會不會撞，會就挑一條避得開、爬最少的路；脫離危險就把爬升收回平飛。
// 電腦駕駛一直開著；玩家坐著時看「自動拉起」有沒有開，直接搖桿不介入。
import { clamp, wrap } from '../core/geom.js';
import { canPull, holdG, move } from './body.js';
/** @typedef {import('./body.js').Body} Body */ /** @typedef {import('./body.js').Seen} Seen */ /** @typedef {import('./body.js').Move} Move */
/** @typedef {ReturnType<typeof openPull>} Pull */
/** `on`＝正在拉；`pick`＝選了哪一條，-1 還沒選；`next`＝幾秒時重選；`count`＝拉過幾次 */
export const openPull = () => ({ on: false, count: 0, sec: 0, far: 0, pick: -1, n: 0, next: 0 });
/** 要試的路：［坡度，最多幾 G；0＝這架的上限］ */
const WAYS = [[0, 0], [0, 4], [0.6, 0], [-0.6, 0], [1.05, 0], [-1.05, 0], [1.3, 0], [-1.3, 0], [0.6, 4.5], [-0.6, 4.5]];
/** 全程離地至少幾公尺 */
const CLEAR = 12;
const P = [0, 0, 0], V = [0, 0, 0];
/** @param {any} world @param {number} x @param {number} z */
export const floor = (world, x, z) => Math.max(0, world.height(x, z));

/** 照現在的彎往前推幾秒，會不會碰到地 @param {Body} s @param {number} far @param {any} world */
function hits(s, far, world) {
  const a = s.acc, v = s.vel, p = s.pos; for (let t = 0.5; t <= far + 0.01; t += 0.5) { const m = Math.min(t, 1.5), k = 0.4 * m * m + (t > 1.5 ? 0.96 * (t - 1.5) : 0); if (p[1] + v[1] * t + clamp(a[1], -40, 40) * k - floor(world, p[0] + v[0] * t + clamp(a[0], -40, 40) * k, p[2] + v[2] * t + clamp(a[2], -40, 40) * k) < 8 + 3 * t) return true; }
  return false;
}
/** 每條路往前推，挑避得開、爬最少的；上一條還行就沿用，不左右抖 @param {Body} s @param {Pull} u @param {Seen} e @param {any} world */
function choose(s, u, e, world) {
  if (u.pick >= 0 && s.t < u.next) return; u.next = s.t + 0.1; const top = canPull(s, e) * 0.95, h = 0.25; let best = -1, bestS = 0, safe = -1, safeC = -Infinity, keep = false, keepS = 0;
  for (let i = 0; i < WAYS.length; i++) {
    const [b, most] = WAYS[i], n = Math.min(most || s.k.maxG, top), cb = Math.cos(b), sb = Math.sin(b); let clear = 1e9, peak = s.pos[1]; for (let j = 0; j < 3; j++) { P[j] = s.pos[j]; V[j] = s.vel[j]; }
    for (let t = h; t <= Math.max(3.5, u.far) + 0.01; t += h) {
      const v = Math.hypot(V[0], V[1], V[2]); if (t > 0.3) {
        const x = V[0] / v, y = V[1] / v, z = V[2] / v; let ux = -x * y, uy = 1 - y * y, uz = -z * y; const l = Math.hypot(ux, uy, uz); if (l < 1e-3) { ux = 0; uy = 1; uz = 0; } else { ux /= l; uy /= l; uz /= l; }
        const a = n * 9.81 * h; V[0] += a * (ux * cb + (y * uz - z * uy) * sb); V[1] += a * (uy * cb + (z * ux - x * uz) * sb) - 9.81 * h; V[2] += a * (uz * cb + (x * uy - y * ux) * sb); const r = v / Math.hypot(V[0], V[1], V[2]); V[0] *= r; V[1] *= r; V[2] *= r;
      }
      for (let j = 0; j < 3; j++) P[j] += V[j] * h; clear = Math.min(clear, P[1] - floor(world, P[0], P[2]) - CLEAR); peak = Math.max(peak, P[1]);
    }
    const score = peak - s.pos[1] + 60 * Math.abs(b) + 40 * Math.abs(wrap(b - e.bank)) + (most ? 20 : 0);
    if (clear >= 0 && (best < 0 || score < bestS)) { best = i; bestS = score; } if (clear > safeC) { safe = i; safeC = clear; } if (i === u.pick && clear >= 0) { keep = true; keepS = score; }
  }
  if (!(keep && keepS <= bestS + 50)) u.pick = best >= 0 ? best : safe; u.n = Math.min(WAYS[u.pick][1] || s.k.maxG, top);
}
/** @param {Body} s @param {Pull} u @param {Seen} e @param {Move} m @param {any} world @param {boolean} take 玩家自己正在拉 @param {number} dt @returns {Move} 沒事就是原來那一份 */
export function pullUp(s, u, e, m, world, take, dt) {
  if (!m.pullup || s.gear || e.V <= 60) { u.on = false; return m; }
  const agl = s.pos[1] - floor(world, s.pos[0], s.pos[2]); u.far = Math.min(5, 2.5 + clamp(-s.vel[1] / 60, 0, 1) + (agl > 250 ? 2 : 0)); const hit = hits(s, u.far, world);
  if (!hit && !u.on) return m; if (!u.on) { u.on = true; u.count++; u.pick = -1; u.sec = 0; } u.sec += dt;
  const keep = { throttle: m.throttle, brake: m.brake };
  if (!hit && e.gamma > -0.03) { if (e.gamma < 0.06 || take || u.sec > 6) { u.on = false; return m; } return move({ ...keep, bank: 0, n: Math.max(0.3, holdG(e, -e.gamma * 1.2)), rollRate: 2.6 }); }
  choose(s, u, e, world); return move({ ...keep, bank: WAYS[u.pick][0], n: u.n, rollRate: 2.6, urgent: true });
}
