// 最大的那幾種爆炸才用得到的：火柱、煙柱的柱身、蕈狀雲的頂。一片一片都是同一批粒子，只是升得高、留得久。
// 三樣接在一起：火柱往上竄、冷成黑煙；柱身從底下一直送煙；頂端翻捲、越升越慢。船要看得到，所以底下只有柱身那麼寬。
import { SMOKE, smoke } from '../director/colors.js';
import { TAU, cone, cos, count, max, min, puff, rgb, sin, sqrt } from './kit.js';
/** @typedef {import('../director/parts.js').Kind} Kind */

/** 藥在燒：黃褐 */ const BROWN = [0.17, 0.112, 0.045];
/** @type {Readonly<Record<string, Kind>>} */
export const GRAND = {
  // 火柱：中間是燒著的、外圈一出來就冷成黑煙，越往上黑的越多
  column: { run: 'flow', make(c, a, t, age, i) {
    const H = a.up ?? c.z.columnM, w = c.z.ballM * (a.size ?? 0.45), { p, v } = c.src(t), sec = 0.9 + H / 260, old = min(1, age / max(a.dur ?? 3, 0.1)), core = i % 5 < 3, d = cone(c.rnd, c.dir, core ? 0.05 : 0.09), k = 0.9, vy = H * k * (1 - 0.45 * old) * (core ? 0.72 + 0.34 * c.rnd() : 0.35 + 0.6 * c.rnd());
    const g = c.rnd() * TAU, r = w * (core ? 0.42 * sqrt(c.rnd()) : 0.5 + 0.35 * c.rnd()), size = core ? 0.9 : 0.95;
    puff(c, { t, life: sec * (core ? 1.3 + c.rnd() : 2.2 + 1.8 * c.rnd()), x: p[0] + cos(g) * r, y: p[1] + c.rnd() * vy * (c.every ?? 0), z: p[2] + sin(g) * r, vx: v[0] + d[0] * vy, vy: d[1] * vy, vz: v[2] + d[2] * vy, k, rise: H * 0.2, q: 0.12, s0: w * size, s1: (w * (1.6 + c.rnd()) + H * 0.06) * (core ? 0.9 : 1.15), spin: (c.rnd() - 0.5) * 1.2, ...rgb(SMOKE.oil, core ? 1 : 1 + 1.6 * c.rnd()), a: 0.96, in: 0.02, fade: 1, heat: core ? 1.55 - 0.4 * old : 1, cool: sec * (core ? 0.45 : 0.16), grip: 0.3 }, 'hold');
  } },
  // 柱身：底下細、一團頂一團往上送。燒完以後底下不再冒，柱腳跟著離開海面
  stem: { run: 'flow', make(c, a, t, age, i) {
    const w = c.z.ballM * (a.size ?? 0.6), dur = a.dur ?? 40, old = min(1, age / dur), hi = a.up ?? 1500, life = (a.life ?? 80) * (0.7 + 0.6 * c.rnd()), { p, v } = c.src(t), g = c.rnd() * TAU, r = w * 0.45 * sqrt(c.rnd()), lift = max(0, age - dur * 0.6) * hi * 0.01, wide = 1 - 0.35 * old;
    puff(c, { t, life, x: p[0] + cos(g) * r + c.wind[0] * lift * 0.02, y: p[1] + w * (0.7 + 0.5 * c.rnd()) + lift + c.rnd() * (c.every ?? 0) * 110, z: p[2] + sin(g) * r + c.wind[2] * lift * 0.02, vx: v[0] * 0.3 + cos(g) * w * 0.22, vy: (30 + 130 * (1 - old) ** 3) * (0.7 + 0.5 * c.rnd()), vz: v[2] * 0.3 + sin(g) * w * 0.22, k: 0.5, rise: hi * (0.45 + 0.65 * c.rnd()), q: 0.04, s0: w * (i % 3 ? 0.85 : 1.15) * wide, s1: w * 3 + hi * (0.09 + 0.07 * c.rnd()), spin: (i % 2 ? 1 : -1) * (0.06 + 0.16 * c.rnd()), ...rgb(smoke(a.color ?? 'he', c.q.mat), 0.35 + 0.75 * c.rnd()), a: 0.95 * (1 - 0.45 * old), in: 0.012, fade: 0.9, heat: age < 5 ? 1.15 * (1 - age / 5) : 0, cool: 1.4, grip: 0.55 }, 'hold');
  } },
  // 要爆之前的煙：先是黑的，越接近越黃褐、越濃；被滅掉就轉灰、轉白汽、越來越少
  brew: { run: 'flow', make(c, a, t) {
    const w = min(13, c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), near = min(1, max(0, (32 - (c.until - t)) / 18)), hot = c.hot, { p, v } = c.src(t), life = (a.life ?? 9) * (0.6 + 0.7 * c.rnd()); if (c.rnd() > 0.45 + 0.4 * near || (hot < 1 && c.rnd() > 0.25 + hot)) return;
    const mix = (/** @type {readonly number[]} */ x, /** @type {readonly number[]} */ y, /** @type {number} */ k) => x.map((q, i) => q + (y[i] - q) * k), col = hot < 1 ? mix(SMOKE.grey, SMOKE.steam, 1 - hot) : mix(SMOKE.oil, BROWN, near * (0.6 + 0.5 * c.rnd())), g = c.rnd() * TAU, r = w * 0.55;
    puff(c, { t, life, x: p[0] + cos(g) * r, y: p[1] + w * 0.1, z: p[2] + sin(g) * r, vx: v[0] * 0.4, vy: 3 + 9 * near, vz: v[2] * 0.4, k: 0.8, rise: (a.up ?? 60) * (0.6 + 0.7 * c.rnd()), q: 0.16, s0: w * 0.24, s1: w * (1 + 0.8 * near) * (0.8 + 0.5 * c.rnd()), spin: (c.rnd() - 0.5) * 0.6, ...rgb(col, 0.75 + 0.4 * c.rnd()), a: 0.55 + 0.35 * near, in: 0.05, fade: 1.1 });
  } },
  // 蕈狀雲的頂：接在火柱頂端長出來，一圈往外、往下翻，越升越慢。高度照經典版：3 秒約 0.8、12 秒約 1.4、40 秒約 2.6 公里
  cap: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 44, 5), up = (a.up ?? 1) * c.z.columnM / 592, life = a.dur ?? 240, { p } = c.src(t), col = smoke(a.color ?? 'he', c.q.mat), k = 0.55;
    for (let i = 0; i < n; i++) {
      // 外圈低、中間高；出生的地方在火柱裡，往上一路張開
      const u = (i + 0.5) / n, g = i * 2.4 + c.rnd(), rim = sqrt(u), late = 0.7 + 2.3 * c.rnd(), top = (1.04 - 0.36 * rim * rim) * up, y0 = (300 + 170 * late) * top * (0.72 + 0.28 * c.rnd()), size = (52 + 26 * c.rnd()) * up * (1.15 - 0.25 * rim), out = 115 * up * rim * (0.8 + 0.4 * c.rnd());
      puff(c, { t: t + late, life: life * (0.65 + 0.6 * c.rnd()), x: p[0] + cos(g) * out * 0.22, y: p[1] + y0, z: p[2] + sin(g) * out * 0.22, vx: cos(g) * out * k, vy: max(20, 1010 * top - y0) * k * 0.9, vz: sin(g) * out * k, wx: c.wind[0] + cos(g) * rim * 5 * up, wz: c.wind[2] + sin(g) * rim * 5 * up, k, rise: 2500 * top, q: 0.025, s0: size, s1: size * (4.6 + 1.6 * c.rnd()), spin: (c.rnd() - 0.5) * 0.12, ...rgb(col, 0.45 + 0.8 * c.rnd()), a: 0.97, in: 0.004, fade: 0.8, heat: 1.3 - 0.4 * rim, cool: 1.4 + 1.4 * c.rnd() }, 'hold');
    }
  } },
};
