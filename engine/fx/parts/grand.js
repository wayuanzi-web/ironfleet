// 最大的那幾種爆炸才用得到的：火柱、煙柱的柱身、蕈狀雲的頂。一片一片都是同一批粒子，只是升得高、留得久。
// 三樣接在一起：火柱往上竄、冷成黑煙；柱身從底下一直送煙；頂端翻捲、越升越慢。船要看得到，所以底下只有柱身那麼寬。
import { SMOKE, smoke } from '../director/colors.js';
import { roll, tongue } from './fire.js';
import { TAU, cone, cos, count, max, min, puff, rgb, sin, sqrt } from './kit.js';
/** @typedef {import('../director/parts.js').Kind} Kind */

/** 藥在燒：黃褐 */ const BROWN = [0.17, 0.112, 0.045];
/** 柱身在第 `u` 成高的地方多粗（中段是 1）：柱腳略收，靠近雲頂慢慢往外張開，才接得上去 @param {number} u */
const girth = u => 0.62 + 0.38 * min(1, u / 0.3) + 2.2 * min(1.2, max(0, (u - 0.4) / 0.4)) ** 2;
/** @type {Readonly<Record<string, Kind>>} */
export const GRAND = {
  // 火柱：中間白黃、往上往外一路轉橘、暗紅，外圈一出來就冷成黑煙。大團打底、小團鋪在外面翻捲，火舌把邊撕開，才不會一顆一顆
  column: { run: 'flow', make(c, a, t, age, i) {
    const H = a.up ?? c.z.columnM, w = c.z.ballM * (a.size ?? 0.45), { p, v } = c.src(t), sec = 0.9 + H / 260, old = min(1, age / max(a.dur ?? 3, 0.1)), sort = i % 6, core = sort < 2, rim = sort > 3, d = cone(c.rnd, c.dir, core ? 0.05 : 0.1), k = 0.9, vy = H * k * (1 - 0.45 * old) * (core ? 0.72 + 0.34 * c.rnd() : rim ? 0.3 + 0.55 * c.rnd() : 0.55 + 0.45 * c.rnd());
    const g = c.rnd() * TAU, r = w * (core ? 0.3 * sqrt(c.rnd()) : rim ? 0.75 + 0.35 * c.rnd() : 0.4 + 0.35 * c.rnd()), size = core ? 1.05 : rim ? 0.35 + 0.25 * c.rnd() : 0.6 + 0.25 * c.rnd(), out = rim ? w * 0.35 : 0;
    const at = { t, x: p[0] + cos(g) * r, y: p[1] + c.rnd() * vy * (c.every ?? 0), z: p[2] + sin(g) * r, vx: v[0] + d[0] * vy + cos(g) * out, vy: d[1] * vy, vz: v[2] + d[2] * vy + sin(g) * out, k, rise: H * 0.2, q: 0.12 };
    // 有貼圖序列就用它當火：少幾顆、每顆大，自己翻捲、燒完變黑煙；外圈的黑煙團塊照舊
    const seq = rim ? null : c.roll('powder');
    // 每顆大小不一、前後左右錯開，順著往上衝的方向拉長：一顆壓著下一顆的腰，遠看才是一整條火，不是一串珠子
    if (seq) { if (i % 3 === 0) { const o = w * 1.1 * sqrt(c.rnd()), e = i * 2.4, R = (w * 1.3 + H * 0.05) * (0.5 + 0.6 * c.rnd()); roll(c, 'powder', seq, sec * (0.46 + 0.4 * c.rnd()), R, { ...at, x: p[0] + cos(e) * o * 0.55, z: p[2] + sin(e) * o * 0.55, vx: at.vx + cos(e) * o * k, vz: at.vz + sin(e) * o * k, len: R * (0.75 + 0.5 * c.rnd()) / max(vy, 1), heat: (0.56 + 0.2 * c.rnd()) * (1 - 0.5 * old), ...rgb(SMOKE.oil) }, 'hold'); } if (i % 3 === 1) tongue(c, { t, life: 0.55 + 0.5 * c.rnd(), x: at.x, y: at.y + w, z: at.z, heat: 1.5 }, d, min(vy * 0.6, w * (1.8 + c.rnd())), w * (0.3 + 0.25 * c.rnd()), v); return; }
    puff(c, { ...at, life: sec * (core ? 1.4 + c.rnd() : 1.3 + 1.1 * c.rnd()), s0: w * size, s1: (w * (1.7 + c.rnd()) + H * 0.06) * (core ? 1 : 0.4 + 0.5 * size), spin: (c.rnd() - 0.5) * (rim ? 2.4 : 1), ...rgb(SMOKE.oil, core ? 1 : 1 + 1.4 * c.rnd()), a: core ? 0.9 : 0.96, in: 0.02, fade: 1, heat: (core ? 2 : rim ? 1.2 : 1.5) - 0.4 * old, cool: sec * (core ? 0.55 : rim ? 0.3 : 0.42) * (1 + 0.45 * sin(t * 4.1 + g * 2)), grip: 0.3 }, 'hold');
    if (sort % 3 === 1) tongue(c, { t, life: 0.55 + 0.5 * c.rnd(), x: at.x, y: at.y + w, z: at.z, heat: 1.5 }, d, min(vy * 0.6, w * (1.8 + c.rnd())), w * (0.3 + 0.25 * c.rnd()), v);
  } },
  // 柱身：底下細、一團頂一團往上送。燒完以後底下不再冒，柱腳跟著離開海面
  stem: { run: 'flow', make(c, a, t, age, i) {
    // 只送到柱子的下半截，越高越粗，粗細和 `cap` 那一根柱身在同一個高度一樣，兩段才接得起來
    const w = c.z.ballM * (a.size ?? 0.6), dur = a.dur ?? 40, old = min(1, age / dur), hi = a.up ?? 1500, life = (a.life ?? 42) * (0.7 + 0.6 * c.rnd()), { p, v } = c.src(t), g = c.rnd() * TAU, q = sqrt(c.rnd()), r = w * 0.55 * q, lift = max(0, age - dur * 0.6) * hi * 0.01, wide = 1 - 0.35 * old, drift = w * 0.055 * q;
    puff(c, { t, life, x: p[0] + cos(g) * r + c.wind[0] * lift * 0.02, y: p[1] + w * (0.7 + 0.5 * c.rnd()) + lift + c.rnd() * (c.every ?? 0) * 110, z: p[2] + sin(g) * r + c.wind[2] * lift * 0.02, vx: v[0] * 0.3 + cos(g) * w * 0.22, vy: (30 + 130 * (1 - old) ** 3) * (0.7 + 0.5 * c.rnd()), vz: v[2] * 0.3 + sin(g) * w * 0.22, wx: c.wind[0] * 0.55 + cos(g) * drift, wz: c.wind[2] * 0.55 + sin(g) * drift, k: 0.5, rise: hi * (0.3 + 0.5 * c.rnd()), q: 0.04, s0: w * (0.65 + 0.5 * c.rnd()) * wide, s1: w * (2 + 1.6 * c.rnd()), spin: (i % 2 ? 1 : -1) * (0.06 + 0.16 * c.rnd()), ...rgb(smoke(a.color ?? 'he', c.q.mat), 0.45 + 0.5 * c.rnd()), a: 0.95 * (1 - 0.45 * old), in: 0.012, fade: 0.9, heat: age < 5 ? 1.15 * (1 - age / 5) : 0, cool: 1.4 }, 'hold');
  } },
  // 要爆之前的煙：先是黑的，越接近越黃褐、越濃；被滅掉就轉灰、轉白汽、越來越少
  brew: { run: 'flow', make(c, a, t) {
    const w = min(13, c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), near = min(1, max(0, (32 - (c.until - t)) / 18)), hot = c.hot, { p, v } = c.src(t), life = (a.life ?? 9) * (0.6 + 0.7 * c.rnd()); if (c.rnd() > 0.45 + 0.4 * near || (hot < 1 && c.rnd() > 0.25 + hot)) return;
    const mix = (/** @type {readonly number[]} */ x, /** @type {readonly number[]} */ y, /** @type {number} */ k) => x.map((q, i) => q + (y[i] - q) * k), col = hot < 1 ? mix(SMOKE.grey, SMOKE.steam, 1 - hot) : mix(SMOKE.oil, BROWN, near * (0.6 + 0.5 * c.rnd())), g = c.rnd() * TAU, r = w * 0.55;
    puff(c, { t, life, x: p[0] + cos(g) * r, y: p[1] + w * 0.1, z: p[2] + sin(g) * r, vx: v[0] * 0.4, vy: 3 + 9 * near, vz: v[2] * 0.4, k: 0.8, rise: (a.up ?? 60) * (0.6 + 0.7 * c.rnd()), q: 0.16, s0: w * 0.24, s1: w * (1 + 0.8 * near) * (0.8 + 0.5 * c.rnd()), spin: (c.rnd() - 0.5) * 0.6, ...rgb(col, 0.75 + 0.4 * c.rnd()), a: 0.55 + 0.35 * near, in: 0.05, fade: 1.1 });
  } },
  // 大火裡偶爾一聲小爆：只有最高那一級
  pops: { run: 'flow', make(c, a, t) {
    if ((c.q.fire ?? 0) <= 0.85 || c.rnd() > 0.35) return; const { p } = c.src(t), w = (c.q.sizeM ?? 6) * 1.2; c.child(a.kind ?? 'blast.small', [p[0] + (c.rnd() - 0.5) * w, p[1] + 0.5, p[2] + (c.rnd() - 0.5) * w], t, { chargeKg: 1 + 5 * c.rnd() });
  } },
  // 蕈狀雲的頂：接在火柱頂端長出來，一圈往外、往下翻，越升越慢。高度照經典版：3 秒約 0.8、12 秒約 1.4、40 秒約 2.6 公里
  cap: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 80, 8), up = (a.up ?? 1) * c.z.columnM / 592, life = a.dur ?? 240, { p } = c.src(t), col = smoke(a.color ?? 'he', c.q.mat), k = 0.55;
    for (let i = 0; i < n; i++) {
      // 外圈低、中間高；出生的地方在火柱裡，往上一路張開
      const u = (i + 0.5) / n, g = i * 2.4 + c.rnd(), rim = sqrt(u), late = 0.7 + 2.3 * c.rnd(), top = (1.05 - 0.3 * rim ** 3) * up, y0 = (300 + 170 * late) * top * (0.72 + 0.28 * c.rnd()), size = (60 + 34 * c.rnd()) * up * (1.15 - 0.25 * rim), out = 300 * up * rim * (0.8 + 0.4 * c.rnd());
      puff(c, { t: t + late, life: life * (0.65 + 0.6 * c.rnd()), x: p[0] + cos(g) * out * 0.12, y: p[1] + y0, z: p[2] + sin(g) * out * 0.12, vx: cos(g) * out * k, vy: max(20, 1010 * top - y0) * k * 0.9, vz: sin(g) * out * k, wx: c.wind[0] + cos(g) * rim * 9 * up, wz: c.wind[2] + sin(g) * rim * 9 * up, k, rise: 2500 * top, q: 0.025, s0: size, s1: size * (4.6 + 1.6 * c.rnd()), spin: (c.rnd() - 0.5) * 0.12, ...rgb(col, 0.45 + 0.8 * c.rnd()), a: 0.97, in: 0.004, fade: 0.8, heat: 1.55 - 0.45 * rim, cool: (1.9 + 0.5 * c.rnd()) * (1.1 - 0.4 * rim) }, 'hold');
    }
    // 柱身：從船上一路接到頂，和頂一起拉長、一起變粗。一圈一圈錯開、大小不一，柱子才是一整條，不是一顆疊一顆；被風推的多寡照高度，柱腳留在船上
    for (let i = 0, m = count(c, (a.n ?? 64) * 1.8, 16), w = c.z.ballM * 1.6; i < m; i++) {
      const u = 0.03 + 0.89 * (i + c.rnd()) / m, late = 0.9 + 2.4 * c.rnd(), top = u * up, y0 = (300 + 170 * late) * top, g = i * 2.4 + c.rnd(), q = sqrt(c.rnd()), thin = min(1, girth(u)), wide = girth(u), r = w * 0.62 * q * thin, open = w * 0.62 * q * (wide - thin), drift = w * wide * 0.028 * q, size = w * (0.36 + 0.5 * c.rnd()) * (0.45 * thin + 0.55 * wide);
      puff(c, { t: t + late, life: life * (0.55 + 0.5 * c.rnd()), x: p[0] + cos(g) * r, y: p[1] + y0, z: p[2] + sin(g) * r, vx: cos(g) * (open * k + drift), vy: max(5, 1010 * top - y0) * k * 0.9, vz: sin(g) * (open * k + drift), wx: c.wind[0] * u + cos(g) * drift, wz: c.wind[2] * u + sin(g) * drift, k, rise: 2500 * top, q: 0.025, s0: size, s1: size * (4.2 + 1.2 * c.rnd()), spin: (c.rnd() - 0.5) * 0.14, ...rgb(col, 0.5 + 0.45 * c.rnd()), a: 0.96, in: 0.006, fade: 0.8, heat: 1.35, cool: (1.3 + 0.9 * u) * (0.85 + 0.3 * c.rnd()) }, 'hold');
    }
  } },
};
