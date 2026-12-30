// 彈頭爆炸與命中的零件：不圓的閃、往外伸的煙指、留在原地冒的煙、從開口噴出來的火舌、舷窗透光、貼著船側的水柱、彈開與打不穿的火花、子彈打在水面。
// 打在船上的，開口與另一側的位置由導演查好（`c.vents`、`c.across`），這裡只照著噴。
import { CHIP, LIGHT, SMOKE, smoke } from '../director/colors.js';
import { MARK, mark } from '../draw/decals.js';
import { KIND, birth } from '../draw/pool.js';
import { SHAPE } from '../draw/solids.js';
import { FIRE, roll, tongue } from './fire.js';
import { WATER } from './water.js';
import { G, TAU, any3, cone, cos, count, glow, launch, max, min, puff, rgb, round, sin, sqrt, water } from './kit.js';
/** @typedef {import('../director/parts.js').Ctx} Ctx */
/** @typedef {import('../director/parts.js').Kind} Kind */
/** 鋼打鋼的火花色：熱的時候算出來是亮黃白，冷下來是橙 */ const STEEL = [1, 0.36, 0.055];
/** 一個開口：在哪、往哪噴、多大（公尺） @typedef {{ p: readonly number[], d: readonly number[], w: number, main?: boolean }} Vent */
const { hypot } = Math, UP = [0, 1, 0];
const unit = (/** @type {readonly number[]} */ v) => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const mix = (/** @type {readonly number[]} */ a, /** @type {readonly number[]} */ b, /** @type {number} */ k) => a.map((v, i) => v + (b[i] - v) * k);
/** 彈往哪飛；沒有就往打中的面裡面 @param {Ctx} c */
const heading = c => c.q.vel && hypot(c.q.vel[0], c.q.vel[1], c.q.vel[2]) > 1 ? unit(c.q.vel) : c.dir.map(v => -v);
/** 沿著船舷、水平的方向 @param {Ctx} c */
const along = c => { const l = hypot(c.dir[0], c.dir[2]); return l > 0.3 ? [-c.dir[2] / l, 0, c.dir[0] / l] : unit([-c.right[2], 0, c.right[0]]); };

/** 這一下從哪幾個口噴：入口一定有；附近張開的口、打在側面時還有另一邊 @param {Ctx} c @param {number} t @param {boolean} [both] @returns {Vent[]} */
function mouths(c, t, both) {
  const { p } = c.src(t), R = c.z.ballM, out = /** @type {Vent[]} */ ([{ p, d: unit([c.dir[0], c.dir[1] + 0.25, c.dir[2]]), w: R * 0.16, main: true }]); for (const v of c.vents(t)) out.push({ ...v, w: max(R * 0.12, min(v.w * 0.5, R * 0.3)) });
  const far = both && Math.abs(c.dir[1]) < 0.6 ? c.across(t) : null; if (far) out.push({ p: far.p, d: unit([-c.dir[0], 0.35, -c.dir[2]]), w: R * 0.14 }); return out;
}
/** 一根水柱：中間是厚的水，外面一圈水絲與霧，頂端打散，柱腳一直往外翻。邊緣全靠霧，沒有硬邊 @param {Ctx} c @param {{ t: number, x: number, z: number, H: number, r: number, n: number, lean?: readonly number[], fan?: readonly number[], color?: readonly number[], a?: number }} o `fan`＝沿著船舷攤開的方向 */
function geyser(c, { t, x, z, H, r, n, lean = [0, 0], fan, color = SMOKE.water, a = 1 }) {
  if (H < 0.3) return; const hue = rgb(color), body = { t, y: c.floor - 0.4, lean, ...hue, level: c.level, long: 0.95 }, up = sqrt(2 * H / G), f = fan ?? [0, 0, 0], spread = () => (c.rnd() - 0.5) * 2;
  c.tower({ ...body, x, z, H, root: r * 0.45, flare: 1.9, ragged: 1, a: 0.62 * a, seed: c.rnd() }); c.tower({ ...body, x, z, H: H * 0.6, root: r * 0.85, flare: 1.7, ragged: 1, a: 0.7 * a, seed: c.rnd() });
  if (fan) for (const s of [-1, 1]) { const off = r * (0.9 + 0.5 * c.rnd()); c.tower({ ...body, t: t + 0.08, x: x + f[0] * off * s, z: z + f[2] * off * s, H: H * (0.42 + 0.25 * c.rnd()), root: r * 0.6, flare: 1.9, ragged: 1, a: 0.75 * a, seed: c.rnd() }); }
  for (let i = 0; i < n; i++) { // 從根到頂每一段都有；高的在中間，矮的在外面
    const k = (i + c.rnd()) / n, h = H * (0.1 + 0.95 * k), v = launch(h, 0.12), g = c.rnd() * TAU, out = (0.03 + 0.14 * (1 - k) + 0.09 * c.rnd() ** 2) * v, side = spread() * (fan ? 1.5 - k : 0.5) * r, x0 = x + f[0] * side + cos(g) * r * 0.45, z0 = z + f[2] * side + sin(g) * r * 0.45, go = { vx: cos(g) * out + lean[0] * v, vy: v, vz: sin(g) * out + lean[1] * v };
    if (i % 2) water(c, { t: t + 0.15 * c.rnd(), life: 2.05 * v / G + 0.2, k: 0.12, x: x0, y: c.floor + 0.1, z: z0, ...go, wx: 0, wz: 0, s0: r * 0.07, s1: r * (0.16 + 0.14 * c.rnd()), a: 0.85 * a, in: 0.03, fade: 0.9, len: 0.09, ...hue });
    else puff(c, { kind: KIND.mist, t: t + 0.35 * c.rnd(), life: (2.05 * v / G) * (0.85 + 0.35 * c.rnd()) + 0.3, k: 0.2, g: G * 0.95, x: x0, y: c.floor + 0.1, z: z0, ...go, s0: r * 0.35, s1: r * (1 + 0.9 * c.rnd()), ...hue, a: 0.85 * a, in: 0.04, fade: 0.8 }, 'water');
  }
  for (let i = 0, m = round(n * 0.45); i < m; i++) { const g = c.rnd() * TAU, late = i / m, v = sqrt(2 * G * r * (0.4 + 1.1 * c.rnd()) * (1 - 0.5 * late)), out = 0.4 + 0.6 * c.rnd(), side = spread() * r * (fan ? 1.2 : 0.2), soft = i % 3 > 0, at = { t: t + late * up * 1.3, life: 2 * v / G + 0.4, x: x + cos(g) * r * 0.8 + f[0] * side, y: c.floor + 0.05, z: z + sin(g) * r * 0.8 + f[2] * side, vx: cos(g) * v * out, vy: v, vz: sin(g) * v * out, in: 0.06, fade: 1.1, ...hue }; if (soft) puff(c, { ...at, kind: KIND.mist, k: 0.3, g: G, s0: r * 0.25, s1: r * (0.6 + 0.5 * c.rnd()), a: 0.6 * a }, 'water'); else water(c, { ...at, wx: 0, wz: 0, s0: r * 0.1, s1: r * 0.32, a: 0.75 * a, len: 0.05 }); }
  // 頂端打散的霧：停一下，順風走，慢慢往下灑成一片
  for (let i = 0, m = count(c, max(8, n * 0.25), 2); i < m; i++) { const g = c.rnd() * TAU, d = r * 1.4 * sqrt(c.rnd()), k = 0.3 + 0.65 * c.rnd(); puff(c, { t: t + up * (0.65 + 0.7 * c.rnd()), life: 3 + 3.5 * c.rnd(), x: x + cos(g) * d + lean[0] * H * k + f[0] * spread() * r, y: c.floor + H * k * 0.94, z: z + sin(g) * d + lean[1] * H * k + f[2] * spread() * r, vx: cos(g) * r * 0.2, vy: -1, vz: sin(g) * r * 0.2, kind: KIND.mist, k: 0.4, g: 1.6, s0: r * 0.6, s1: r * (1.5 + 1.2 * c.rnd()), ...hue, a: 0.55 * a, in: 0.25, fade: 1.3 }, 'water'); }
}

/** @type {Readonly<Record<string, Kind>>} */
export const HIT = {
  // 爆炸的第一瞬間：偏一邊的亮心、幾團大小不一的光、往外刺的火舌。不是一顆圓球；每一團的邊都很軟
  flare: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), R = c.z.ballM * (a.size ?? 1), sec = a.dur ?? 0.08, calm = c.calmFlash(R * 2), color = a.color === 'white' ? LIGHT.white : LIGHT.flash, power = (a.power ?? 1) * calm, d0 = c.dir, off = (/** @type {readonly number[]} */ d, /** @type {number} */ l) => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];
    c.add(glow(c, t, off(unit(cone(c.rnd, d0, 0.7)), R * 0.5), R * 2.6, sec * 1.5, color, 0.1 * power, 1.4), 'own'); if (calm < 1) { c.add(glow(c, t, off(d0, R * 0.2), R * 0.5, sec * 1.3, LIGHT.white, 5 * power), 'own'); return; }
    // 亮心是幾顆錯開的小團，遠看外緣才是缺角的，不是一顆圓球
    for (let i = 0; i < 4; i++) c.add(glow(c, t + 0.1 * sec * i, off(cone(c.rnd, d0, 1), R * (0.1 + 0.42 * c.rnd())), R * (0.16 + 0.2 * c.rnd()), sec * (0.9 + 0.5 * c.rnd()), LIGHT.white, 3 * power), 'own');
    for (let i = 0, n = c.near ? 7 : 2; i < n; i++) { const d = cone(c.rnd, d0, 1.25), l = R * (0.3 + 0.75 * c.rnd()); c.add(glow(c, t + 0.15 * sec * c.rnd(), off(d, l), R * (0.22 + 0.3 * c.rnd() ** 2), sec * (0.7 + 0.7 * c.rnd()), color, 1.1 * power), 'own'); }
    for (let i = 0, n = c.near ? a.n ?? 20 : c.many > 0.3 ? 7 : 3; i < n; i++) { const d = cone(c.rnd, d0, 1.15), l = R * (0.9 + 1.7 * c.rnd() ** 1.5), life = sec * (0.9 + 0.8 * c.rnd()), sp = l * 0.6 / life; c.add(birth({ kind: KIND.flame, t, life, x: p[0], y: p[1], z: p[2], vx: d[0] * sp, vy: d[1] * sp, vz: d[2] * sp, wx: d[0] * sp * 0.4, wy: d[1] * sp * 0.4, wz: d[2] * sp * 0.4, k: 6, len: l * 0.42 / sp, s0: R * 0.1, s1: R * (0.17 + 0.16 * c.rnd()), r: 1, gr: 1, b: 1, a: 0.95, in: 0.05, fade: 0.8, heat: 1.9, cool: sec * 2, seed: c.rnd() }), 'own'); }
  } },
  // 火球：和 ball 同一顆，只是外圈的光換成幾團偏開的，看不出圓邊
  fireball: { run: 'once', make(c, a, t) {
    const R = c.z.ballM * (a.size ?? 1); FIRE.ball.make({ ...c, add: (b, r) => { if (b.kind !== KIND.glow) return c.add(b, r); for (let i = 0, n = c.near ? 3 : 1; i < n; i++) { const d = any3(c.rnd); c.add({ ...b, x: b.x + d[0] * R * 0.55, y: b.y + Math.abs(d[1]) * R * 0.5, z: b.z + d[2] * R * 0.55, s0: b.s0 * (0.62 + 0.3 * c.rnd()), s1: b.s1 * 0.7, heat: b.heat * 0.07, seed: c.rnd() }, r); } } }, { ...a, p: 'ball' }, t, 0, 0);
  } },
  // 煙指：破片帶著煙往外衝，根部粗、尖端細，彎下來。爆炸才不會是一團圓的
  fingers: { run: 'once', make(c, a, t) {
    const { p, v } = c.src(t), R = c.z.ballM * (a.size ?? 1), n = c.near ? a.n ?? 11 : round((a.n ?? 11) * (c.many > 0.3 ? 0.45 : 0.2)), each = c.near ? 12 : 4, col = smoke(a.color ?? 'he', c.q.mat), K = 5;
    for (let i = 0; i < n; i++) {
      const d = cone(c.rnd, c.dir, a.wide ?? 1.05), L = R * (1.5 + 1.9 * c.rnd() ** 1.3), fat = R * (0.13 + 0.1 * c.rnd()), life = (a.dur ?? 3.2) * (0.6 + 0.6 * c.rnd()), g = 1.5 + 3 * c.rnd(), gap = L / each;
      for (let j = 0; j < each; j++) { // 尖端先薄、先散，不會剩幾顆飄在外面
        const u = (j + 0.5 + 0.7 * c.rnd()) / each, s = L * u * K, soft = j % 2 === 1 || u > 0.55; puff(c, { ...(soft ? { kind: KIND.mist } : {}), t: t + 0.006 * j, life: life * (1.1 - 0.85 * u ** 1.2), x: p[0], y: p[1], z: p[2], vx: v[0] + d[0] * s, vy: v[1] + d[1] * s, vz: v[2] + d[2] * s, k: K, g, len: 0.018, s0: max(fat * (1.15 - 0.85 * u), gap * 0.4), s1: max(fat * (3.2 - 2.4 * u), gap * 0.9) * (soft ? 1.4 : 1), ...rgb(col, 0.7 + 0.6 * c.rnd()), a: (soft ? 0.55 : 0.8) * (1 - 0.55 * u), in: 0.01, fade: 1.6, heat: (1.1 - 0.7 * u) * (a.fuel ?? 1), cool: 0.07 + 0.08 * c.rnd() }); }
    }
  } },
  // 炸過的地方接著冒煙：從那一點（與開口）一直送上去，越來越少。跟著船走，團與團之間補軟霧，不斷成一顆一顆
  smolder: { run: 'flow', rate: 9, make(c, a, t, age, i) {
    const dur = a.dur ?? 14, old = min(1, age / dur), R = c.z.ballM * (a.size ?? 1), list = a.along === 'vents' ? mouths(c, t).slice(0, c.near ? 9 : 1) : null, m = list ? list[i % list.length] : { p: c.src(t).p, d: c.dir, w: R * 0.22 }, w = max(0.15, m.w * (list ? 1.5 : 1)) * (1 - 0.45 * old), thick = (1 - old) ** 0.8, v = c.src(t).v, soft = i % 3 === 2, wait = list ? list.length : 1, sp = R * 0.45 + 1.5 + (a.speed ?? 0) * (1 - old) ** 2, gap = sp * (c.every ?? 0.1) * wait, life = (a.life ?? 7) * (0.6 + 0.7 * c.rnd()), g = c.rnd() * TAU;
    const hot = a.fuel ? a.fuel * max(0, 1 - age / 2.5) : 0, d = cone(c.rnd, mix(m.d, UP, 0.5), 0.18), s0 = max(w, gap * 0.8);
    puff(c, { ...(soft ? { kind: KIND.mist } : {}), t: t + (c.every ?? 0) * c.rnd(), life, x: m.p[0] + cos(g) * w * 0.5, y: m.p[1] + w * 0.3, z: m.p[2] + sin(g) * w * 0.5, vx: v[0] * 0.6 + d[0] * sp, vy: v[1] * 0.6 + d[1] * sp, vz: v[2] * 0.6 + d[2] * sp, k: 0.7, rise: (a.up ?? R * 1.6) * (0.5 + 0.8 * c.rnd()), q: 0.22, s0: s0 * (soft ? 1.5 : 1), s1: max(gap * 1.4, (w * 2.6 + R * 0.5) * (0.7 + 0.6 * c.rnd())), spin: (c.rnd() - 0.5) * 0.7, ...rgb(mix(smoke(a.color ?? 'he', c.q.mat), SMOKE.grey, 0.35 * old), 0.75 + 0.5 * c.rnd()), a: (a.power ?? 0.78) * thick * (soft ? 0.6 : 1), in: 0.05, fade: 1.3, heat: hot * c.rnd(), cool: 0.3 }, life > 8 ? 'hold' : undefined);
  } },
  // 爆在裡面：火從每一個開口擠出來，貼著開口的方向噴成長舌，尖端翻成煙。入口那一條最大
  blowout: { run: 'once', make(c, a, t) {
    const R = c.z.ballM * (a.size ?? 1), v = c.src(t).v, sec = a.dur ?? 0.45, fuel = max(a.fuel ?? 0, c.z.fuel), list = mouths(c, t, a.along === 'sides'), K = 6, seq = c.roll(fuel > 0.5 ? 'fuel' : 'he'), dirt = fuel > 0.5 ? SMOKE.oil : SMOKE.he;
    list.forEach((m, q) => {
      const big = m.main ? 1 : 0.55 + 0.25 * c.rnd(), L = R * (a.up ?? 2.8) * big, wait = t + (m.main ? 0 : 0.03 + 0.05 * c.rnd()), n = count(c, (a.n ?? 26) * (m.main ? 1 : 0.85), 4);
      for (let i = 0; i < n; i++) { // 先衝出去的飛得遠；根部到最後還連著開口
        const late = (i / n) ** 1.4, u = max(0.06, (1 - 0.5 * late) * (0.06 + 0.8 * ((i * 0.618 + 0.12 * c.rnd()) % 1))) /* 高低平均分，尖端才不會剩一顆飄著 */, d = cone(c.rnd, m.d, 0.09 + 0.13 * u), s = L * u * K, w = m.w + R * 0.26 * u * (1.25 - 0.6 * u);
        puff(c, { t: wait + sec * late, life: (0.7 + 2.6 * c.rnd()) * (0.6 + 0.7 * u) + 0.4, x: m.p[0], y: m.p[1], z: m.p[2], vx: v[0] + d[0] * s, vy: v[1] + d[1] * s, vz: v[2] + d[2] * s, k: K, rise: R * (0.5 + 1.3 * c.rnd()) * (0.3 + u), q: 0.55, s0: max(m.w * 0.7, w * 0.45), s1: w * (1.7 + 1.1 * c.rnd()) * (big + 0.15), spin: (c.rnd() - 0.5) * 2.4, ...rgb(dirt, 0.8 + 0.6 * c.rnd()), a: 0.9, in: 0.012, fade: 1.1, heat: (1.28 - 0.5 * min(0.9, u)) * (0.75 + 0.5 * c.rnd()) /* 口邊白黃，往尖端一路轉橘、轉紅 */, cool: (0.34 + 0.34 * c.rnd() + 0.35 * fuel) * (1.2 - 0.4 * u) });
      }
      for (let i = 0, k = c.near ? 7 : 2; i < k; i++) { const late = sec * 1.1 * i / k; const root = i % 3 === 2; /* 三條裡一條短的，只有它是白的 */ tongue(c, { t: wait + late, life: 0.16 + 0.16 * c.rnd(), x: m.p[0], y: m.p[1], z: m.p[2], stick: 0, floor: -1e6, heat: root ? 1.35 + 0.2 * c.rnd() : 0.66 + 0.16 * c.rnd() }, cone(c.rnd, m.d, 0.1), L * (root ? 0.26 : 0.75 - 0.35 * i / k) * (0.7 + 0.5 * c.rnd()), max(m.w * 0.8, R * (root ? 0.11 : 0.15)), v); }
      // 貼圖序列的火球：大小不一、左右錯開、順著噴的方向拉長（和殉爆的火柱同一個做法），才是一條火舌，不是一節一節
      if (seq) for (let i = 0, k = c.near ? (m.main ? 6 : 4) : 2; i < k; i++) { const h = (i + 0.6 * c.rnd()) / k, u = 0.02 + 0.36 * h, /* 序列裡的火球自己還會往上長 */ s = L * u * K, e = i * 2.4 + c.rnd(), o = R * 0.16 * K * c.rnd(), size = R * (0.26 + 0.2 * u + 0.16 * c.rnd()) * big; roll(c, fuel > 0.5 ? 'fuel' : 'he', seq, c.z.ballSec * (0.5 + 0.4 * c.rnd()), size, { t: wait + 0.09 + 0.05 * i, x: m.p[0], y: m.p[1], z: m.p[2], vx: v[0] + m.d[0] * s + cos(e) * o, vy: v[1] + m.d[1] * s, vz: v[2] + m.d[2] * s + sin(e) * o, k: K, len: size * (0.5 + 0.4 * c.rnd()) / max(s, 1), rise: R * 0.5, q: 0.7, heat: 0.62 + 0.2 * c.rnd(), in: 0.24 /* 序列頭幾格是一團死白，讓它慢慢浮出來，白的只留給噴口的火舌 */, ...rgb(SMOKE.oil, 0.6) }); }
      c.add(glow(c, wait, [m.p[0] + m.d[0] * L * 0.25, m.p[1] + m.d[1] * L * 0.25, m.p[2] + m.d[2] * L * 0.25], L * 0.55, sec * 1.3, LIGHT.fire, 0.1 * c.calm, 1.8));
      if (c.near && c.px < 0.6) for (let i = 0; i < (m.main ? 16 : 7); i++) { const d = cone(c.rnd, m.d, 0.35), s = R * (3 + 5 * c.rnd()); c.add(birth({ kind: KIND.spark, t: wait + 0.08 * c.rnd(), life: 0.4 + 0.9 * c.rnd(), x: m.p[0], y: m.p[1], z: m.p[2], vx: v[0] + d[0] * s, vy: v[1] + d[1] * s, vz: v[2] + d[2] * s, k: 1.2, g: G, s0: max(0.05, R * 0.012), s1: 0.03, ...rgb(STEEL), a: 4, in: 0, fade: 0.6, heat: 3, cool: 0.35, len: 0.05, floor: c.floor, seed: c.rnd() })); }
      if (q && c.near) for (let i = 0; i < 4; i++) { const d = cone(c.rnd, m.d, 0.5), s = R * (1 + 1.4 * c.rnd()); c.toss({ t: wait, p: m.p, v: d.map((x, j) => v[j] + x * s), shape: SHAPE.plate, size: R * (0.03 + 0.05 * c.rnd()), rgb: [0.06, 0.06, 0.065], heat: 0.8, cool: 0.8, rest: 4 }); }
    });
  } },
  // 爆在裡面時船殼一震：兩舷的舷窗透一下光，水線震出一圈細水霧
  portholes: { run: 'once', make(c, a, t) {
    const hull = c.across(t); if (!hull || !c.near) return; const f = hull.f, n = a.n ?? 7, step = a.wide ?? 3.4, sec = a.dur ?? 0.16;
    for (const s of hull.sides) for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2, dim = 1 - 0.75 * Math.abs(k) / n * 2, at = [0, 1, 2].map(j => s.p[j] + f[j] * (k + 0.2 * (c.rnd() - 0.5)) * step + s.d[j] * 0.35), late = 0.012 * Math.abs(k); if (at[1] < c.floor + 0.8) continue;
      c.add(glow(c, t + late, at, 0.75 * (0.6 + 0.5 * dim), sec * (0.6 + 0.8 * c.rnd()), LIGHT.fire, 2.4 * dim * c.calm), 'own'); }
    for (const s of hull.sides) for (let i = 0, m = count(c, 9, 0); i < m; i++) { const k = (c.rnd() - 0.5) * n * step * 1.8; puff(c, { kind: KIND.mist, t: t + 0.03 + 0.08 * c.rnd(), life: 0.7 + 0.8 * c.rnd(), x: s.p[0] + f[0] * k + s.d[0] * 0.8, y: c.floor + 0.2, z: s.p[2] + f[2] * k + s.d[2] * 0.8, vx: s.d[0] * 3, vy: 2.5 * c.rnd(), vz: s.d[2] * 3, k: 1.6, s0: 0.5, s1: 1.6 + 1.2 * c.rnd(), ...rgb(SMOKE.water), a: 0.45, in: 0.1, fade: 1.3 }, 'water'); }
  } },
  // 貼著船側衝上去的水柱：沿著船舷攤開，頂端往甲板倒。`along: keel`＝爆在龍骨下面，兩舷同時各一道，隔一個氣泡週期再湧一次
  geyser: { run: 'once', make(c, a, t0) {
    const H = c.z.plumeM * (a.size ?? 1), r = max(0.3, c.z.rootM) * (a.wide ?? 1), n = count(c, a.n ?? 90, 10), { p } = c.src(t0), t = t0 + c.z.waitSec, color = c.q.mat === 'mud' ? SMOKE.mud : SMOKE.water, w = [c.wind[0] * 0.003, c.wind[2] * 0.003];
    const side = a.along === 'dir' && hypot(c.dir[0], c.dir[2]) > 0.3;
    if (['feather', 'patch', 'deep'].includes(c.z.band) && a.along !== 'keel' || a.along === 'dir' && !side) { WATER.plume.make(c, { ...a, p: 'plume' }, t0, 0, 0); return; } // 旁邊沒有船、或爆得深：照原來五種深度的樣子
    if (a.along === 'keel') {
      const hull = c.across(t0), out = hull?.half ?? r * 1.6, R = c.right; for (const s of [-1, 1]) for (const [late, k] of [[0, 1], [c.z.periodSec, 0.5]]) { const o = (out + r * 0.55) * s; geyser(c, { t: t + late + 0.05 * c.rnd(), x: p[0] + R[0] * o, z: p[2] + R[2] * o, H: H * k * (0.92 + 0.16 * c.rnd()), r: r * (0.75 + 0.25 * k), n: round(n * 0.5 * k), lean: [R[0] * s * 0.07 + w[0], R[2] * s * 0.07 + w[1]], fan: [-R[2], 0, R[0]], color }); c.sea({ t: t + late, x: p[0] + R[0] * o, z: p[2] + R[2] * o, R: r * 1.7, lift: c.k.lift * r * 2 * k, foam: 0.9, milk: 1, dur: 0.25 }); } return;
    }
    const d = side ? unit([c.dir[0], 0, c.dir[2]]) : [0, 0, 0];
    geyser(c, { t, x: p[0] + d[0] * r * 0.5, z: p[2] + d[2] * r * 0.5, H, r, n, lean: [w[0] + d[0] * 0.05, w[1] + d[2] * 0.05], fan: side ? along(c) : undefined, color });
    // 爆炸的氣夾在根部衝出來：一點灰、一點紅，很快被水蓋掉
    if (a.fuel) for (let i = 0, m = count(c, 10, 2); i < m; i++) { const q = cone(c.rnd, unit([d[0] * 0.5, 1, d[2] * 0.5]), 0.5), s = r * (2 + 5 * c.rnd()); puff(c, { t: t + 0.12 * c.rnd(), life: 1 + 2.2 * c.rnd(), x: p[0] + d[0] * r * 0.6, y: c.floor + 0.3, z: p[2] + d[2] * r * 0.6, vx: q[0] * s, vy: q[1] * s, vz: q[2] * s, k: 1.6, s0: r * 0.3, s1: r * (0.8 + 0.6 * c.rnd()), ...rgb(SMOKE.grey, 0.6 + 0.5 * c.rnd()), a: 0.5, in: 0.03, fade: 1.5, heat: i % 2 ? 0 : 1.1 * a.fuel, cool: 0.12 }); }
    // 整柱塌下來：第二圈浪與一大片白
    c.sea({ t: t + 2 * sqrt(2 * H / G) * 0.78, x: p[0] + d[0] * r, z: p[2] + d[2] * r, R: r * 1.8, lift: -c.k.lift * 0.6 * min(H, r * 6), foam: 1, milk: 0.9, dur: sqrt(2 * H / G) * 0.5 });
  } },
  // 「沒用」的三種（彈開、打不穿、沒爆）是給玩家看的訊號，遠近都不能看不見：`c.px` 是遠看時螢幕上一小點有幾公尺，大小與速度都不低於它的幾倍
  // 鋼打鋼的火花：剛出來亮黃白，飛的時候轉橙、變細、變暗。遠看只加長，不加粗
  // 彈開：火花集中往反射的方向飛，一條特別亮的是彈自己。沒有火、沒有煙
  deflect: { run: 'once', make(c, a, t) {
    const { p, v } = c.src(t), h = heading(c), n = c.dir, dot = h[0] * n[0] + h[1] * n[1] + h[2] * n[2], away = dot < 0 ? unit(h.map((x, i) => x - 2 * dot * n[i] * 0.6)) : h, S = max(0.25, c.z.S), m = count(c, a.n ?? 44, 6), sp = max(a.speed ?? 45, c.px * 120), size = max(c.px * 0.28, min(0.16, 0.045 + 0.02 * S));
    const line = (/** @type {readonly number[]} */ d, /** @type {number} */ s, /** @type {number} */ life, /** @type {number} */ w, /** @type {number} */ heat, len = 0.05) => c.add(birth({ kind: KIND.spark, t, life, x: p[0], y: p[1], z: p[2], vx: v[0] + d[0] * s, vy: v[1] + d[1] * s, vz: v[2] + d[2] * s, k: 0.9, g: G, s0: w, s1: w * 0.3, ...rgb(STEEL), a: 4, in: 0, fade: 0.6, heat, cool: life * 0.32, len: len * (1 + 1.4 * min(1, c.px)), floor: c.floor, seed: c.rnd() }));
    for (let i = 0; i < m; i++) line(cone(c.rnd, away, i % 5 ? 0.16 : 0.5), sp * (0.35 + 0.9 * c.rnd() ** 1.4), 0.25 + 0.55 * c.rnd(), size * (0.6 + 0.7 * c.rnd()), 2.5 + 0.8 * c.rnd());
    line(away, sp * 3.2, 0.9, size * 1.5, 5.5, 0.045); // 彈自己飛走
  } },
  // 打不穿：彈在鋼板上碎掉。火花貼著板面往四面散成一個盤，碎塊失去力氣往下掉。沒有火、沒有煙
  splat: { run: 'once', make(c, a, t) {
    const { p, v } = c.src(t), n = c.dir, x = unit(Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [n[2], 0, -n[0]]), y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]], m = count(c, a.n ?? 46, 6), sp = max(a.speed ?? 26, c.px * 85), S = max(0.25, c.z.S), size = max(c.px * 0.25, min(0.14, 0.04 + 0.018 * S));
    for (let i = 0; i < m; i++) { const g = (i + c.rnd()) / m * TAU, lift = 0.06 + (0.3 + min(0.9, c.px)) * c.rnd() ** 2, d = unit([0, 1, 2].map(j => x[j] * cos(g) + y[j] * sin(g) + n[j] * lift)), s = sp * (0.5 + 0.7 * c.rnd()); c.add(birth({ kind: KIND.spark, t, life: 0.16 + 0.34 * c.rnd(), x: p[0], y: p[1], z: p[2], vx: v[0] + d[0] * s, vy: v[1] + d[1] * s, vz: v[2] + d[2] * s, k: 3, g: G, s0: size * (0.6 + 0.7 * c.rnd()), s1: size * 0.25, ...rgb(STEEL), a: 4, in: 0, fade: 0.7, heat: 2.5 + 0.8 * c.rnd(), cool: 0.12, len: 0.035 * (1 + 1.6 * min(1, c.px)), floor: c.floor, seed: c.rnd() })); }
    for (let i = 0, k = c.near ? 9 : 3; i < k; i++) { const d = cone(c.rnd, n, 0.9); c.toss({ t, p: p.map((q, j) => q + n[j] * 0.1), v: d.map((q, j) => v[j] + q * (2 + 5 * c.rnd()) * (1 + c.px)), shape: i % 3 ? SHAPE.slab : SHAPE.plate, size: max(c.px * 1.2, min(0.5, 0.07 + 0.075 * S)) * (0.5 + 0.8 * c.rnd()), rgb: i % 2 ? [0.16, 0.155, 0.15] : [0.05, 0.05, 0.055], heat: i % 2 ? 0.7 : 0, cool: 0.5, rest: 5 }); }
  } },
  // 沒爆的彈：撞斷成前後兩截，冒一陣漆屑與灰，自己往下掉
  carcass: { run: 'once', make(c, a, t) {
    const { p, v } = c.src(t), n = c.dir, kg = c.q.massKg ?? 100, long = max(c.px * 3.5, min(3.2, 0.24 * Math.cbrt(kg)) * (a.size ?? 1)), h = heading(c), dot = h[0] * n[0] + h[1] * n[1] + h[2] * n[2], back = unit(h.map((q, i) => (dot < 0 ? q - 2 * dot * n[i] : q) + n[i] * 0.5)), out = long * 0.5 + 0.1;
    [[SHAPE.beam, 0.62, 1], [SHAPE.slab, 0.36, 0.7]].forEach(([shape, k, s], i) => { const d = cone(c.rnd, back, 0.35); c.toss({ t, p: p.map((q, j) => q + n[j] * out), v: d.map((q, j) => v[j] + q * max(a.speed ?? 8, c.px * 11) * s + (j === 1 ? 1.5 : 0)), drag: 0.05, shape, size: long * k, rgb: i ? [0.1, 0.1, 0.095] : [0.13, 0.14, 0.11], rest: 8, room: 3 }); });
    for (let i = 0, m = count(c, 12, 2); i < m; i++) { const d = cone(c.rnd, n, 0.9); c.toss({ t, p, v: d.map((q, j) => v[j] + q * (4 + 9 * c.rnd())), drag: 0.6, shape: i % 2 ? SHAPE.plate : SHAPE.foil, size: 0.06 + 0.12 * c.rnd(), rgb: [0.3, 0.31, 0.32], rest: 2, room: 1 }); }
    for (let i = 0, m = max(4, count(c, 9, 2)); i < m; i++) { const d = cone(c.rnd, n, 0.8), s = long * (1.4 + 2.6 * c.rnd()); puff(c, { kind: i % 2 ? KIND.mist : KIND.puff, t: t + 0.02, life: 1.3 + 1.3 * c.rnd(), x: p[0], y: p[1], z: p[2], vx: v[0] + d[0] * s, vy: v[1] + d[1] * s, vz: v[2] + d[2] * s, k: 2.2, s0: long * 0.18, s1: long * (0.6 + 0.6 * c.rnd()), ...rgb(SMOKE.steam, 0.8), a: 0.6, in: 0.03, fade: 1.5 }); }
  } },
  // 打穿出去：前面一個小洞、另一邊噴出一把碎片與灰，看得出是兩個洞
  exit: { run: 'once', make(c, a, t) {
    const { p, v } = c.src(t), h = heading(c), far = c.across(t), S = max(0.25, c.z.S), at = far ? far.p : p.map((q, i) => q + h[i] * (a.wide ?? 1.5)), late = far ? min(0.12, far.half * 2 / 400) : 0.004, m = count(c, a.n ?? 20, 4), R = 0.5 * S + 0.3;
    for (let i = 0; i < m; i++) { const d = cone(c.rnd, h, 0.32), s = 18 + 42 * c.rnd(); c.add(birth({ kind: KIND.spark, t: t + late, life: 0.2 + 0.4 * c.rnd(), x: at[0], y: at[1], z: at[2], vx: v[0] + d[0] * s, vy: v[1] + d[1] * s, vz: v[2] + d[2] * s, k: 1.5, g: G, s0: 0.05 + 0.015 * S, s1: 0.02, ...rgb(LIGHT.fire), a: 1, in: 0, fade: 0.6, heat: 5, cool: 0.4, len: 0.04, floor: c.floor, seed: c.rnd() })); }
    for (let i = 0, k = c.near ? 14 : 4; i < k; i++) { const d = cone(c.rnd, h, 0.45), s = 10 + 26 * c.rnd(); c.toss({ t: t + late, p: at, v: d.map((q, j) => v[j] + q * s), shape: SHAPE.plate, size: min(0.7, 0.08 + 0.09 * S) * (0.4 + 0.9 * c.rnd()), rgb: [0.07, 0.07, 0.075], heat: i % 3 ? 0 : 0.6, cool: 0.6, rest: 4 }); }
    for (const [q, d, k] of /** @type {[readonly number[], readonly number[], number][]} */ ([[at, h, 1], [p, c.dir, 0.7]])) for (let i = 0, n = count(c, 14 * k, 3); i < n; i++) { const e = cone(c.rnd, d, 0.3), s = R * (4 + 9 * c.rnd()) * k; puff(c, { kind: i % 2 ? KIND.mist : KIND.puff, t: t + (q === at ? late : 0), life: (a.dur ?? 1.6) * (0.6 + 0.8 * c.rnd()), x: q[0], y: q[1], z: q[2], vx: v[0] + e[0] * s, vy: v[1] + e[1] * s, vz: v[2] + e[2] * s, k: 3, rise: R * 0.6, s0: R * 0.35 * k, s1: R * (1.2 + 0.9 * c.rnd()) * k, ...rgb(SMOKE.grey, 0.9 + 0.4 * c.rnd()), a: 0.55, in: 0.02, fade: 1.5 }); }
  } },
  // 子彈、機砲彈打在水面：一根又細又高、頂端散成霧的白水絲
  spurt: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), H = max(0.6, c.z.plumeM) * (a.size ?? 1), r = max(0.1, c.z.rootM) * (a.size ?? 1), n = count(c, a.n ?? 24, 6), lean = heading(c), tilt = 0.12, color = rgb(c.q.mat === 'mud' ? SMOKE.mud : SMOKE.water);
    for (let i = 0; i < n; i++) { const k = (i + c.rnd()) / n, v = launch(H * (0.12 + 0.9 * k), 0.15), g = c.rnd() * TAU, out = (0.02 + 0.1 * (1 - k)) * v, soft = i % 3 > 0, o = { t: t + 0.06 * c.rnd() * (1 - k), life: 2 * v / G + 0.1, k: 0.15, g: G, x: p[0] + cos(g) * r * 0.2, y: c.floor + 0.03, z: p[2] + sin(g) * r * 0.2, vx: cos(g) * out + lean[0] * v * tilt, vy: v, vz: sin(g) * out + lean[2] * v * tilt, in: 0.03, fade: 1, ...color }; if (soft) puff(c, { ...o, kind: KIND.mist, life: o.life * 1.1, s0: r * 0.4, s1: r * (1.1 + 0.8 * c.rnd()), a: 0.8, len: 0.05 }, 'water'); else water(c, { ...o, wx: 0, wz: 0, s0: r * 0.16, s1: r * (0.3 + 0.2 * c.rnd()), a: 0.9, len: 0.11 }); }
    for (let i = 0, m = count(c, 6, 2); i < m; i++) { const g = (i + c.rnd()) / m * TAU, v = launch(r * (0.8 + 0.8 * c.rnd())); water(c, { t, life: 2 * v / G + 0.1, x: p[0] + cos(g) * r * 0.3, y: c.floor, z: p[2] + sin(g) * r * 0.3, vx: cos(g) * v * 0.55, vy: v, vz: sin(g) * v * 0.55, s0: r * 0.12, s1: r * 0.4, a: 0.7, in: 0.04, fade: 1, len: 0.04, ...color }); }
  } },
  // 打過的水面：一大片碎泡沫，中間是混著煤灰與油的髒水。留在原地幾十秒，回頭還找得到
  scum: { run: 'once', make(c, a, t) {
    if (!c.wet || c.z.band === 'patch' || c.z.band === 'deep') return; const { p } = c.src(t), R = max(2, c.z.rootM * 3.4) * (a.size ?? 1), dur = a.dur ?? 60, d = hypot(c.dir[0], c.dir[2]) > 0.3 ? unit([c.dir[0], 0, c.dir[2]]) : [0, 0, 0], f = along(c), at = (/** @type {number} */ out, /** @type {number} */ side) => ({ x: p[0] + d[0] * out + f[0] * side, z: p[2] + d[2] * out + f[2] * side, y: c.floor });
    for (let i = 0; i < 3; i++) c.mark(mark({ kind: MARK.oil, t: t + 0.5 * i, dur, ...at(R * (0.9 + 0.5 * c.rnd()), R * 1.1 * (i - 1)), r0: R * 0.5, r1: R * (1.3 + 0.6 * c.rnd()), r: 0.105, gr: 0.092, b: 0.062, a: (a.power ?? 0.5) * (0.7 + 0.3 * c.rnd()), in: 0.05, fade: 0.8, wet: 1, seed: c.rnd(), level: 2 }));
    for (let i = 0, n = c.near ? 11 : 4; i < n; i++) { const r = R * (0.3 + 0.55 * c.rnd()); c.mark(mark({ kind: MARK.foam, t: t + 1.2 * c.rnd(), dur: dur * (0.55 + 0.45 * c.rnd()), ...at(R * (0.3 + 1.1 * c.rnd()), R * 2.6 * (c.rnd() - 0.5)), r0: r * 0.7, r1: r * 1.7, ...rgb(SMOKE.water), a: 0.62, in: 0.04, fade: 0.9, wet: 1, seed: c.rnd(), level: 2 })); }
  } },
  // 船側被炸開的口：水線上冒一陣汽與煙，跟著船走，越來越少
  breath: { run: 'flow', rate: 10, make(c, a, t, age, i) {
    if (hypot(c.dir[0], c.dir[2]) < 0.3) return; // 旁邊沒有船，沒有破口
    const dur = a.dur ?? 40, old = min(1, age / dur), { p, v } = c.src(t), R = max(c.z.ballM, c.z.rootM * 2) * (a.size ?? 1), y = max(p[1], c.floor + 0.8), dark = i % 5 > 1, g = c.rnd() - 0.5, f = along(c), d = [c.dir[0], 0.8, c.dir[2]];
    puff(c, { ...(i % 3 ? {} : { kind: KIND.mist }), t: t + (c.every ?? 0) * c.rnd(), life: 5 + 4 * c.rnd(), x: p[0] + c.dir[0] * 0.5 + f[0] * g * R * 0.9, y, z: p[2] + c.dir[2] * 0.5 + f[2] * g * R * 0.9, vx: v[0] * 0.7 + d[0] * 2.5, vy: d[1] * 3, vz: v[2] * 0.7 + d[2] * 2.5, k: 0.8, rise: R * (2.2 + 1.8 * c.rnd()), q: 0.25, s0: R * 0.2, s1: R * (0.75 + 0.55 * c.rnd()), spin: (c.rnd() - 0.5) * 0.5, ...rgb(dark ? SMOKE.he : SMOKE.steam, dark ? 1.1 : 0.7), a: (dark ? 0.8 : 0.55) * (1 - old) ** 0.7, in: 0.1, fade: 1.3 });
  } },
  // 沉下去之後漂在水上的：木板、箱子、救生筏一件一件從水裡冒上來，隨浪晃；每一堆旁邊一片碎泡與油光
  flotsam: { run: 'once', make(c, a, t) {
    const long = max(c.q.sizeM ?? 0, c.z.ballM * 2, 4), R = long * 0.42 * (a.size ?? 1), n = min(count(c, a.n ?? 34, 5), 12 + round(long * 0.4)), { p } = c.src(t), dur = a.dur ?? 300, spots = Array.from({ length: 4 }, () => { const g = c.rnd() * TAU, r = R * (0.2 + 0.7 * c.rnd()); return [cos(g) * r, sin(g) * r * 0.7]; });
    for (let i = 0; i < n; i++) { // 多半聚成幾堆，少數散在外面
      const s = i % 5 ? spots[i % 4] : [(c.rnd() - 0.5) * 2 * R, (c.rnd() - 0.5) * 2 * R], g = c.rnd() * TAU, r = R * 0.32 * c.rnd(), x = p[0] + s[0] + cos(g) * r, z = p[2] + s[1] + sin(g) * r, late = 18 * c.rnd() ** 2, raft = i % 9 === 4 && long > 25, box = i % 4 === 1, up = 0.6 + 1.6 * c.rnd(), size = raft ? 1.7 + 0.8 * c.rnd() : box ? 0.45 + 0.6 * c.rnd() : (0.7 + 1.5 * c.rnd() ** 2) * min(1.4, 0.6 + long / 120);
      c.toss({ t: t + late, p: [x, c.floor + 0.1, z], v: [(c.rnd() - 0.5) * 0.8, up + 1, (c.rnd() - 0.5) * 0.8], shape: raft || box ? SHAPE.crate : SHAPE.wood, size, rgb: (raft ? [0.34, 0.33, 0.29] : box ? CHIP.crate : CHIP.wood).map(q => q * (raft ? 1 : 0.55 + 0.7 * c.rnd())), rest: dur * (0.7 + 0.3 * c.rnd()), bob: true, room: 1 });
      if (i % 3 === 0 && c.near) water(c, { t: t + late, life: 0.7, x, y: c.floor + 0.05, z, vx: 0, vy: up * 1.6, vz: 0, s0: size * 0.3, s1: size * 0.9, a: 0.6, in: 0.05, fade: 1, len: 0.05, ...rgb(SMOKE.water) });
    }
    spots.forEach((s, i) => { const r = R * (0.22 + 0.16 * c.rnd()), x = p[0] + s[0], z = p[2] + s[1]; c.mark(mark({ kind: MARK.oil, t: t + 2 * i, dur, x, y: c.floor, z, r0: r * 0.5, r1: r * 1.7, r: 0.06, gr: 0.055, b: 0.045, a: 0.55, in: 0.04, fade: 0.7, wet: 1, seed: c.rnd(), level: 1 })); c.mark(mark({ kind: MARK.foam, t: t + 2 * i, dur: 50 + 30 * c.rnd(), x: x + r * 0.4, y: c.floor, z, r0: r * 0.5, r1: r * 1.2, ...rgb(SMOKE.water), a: 0.5, in: 0.05, fade: 1, wet: 1, seed: c.rnd(), level: 1 })); });
  } },
};
