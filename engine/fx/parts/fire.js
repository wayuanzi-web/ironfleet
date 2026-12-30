// 光與火：閃、火球、火柱、火焰、噴火、貼著機身的火、火星。
import { LIGHT, SMOKE } from '../director/colors.js';
import { blaze } from '../director/size.js';
import { KIND, birth } from '../draw/pool.js';
import { ROLLS } from '../draw/sheets.js';
import { G, TAU, any3, cone, count, glow, max, min, puff, rgb, sqrt } from './kit.js';
/** @typedef {import('../director/parts.js').Kind} Kind */
/** @typedef {import('../director/parts.js').Ctx} Ctx */

/** 一條火舌：往 `d` 竄，`tall` 多高、`wide` 多寬 @param {Ctx} c @param {any} o @param {readonly number[]} d @param {number} tall @param {number} wide @param {readonly number[]} v */
function tongue(c, o, d, tall, wide, v) {
  const sp = tall * 0.55 / o.life;
  c.add(birth({ kind: KIND.flame, vx: v[0] + d[0] * sp, vy: v[1] + d[1] * sp, vz: v[2] + d[2] * sp, wx: v[0] + d[0] * sp + c.wind[0] * 0.5, wy: v[1] + d[1] * sp, wz: v[2] + d[2] * sp + c.wind[2] * 0.5, k: 1.5, len: max(0.02, (tall * 0.5 - wide) / max(sp, 0.1)), s0: wide * c.fat, s1: wide * 0.8 * c.fat, r: 1, gr: 1, b: 1, a: 0.95, in: 0.18, fade: 0.8, heat: 1.05 + 0.25 * c.rnd(), cool: o.life * 2.5, seed: c.rnd(), ...o }));
}

/**
 * 一顆貼圖序列的火球：自己長大、往上翻、燒完變煙。`sec` 是算式的火球秒數，`R` 是燒得最大時的半徑
 * @param {Ctx} c @param {'he' | 'fuel' | 'powder'} kind @param {import('../draw/sheets.js').Roll} r @param {number} sec @param {number} R @param {any} o
 */
export function roll(c, kind, r, sec, R, o) { puff(c, { kind: KIND.roll + ROLLS.indexOf(kind), life: sec * r.sec, s0: R / c.fat, s1: R / c.fat, rot: (c.rnd() - 0.5) * (kind === 'he' ? 2.2 : 0.7), spin: (c.rnd() - 0.5) * 0.12 / sec, a: 0.985, in: 0.004, fade: 0.7, heat: 1, cool: 1e6, k: 3 / sec, grip: 0.35, ...o }); }

/** @type {Readonly<Record<string, Kind>>} */
export const FIRE = {
  // 爆炸的第一瞬間：一個刺眼的亮心、一圈光暈，加上幾條不規則的亮刺，不是一個圓盤
  flash: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), size = 2.6 * max(c.z.ballM / 2.2, 0.15) * (a.size ?? 1) * 1.6, sec = a.dur ?? 0.08, calm = c.calmFlash(size), color = a.color === 'white' ? LIGHT.white : LIGHT.flash;
    c.add(glow(c, t, p, size * (calm < 1 ? 0.6 : 1.15), sec, color, (a.power ?? 5) * calm), 'own'); c.add(glow(c, t, p, size * 0.42, sec * 1.6, LIGHT.white, 11 * calm), 'own');
    if (calm === 1) for (let i = 0, n = c.near ? 5 : 2; i < n; i++) { const d = cone(c.rnd, c.dir, 1.5), l = size * (0.25 + 0.35 * c.rnd()), s = l / max(sec, 0.04); c.add(birth({ kind: KIND.spark, t, life: sec * 1.2, x: p[0], y: p[1], z: p[2], vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, k: 2, s0: size * 0.05, s1: size * 0.02, ...rgb(color), a: 0.7, in: 0, fade: 1, heat: 7, cool: 1, len: sec * 0.8, seed: c.rnd() }), 'own'); }
    if (a.wide && calm === 1) c.glare(a.wide, 0.25);
  } },
  // 火球：中間幾大團、外面一圈小團往外翻。先白黃、再橘，表面先冷成黑煙，縫裡還紅，最後整團是煙
  ball: { run: 'once', make(c, a, t) {
    const R = c.z.ballM * (a.size ?? 1), sec = max(a.dur ?? c.z.ballSec, 0.12), n = count(c, (a.n ?? 14) * 1.7, 4), fuel = max(a.fuel ?? 0, c.z.fuel), up = a.up ?? 0.4, { p, v } = c.src(t), side = a.along === 'dir', col = fuel > 0.5 ? SMOKE.oil : SMOKE.he, k = 6.5 / sec, heart = max(1, Math.round(n * 0.3));
    const kind = /** @type {'he' | 'fuel' | 'powder'} */ (a.kind ?? c.ball ?? 'he'), seq = side ? null : c.roll(kind);
    if (seq) {
      // 一顆大的，旁邊幾顆小的晚一點點、歪一點，前後疊起來才有厚度；往上衝的（`up` 大）多幾顆，一路拉成一柱；燃料與殉爆再多一顆，燒得比較滿
      const tall = R * max(0, up - 0.4) * 2.7, more = kind === 'he' ? 0 : 1, m = (c.near ? 4 : 2) + more + (tall > R ? 2 : 0), base = R * (p[1] - c.floor < R * 0.5 ? 0.4 : 0.1); // 炸在地上的往上半邊鼓
      for (let i = 0; i < m; i++) {
        const g = (i + c.rnd() * 0.7) / (m - 1) * TAU, off = i ? R * (0.36 + 0.36 * c.rnd()) : 0, push = off * 5 / sec, late = i ? 0.05 * sec * c.rnd() : 0;
        roll(c, kind, seq, sec * (i ? 0.82 + 0.3 * c.rnd() : 1), i ? R * (0.46 + 0.1 * more + 0.26 * c.rnd()) : R, { t: t + late, x: p[0], y: p[1] + base * (i ? 0.7 : 1), z: p[2], vx: v[0] * 0.3 + Math.cos(g) * push, vy: v[1] * 0.3 + (c.dir[1] * 0.4 + 0.35 * (c.rnd() - 0.3)) * push, vz: v[2] * 0.3 + Math.sin(g) * push, k: 5 / sec, rise: tall * (i ? (i - 0.6) / (m - 1) : 0.75), q: 0.7 / sec, heat: i ? 0.82 + 0.1 * c.rnd() : 1.05, ...rgb(col, 0.85 + 0.3 * c.rnd()) });
      }
    } else
    for (let i = 0; i < n; i++) {
      const mid = i < heart, d = side ? cone(c.rnd, c.dir, a.wide ?? 0.35) : cone(c.rnd, c.dir, 2.2), far = R * (side ? (0.3 + 2.1 * c.rnd()) : mid ? 0.28 * c.rnd() : 0.42 + 0.28 * c.rnd()), late = (side ? 0.3 : mid ? 0.02 : 0.08) * sec * c.rnd(), size = R * (mid ? 0.62 + 0.16 * c.rnd() : 0.34 + 0.2 * c.rnd()) * (side ? 1.05 : 1), push = far * k, off = R * 0.06;
      puff(c, { t: t + late, life: sec * (mid ? 1.7 + 0.8 * c.rnd() : 1.3 + 1.1 * c.rnd()), x: p[0] + d[0] * off, y: p[1] + d[1] * off, z: p[2] + d[2] * off, vx: v[0] * 0.3 + d[0] * push, vy: v[1] * 0.3 + d[1] * push, vz: v[2] * 0.3 + d[2] * push, k, rise: R * up * (2.2 + 1.2 * c.rnd()), q: 0.7 / sec, s0: size * 0.45, s1: size * (1.35 + 0.35 * fuel), spin: (c.rnd() - 0.5) * 1.6 / sec, ...rgb(col, 0.8 + 0.5 * c.rnd()), a: 0.97, in: 0.015, fade: 0.9, heat: (1.55 - 0.45 * fuel) * (0.85 + 0.25 * c.rnd()) + (mid ? 0.15 : 0), cool: sec * (0.44 + 0.34 * fuel) * (mid ? 1.25 : 0.75 + 0.5 * c.rnd()), grip: 0.35 });
    }
    c.add(glow(c, t, [p[0] + c.dir[0] * R * 0.3, p[1] + c.dir[1] * R * 0.3, p[2] + c.dir[2] * R * 0.3], R * 2.3, sec * 0.9, LIGHT.fire, 1.1 * c.calm, 1.8));
  } },
  // 火柱：往上竄（彈藥庫、快燒）
  column: { run: 'flow', make(c, a, t, age) {
    const H = a.up ?? c.z.columnM, w = c.z.ballM * (a.size ?? 0.45), { p, v } = c.src(t), sec = 0.9 + H / 260, vy = H / sec * 1.5, d = cone(c.rnd, c.dir, 0.12), fresh = max(0.25, 1 - age / max(a.dur ?? 3, 0.1) * 0.6);
    puff(c, { t, life: sec * (1.2 + c.rnd()), x: p[0] + (c.rnd() - 0.5) * w, y: p[1], z: p[2] + (c.rnd() - 0.5) * w, vx: v[0] + d[0] * vy, vy: d[1] * vy * fresh, vz: v[2] + d[2] * vy, k: 1.3, s0: w * 0.65, s1: w * (1.7 + c.rnd()) + H * 0.05, spin: (c.rnd() - 0.5) * 1.2, ...rgb(SMOKE.oil), a: 0.96, in: 0.02, fade: 1, heat: 1.6, cool: sec * 0.62, grip: 0.3 });
  } },
  // 持續的火：底下一排火舌（看得穿），大火再加一團一團往上翻、翻完變黑煙的
  flame: { run: 'flow', make(c, a, t, _age, i) {
    const f = c.q.fire ?? 0.6, [tall] = blaze(f), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1); if (tall <= 0.05) return; const { p, v } = c.src(t), hi = w * tall * (a.up ?? 0.8), d = c.dir;
    const spot = (/** @type {number} */ r) => { const g = c.rnd() * 6.283, q = w * r * sqrt(c.rnd()); return { x: p[0] + Math.cos(g) * q, y: p[1], z: p[2] + Math.sin(g) * q }; };
    for (let j = 0, m = c.near ? 2 : 1; j < m; j++) { const at = spot(0.46), mid = 1 - Math.hypot(at.x - p[0], at.z - p[2]) / w, h = hi * (0.35 + 0.55 * c.rnd()) * (0.35 + 0.8 * mid); tongue(c, { t: t + 0.03 * j, life: 0.4 + 0.35 * c.rnd() + 0.03 * hi, ...at, y: at.y + 0.04 * w }, cone(c.rnd, d, 0.22), h, w * (0.24 + 0.16 * c.rnd()), v); }
    if (w > 1.5 && (i + (a.rate ?? 8)) % 2 === 0) { const life = 0.8 + 0.6 * c.rnd() + 0.05 * hi, s = w * (0.26 + 0.2 * c.rnd()); puff(c, { t, life, ...spot(0.34), y: p[1] + 0.12 * w, vx: v[0] + d[0] * hi * 0.5, vy: v[1] + d[1] * hi * 0.5, vz: v[2] + d[2] * hi * 0.5, k: 1.2, rise: hi * 0.75, q: 1.3 / life, s0: s * 0.7, s1: s * 1.7, spin: (c.rnd() - 0.5) * 2, ...rgb(SMOKE.oil), a: 0.9, in: 0.05, fade: 1.1, heat: 0.95 + 0.25 * c.rnd(), cool: life * 0.6, grip: 0.6 }); }
  } },
  // 噴出去的火：從縫裡、火焰戰車、快燒的火舌
  jet: { run: 'flow', make(c, a, t) {
    const { p, v } = c.src(t), far = (a.size ?? 1) * c.z.ballM * 3.2, life = 0.35 + 0.5 * c.rnd(), d = cone(c.rnd, c.dir, a.wide ?? 0.16), sp = far / 0.55, w = c.z.ballM * 0.3;
    puff(c, { t, life, x: p[0], y: p[1], z: p[2], vx: v[0] + d[0] * sp, vy: v[1] + d[1] * sp, vz: v[2] + d[2] * sp, k: 1.6, g: a.speed ?? 0, s0: w * 0.45, s1: w * (1.7 + 1.2 * c.rnd()), spin: (c.rnd() - 0.5) * 4, ...rgb(SMOKE.oil), a: 0.95, in: 0.02, fade: 1.1, heat: 1.7, cool: life * 0.7, grip: 0.3 });
    if (c.near) tongue(c, { t, life: 0.25 + 0.2 * c.rnd(), x: p[0], y: p[1], z: p[2], stick: 0, floor: -1e6 }, d, far * (0.35 + 0.3 * c.rnd()), w * 0.6, v);
  } },
  // 飛機的火：被風拉長、貼著機身
  lick: { run: 'flow', make(c, a, t) {
    const { p, v } = c.src(t), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), life = 0.16 + 0.2 * c.rnd(), sp = Math.hypot(v[0], v[1], v[2]), at = { x: p[0] + (c.rnd() - 0.5) * w * 0.5, y: p[1] + (c.rnd() - 0.5) * w * 0.5, z: p[2] + (c.rnd() - 0.5) * w * 0.5 };
    puff(c, { t, life, ...at, vx: v[0] * 0.75, vy: v[1] * 0.75 + 1, vz: v[2] * 0.75, k: 1, s0: w * 0.32, s1: w * 0.75, spin: (c.rnd() - 0.5) * 8, ...rgb(SMOKE.oil), a: 0.92, in: 0.05, fade: 1, heat: 1.6, cool: life * 0.7 });
    // 火舌朝後：速度方向的反邊
    if (c.near) { const d = sp > 3 ? [-v[0] / sp, -v[1] / sp, -v[2] / sp] : [0, 1, 0], long = w * (1.6 + 1.4 * c.rnd()); c.add(birth({ kind: KIND.flame, t, life: life * 0.7, x: at.x + d[0] * long * 0.45, y: at.y + d[1] * long * 0.45, z: at.z + d[2] * long * 0.45, vx: v[0], vy: v[1], vz: v[2], wx: v[0], wy: v[1], wz: v[2], s0: w * 0.34, s1: w * 0.3, r: 1, gr: 1, b: 1, a: 0.9, in: 0.15, fade: 0.9, heat: 1.45, cool: 1, len: sp > 3 ? -long * 0.42 / sp : 0, seed: c.rnd() })); }
  } },
  // 火星：發亮的短線，受重力，很快暗掉；一小半特別快、特別細
  spark: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 30, 2), { p, v } = c.src(t), sp = a.speed ?? min(90, 10 + sqrt(c.z.chipM * G) * 0.9), size = max(0.03, min(0.42, c.z.S * 0.032)) * (a.size ?? 1), color = a.color === 'white' ? LIGHT.white : LIGHT.fire;
    for (let i = 0; i < n; i++) { const d = cone(c.rnd, c.dir, a.wide ?? 1), q = c.rnd(), s = sp * (0.2 + 0.9 * q ** 1.6), thin = 0.6 + 0.8 * c.rnd(); c.add(birth({ kind: KIND.spark, t: t + (a.dur ?? 0) * c.rnd(), life: (a.life ?? 0.9) * (0.35 + 1.1 * c.rnd()), x: p[0], y: p[1], z: p[2], vx: v[0] * 0.5 + d[0] * s, vy: v[1] * 0.5 + d[1] * s, vz: v[2] * 0.5 + d[2] * s, wx: c.wind[0] * 0.5, wz: c.wind[2] * 0.5, k: 1.1, g: G, s0: size * thin, s1: size * thin * 0.5, ...rgb(color), a: 1, in: 0, fade: 0.6, heat: (a.power ?? 5) * (0.7 + 0.6 * c.rnd()), cool: (a.life ?? 0.9) * 0.8, len: 0.05, floor: c.floor, seed: c.rnd() })); }
  } },
  // 火場往上飄的火屑：打著轉、忽亮忽暗
  embers: { run: 'flow', make(c, a, t) {
    const { p, v } = c.src(t), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.wide ?? 1), up = a.up ?? w * 6; if ((c.q.fire ?? 1) < 0.35 && a.kind !== 'always') return;
    for (let i = 0, n = c.near ? 2 : 1; i < n; i++) { const d = any3(c.rnd); c.add(birth({ kind: KIND.spark, t: t + 0.08 * i, life: (a.life ?? 2.5) * (0.5 + c.rnd()), x: p[0] + (c.rnd() - 0.5) * w, y: p[1] + c.rnd() * w * 0.4, z: p[2] + (c.rnd() - 0.5) * w, vx: v[0] + d[0] * 4, vy: v[1] + 2 + 4 * c.rnd(), vz: v[2] + d[2] * 4, wx: c.wind[0] + d[0], wy: c.wind[1], wz: c.wind[2] + d[2], k: 0.8, rise: up * (0.5 + c.rnd()), q: 0.5, s0: 0.07 * (a.size ?? 1), s1: 0.03, ...rgb(LIGHT.fire), a: 1, in: 0.02, fade: 0.8, heat: 4.5, cool: 1.8, len: 0.045, seed: c.rnd() })); }
  } },
};
