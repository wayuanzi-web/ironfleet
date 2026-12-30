// 煙與塵：爆炸煙、煙柱、拖煙、蒸汽、貼地的塵環。全部跟同一個風走。
import { SMOKE, smoke } from '../director/colors.js';
import { blaze } from '../director/size.js';
import { TAU, cone, cos, count, max, min, puff, rgb, sin } from './kit.js';
/** @typedef {import('../director/parts.js').Kind} Kind */

/** @type {Readonly<Record<string, Kind>>} */
export const SMOKES = {
  // 爆炸煙：大團帶小團，往外翻、慢慢停、往上飄，越散越薄。`fuel`＝從火裡翻出來，剛出來還是燒著的
  puff: { run: 'once', make(c, a, t) {
    const n = count(c, (a.n ?? 12) * 1.4, 3), life = a.dur ?? 12, R = max(c.z.ballM, 0.3) * (a.size ?? 1), col = smoke(a.color ?? 'he', c.q.mat), { p, v } = c.src(t), side = a.along === 'dir', rise = a.up ?? c.z.topM * 0.6;
    // 火球用貼圖序列時自己會燒成煙：這裡的煙等它冷下來，一團一團慢慢接上去
    const wait = c.ball && !side && (a.t ?? 0) < c.z.ballSec * 0.5 && /^(he|oil)$/.test(a.color ?? 'he') && c.roll(c.ball) ? c.z.ballSec : 0;
    for (let i = 0; i < n; i++) {
      const big = i % 3 === 0, d = side ? cone(c.rnd, c.dir, 0.4) : cone(c.rnd, c.dir, 1.6), s = R * (side ? 3 : 1.5) * (0.3 + 0.8 * c.rnd()), at = R * (big ? 0.35 : 0.6) * c.rnd(), size = big ? 1.25 : 0.75;
      puff(c, { t: t + wait * (0.3 + 0.9 * i / n) + c.rnd() * 0.12 * min(1, life / 4), life: life * (0.55 + 0.65 * c.rnd()), x: p[0] + d[0] * at, y: p[1] + d[1] * at, z: p[2] + d[2] * at, vx: v[0] * 0.2 + d[0] * s, vy: v[1] * 0.2 + d[1] * s, vz: v[2] * 0.2 + d[2] * s, k: 1.5, rise: rise * (0.35 + 0.85 * c.rnd()), q: 1.6 / life, s0: R * 0.5 * size, s1: R * (1.25 + 0.7 * c.rnd()) * size, spin: (c.rnd() - 0.5) * 0.5, ...rgb(col, 0.75 + 0.5 * c.rnd()), a: a.power ?? 0.85, in: wait ? min(0.3, 1.1 * wait / life) : 0.04, fade: 1.15, ...(a.fuel ? { heat: a.fuel * (0.8 + 0.4 * c.rnd()) * (wait ? 0.4 : 1), cool: c.z.ballSec * (0.4 + 0.3 * c.rnd()) } : {}) }, life >= 10 ? 'hold' : undefined);
    }
  } },
  // 煙柱：底下細而濃、一團頂一團，越高越寬越淡，跟著風歪過去
  pillar: { run: 'flow', make(c, a, t, _age, i) {
    const f = c.q.fire, [, tall, thick] = f === undefined ? [0, a.up ?? 120, 0.9] : blaze(f), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), life = a.life ?? 14, { p, v } = c.src(t), hi = min(tall, a.up ?? 1e9), col = f !== undefined && f <= 0.2 ? SMOKE.grey : smoke(a.color ?? 'oil', c.q.mat); if (thick <= 0) return;
    // 升得快、冒得慢就會斷成一球一球：中間補幾團，底下那一團也放大到接得起來
    const every = c.every ?? 0.3, climb = (2 + hi * 0.03 + hi * 1.7 / life) * every, m = max(c.near ? 2 : 1, min(3, Math.ceil(climb / (w * 0.7)))), s = max(w * 0.55, climb / m * 0.75);
    for (let j = 0; j < m; j++) { const big = j === 0, g = c.rnd() * TAU, r = w * (big ? 0.2 : 0.42) * c.rnd(), size = big ? 1 : 0.62; puff(c, { t: t + every * j / m, life: life * (0.65 + 0.6 * c.rnd()), x: p[0] + cos(g) * r, y: p[1] + w * (0.35 + 0.3 * c.rnd()), z: p[2] + sin(g) * r, vx: v[0] * 0.7 + cos(g) * w * 0.25, vy: v[1] * 0.5 + 2 + hi * 0.03, vz: v[2] * 0.7 + sin(g) * w * 0.25, k: 0.9, rise: hi * (0.5 + 0.6 * c.rnd()), q: 1.7 / life, s0: s * (big ? 1 : 0.8), s1: (s + w * 0.35 + hi * (0.09 + 0.07 * c.rnd())) * size, spin: (i % 2 ? 1 : -1) * (0.1 + 0.25 * c.rnd()), ...rgb(col, 0.75 + 0.5 * c.rnd()), a: min(0.97, (a.power ?? 0.75) * 1.2) * thick, in: 0.025, fade: 0.95 }, 'hold'); }
  } },
  // 一條帶子：飛機的煙、火箭的煙、漏的冷卻液。釘在世界裡，自己開走
  ribbon: { run: 'flow', make(c, a, t) {
    const { p, v } = c.src(t), life = a.dur && a.life === undefined ? a.dur : a.life ?? 5, w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 0.35), f = c.q.fire ?? 1, gap = c.gap ?? 0;
    puff(c, { t, life: life * (0.8 + 0.4 * c.rnd()), x: p[0], y: p[1], z: p[2], vx: v[0] * 0.12 + (c.rnd() - 0.5) * w, vy: v[1] * 0.12 + (c.rnd() - 0.5) * w, vz: v[2] * 0.12 + (c.rnd() - 0.5) * w, k: 2.2, rise: a.up ?? w, q: 0.5, s0: max(w * 0.55, gap * 0.75), s1: max(w * (a.wide ?? 4), gap), ...rgb(smoke(a.color ?? 'grey', c.q.mat), 0.8 + 0.4 * c.rnd()), a: (a.power ?? 0.6) * min(1, 0.35 + f), in: 0.03, fade: 1.1 });
  } },
  steam: { run: 'flow', make(c, a, t) {
    const { p, v } = c.src(t), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), life = a.life ?? 3, d = cone(c.rnd, c.dir, a.wide ?? 0.25), sp = a.speed ?? 6 + w * 2;
    puff(c, { t, life: life * (0.6 + 0.8 * c.rnd()), x: p[0] + (c.rnd() - 0.5) * w * 0.4, y: p[1], z: p[2] + (c.rnd() - 0.5) * w * 0.4, vx: v[0] * 0.6 + d[0] * sp, vy: v[1] * 0.6 + d[1] * sp, vz: v[2] * 0.6 + d[2] * sp, k: 1.4, rise: a.up ?? w * 2, q: 0.8, s0: w * 0.28, s1: w * (1.4 + 0.9 * c.rnd()), spin: (c.rnd() - 0.5) * 1.4, ...rgb(smoke(a.color ?? 'steam', c.q.mat)), a: a.power ?? 0.55, in: 0.04, fade: 1.3 });
  } },
  // 貼著地面往外滾的塵環
  dirt: { run: 'once', make(c, a, t) {
    const n = count(c, (a.n ?? 16) * 2, 5), R = max(c.z.ballM * 2.6, 0.6) * (a.size ?? 1), life = a.dur ?? 9, col = smoke(a.color ?? 'mat', c.q.mat), { p } = c.src(t);
    for (let i = 0; i < n; i++) { const g = (i + c.rnd()) / n * TAU, s = R * (0.9 + 1.1 * c.rnd()); puff(c, { t: t + 0.05 + c.rnd() * 0.25, life: life * (0.5 + 0.7 * c.rnd()), x: p[0] + cos(g) * R * 0.2, y: c.floor + R * 0.08, z: p[2] + sin(g) * R * 0.2, vx: cos(g) * s * 1.6, vy: R * 0.12, vz: sin(g) * s * 1.6, k: 1.7, rise: R * (0.06 + 0.24 * c.rnd() ** 2), q: 0.5, s0: R * 0.14, s1: R * (0.5 + 0.45 * c.rnd()), spin: (c.rnd() - 0.5) * 0.8, ...rgb(col, 0.75 + 0.5 * c.rnd()), a: (a.power ?? 0.7) * (0.4 + 0.35 * c.rnd()), in: 0.05, fade: 1.3 }, life >= 10 ? 'hold' : undefined); }
  } },
};
