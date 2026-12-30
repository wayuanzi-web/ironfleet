// 水的零件：水柱、水冠、霧環、湧泡、水牆、灌水、浪環、泡沫、航跡、油。
// 水柱照「多深的地方爆」分五種樣子（size.js 的 band）；往上噴、掉下來都照重力，不飄。
// 夠大、夠近的，同時把互動海面推起來（c.sea）；沒收下的用貼花代替，樣子接得上。
import { KIND, birth } from '../draw/pool.js';
import { MARK, mark } from '../draw/decals.js';
import { DUST, SMOKE, smoke } from '../director/colors.js';
import { towerSec } from '../draw/solids.js';
import { G, TAU, cone, count, launch, puff, rgb, slope, water } from './kit.js';
/** @typedef {import('../director/parts.js').Ctx} Ctx */
/** @typedef {import('../director/parts.js').Kind} Kind */
const { cos, max, min, round, sin, sqrt } = Math, DRAG = 0.12;

/** 水裡帶多少泥：淺水、泥底才有 @param {Ctx} c @param {string} [color] @returns {readonly number[]} */
const tint = (c, color) => (color ? smoke(color, c.q.mat) : c.q.mat === 'mud' ? SMOKE.mud : c.q.mat === 'sand' || c.q.mat === 'coral' ? DUST[c.q.mat].map((v, i) => v * 0.45 + SMOKE.water[i] * 0.55) : SMOKE.water);
/** 有柱子的三種：頂端多寬、多破、分幾股、柱身噴到算式的幾倍（頂端會被啃掉一截，所以各不相同）、往外斜多少、外圍水片多大 */
const LOOK = /** @type {Readonly<Record<string, { flare: number, ragged: number, jets: number, top: number, lean: number, drop: number, body: number }>>} */ ({
  thin: { flare: 0.7, ragged: 0.6, jets: 6, top: 1.06, lean: 0.016, drop: 0.42, body: 1 },
  crown: { flare: 1.7, ragged: 0.8, jets: 11, top: 0.97, lean: 0.26, drop: 0.36, body: 0.95 },
  feather: { flare: 2, ragged: 1, jets: 15, top: 0.9, lean: 0.42, drop: 0.26, body: 0.7 },
});
/** 一根柱子：中間有厚度的柱身，外圍一股一股的水 @param {Ctx} c @param {{ t: number, x: number, z: number, H: number, r: number, look: typeof LOOK[string], n: number, color: readonly number[] }} o */
function spout(c, { t, x, z, H, r, look, n, color }) {
  const lean = [0, 2].map(i => (c.rnd() - 0.5) * 0.04 + c.wind[i] * 0.002), body = { t, x, z, y: c.floor - 0.4, lean, r: color[0], gr: color[1], b: color[2], level: c.level };
  c.tower({ ...body, H: H * look.top, root: r * 0.62, flare: look.flare, ragged: look.ragged * 0.7, a: look.body, seed: c.rnd(), long: 0.95 }); c.tower({ ...body, H: H * look.top * 0.76, root: r, flare: look.flare * 1.1, ragged: min(1, look.ragged + 0.25), a: look.body * 0.8, seed: c.rnd(), long: 0.95 });
  const jets = Array.from({ length: look.jets }, (_, i) => ({ g: (i + c.rnd() * 0.8) / look.jets * TAU, lean: look.lean * (0.45 + 0.9 * c.rnd()), h: i ? 0.45 + 0.5 * c.rnd() : 1, off: r * (0.25 + 0.5 * c.rnd()) }));
  for (let i = 0; i < n; i++) {
    // 每一股從根到頂都有水：速度照高度平均分，頂端的先到、底下的先掉
    const j = jets[i % jets.length], k = (Math.floor(i / jets.length) + c.rnd()) / Math.ceil(n / jets.length), v = launch(max(H * 0.15, H * j.h - r * look.drop * 0.6) * (0.12 + 0.88 * k), DRAG), a = j.g + (c.rnd() - 0.5) * 0.5, side = (j.lean * (0.6 + 0.6 * c.rnd()) + 0.015) * v;
    water(c, { t: t + c.rnd() * 0.12, life: 2.1 * v / G + 0.3, k: DRAG, x: x + cos(a) * j.off, y: c.floor + 0.1, z: z + sin(a) * j.off, vx: cos(a) * side + lean[0] * v * 0.6, vy: v, vz: sin(a) * side + lean[1] * v * 0.6, s0: r * look.drop * 0.5, s1: r * look.drop * (1 + 0.8 * c.rnd()), a: 0.9, in: 0.02, fade: 0.8, len: 0.14, wx: 0, wz: 0, ...rgb(color) });
  }
  // 柱腳：一直往外翻的矮水花，柱子不會像插在水上的管子
  for (let i = 0, m = round(n * 0.45), up = sqrt(2 * H / G); i < m; i++) { const g = c.rnd() * TAU, late = i / m, v = sqrt(2 * G * r * (0.35 + 0.9 * c.rnd()) * (1 - 0.5 * late)), out = 0.35 + 0.5 * c.rnd(); water(c, { t: t + late * up * 1.2, life: 2 * v / G + 0.3, x: x + cos(g) * r * 0.85, y: c.floor, z: z + sin(g) * r * 0.85, vx: cos(g) * v * out, vy: v, vz: sin(g) * v * out, s0: r * 0.14, s1: r * (0.42 + 0.3 * c.rnd()), a: 0.8, in: 0.06, fade: 1, len: 0.05, wx: 0, wz: 0, ...rgb(color) }); }
  // 頂端打散的霧：停幾秒，隨風走，慢慢往下
  const up = sqrt(2 * H / G); for (let i = 0, m = count(c, 12, 1); i < m; i++) { const a = c.rnd() * TAU, d = r * look.flare * c.rnd(); puff(c, { t: t + up * (0.7 + 0.5 * c.rnd()), life: 4 + 4 * c.rnd(), x: x + cos(a) * d + lean[0] * H, y: c.floor + max(H * 0.3, min(H * (0.35 + 0.5 * c.rnd()), H - r * 1.2)), z: z + sin(a) * d + lean[1] * H, vx: cos(a) * r * 0.15, vy: -1.2, vz: sin(a) * r * 0.15, kind: KIND.mist, k: 0.4, s0: r * 0.7, s1: r * (1.6 + 1.1 * c.rnd()), ...rgb(color), a: 0.5, in: 0.25, fade: 1.3 }, 'water'); }
}
/** 水丘：水面先鼓起來一個圓包，灑出細水 @param {Ctx} c @param {number} t @param {number} r @param {number} h @param {number} n @param {readonly number[]} color */
function dome(c, t, r, h, n, color) { const { p } = c.src(t); for (let i = 0; i < n; i++) { const a = c.rnd() * TAU, d = sqrt(c.rnd()), v = sqrt(2 * G * h * (1.05 - d * d) * (0.5 + 0.5 * c.rnd())); water(c, { t: t + d * 0.12, life: 2 * v / G + 0.25, x: p[0] + cos(a) * d * r, y: c.floor + 0.05, z: p[2] + sin(a) * d * r, vx: cos(a) * v * 0.2 * d, vy: v, vz: sin(a) * v * 0.2 * d, s0: r * 0.1, s1: r * 0.24, a: 0.7, in: 0.04, fade: 0.9, len: 0.05, ...rgb(color) }); } }

/** @type {Readonly<Record<string, Kind>>} */
export const WATER = {
  plume: { run: 'once', make(c, a, t0) {
    const H = c.z.plumeM * (a.size ?? 1), r = c.z.rootM * (a.size ?? 1), { p } = c.src(t0), color = tint(c, a.color), t = t0 + c.z.waitSec, n = count(c, a.n ?? 70, 8), falling = c.q.weapon === 'shell' || c.q.weapon === 'gun';
    if (c.z.band === 'patch') { // 很深：水面只白一下、鼓一點，幾秒後才湧泡
      dome(c, t0, r * 1.5, max(0.4, r * 0.16), round(n * 0.5), color); c.sea({ t: t0, R: r * 1.5, lift: r * 0.16, milk: 0.75, foam: 0.3, dur: 0.25 });
      c.sea({ t: t0 + c.z.periodSec * 3 + 1, R: r * 1.1, lift: r * 0.1, milk: 1, foam: 0.55, dur: 1.5 }); return;
    }
    if (c.z.band === 'deep') { c.sea({ t: t0 + 3, R: r, lift: r * 0.03, milk: 0.4, foam: 0.12, dur: 3 }); return; } // 太深：只有氣泡慢慢上來
    if (H < 0.05) return; const look = LOOK[c.z.band] ?? LOOK.crown;
    if (c.z.waitSec > 0) { dome(c, t0, r * 1.25, r * 0.55, round(n * 0.3), color); c.sea({ t: t0, R: r * 1.5, lift: r * 0.3, milk: 0.8, foam: 0.4, dur: 0.3 }); } // 先鼓一個圓丘，隔一個氣泡週期才衝出來
    spout(c, { t, x: p[0], z: p[2], H, r, look, n, color });
    // 淺的那一種，爆炸的氣直接衝出水面：柱子根部帶一點灰煙
    if (c.z.band === 'thin' && !falling && !a.color && c.z.kg > 20) for (let i = 0, m = count(c, 9, 1); i < m; i++) puff(c, { t: t + 0.05 + 0.25 * c.rnd(), life: 2.5 + 2 * c.rnd(), x: p[0] + (c.rnd() - 0.5) * r, y: c.floor + r * 0.4, z: p[2] + (c.rnd() - 0.5) * r, vx: (c.rnd() - 0.5) * r, vy: H * (0.3 + 0.5 * c.rnd()), vz: (c.rnd() - 0.5) * r, k: 1.1, s0: r * 0.4, s1: r * (1 + 0.6 * c.rnd()), ...rgb(SMOKE.grey, 0.7), a: 0.34, in: 0.12, fade: 1.4, heat: i % 3 ? 0 : 0.8, cool: 0.25 });
    // 整柱水砸回來：第二圈浪、一大片白
    const back = towerSec(H) * 0.78; c.sea({ t: t + back, x: p[0] + (c.rnd() - 0.5) * r, z: p[2] + (c.rnd() - 0.5) * r, R: r * (1.3 + 0.35 * look.flare), lift: -c.k.lift * 0.6 * min(H, r * 6), foam: 1, milk: 0.9, dur: towerSec(H) * 0.25 });
  } },
  // 水冠：東西落水，一圈水瓣往外翻
  crown: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 22, 3), r = max(c.z.rootM, 0.15) * (a.size ?? 1), H = max(c.z.plumeM * 0.3, r * 1.2) * (a.up ?? 1), { p } = c.src(t), color = tint(c, a.color), petals = 7 + round(4 * c.rnd());
    for (let i = 0; i < n; i++) { const j = i % petals, g = (j + 0.35 * (c.rnd() - 0.5)) / petals * TAU, k = (Math.floor(i / petals) + c.rnd()) / Math.ceil(n / petals), v = launch(H * (0.2 + 0.8 * k) * (0.7 + 0.3 * sin(j * 2.4) ** 2), DRAG), out = 0.42 + 0.2 * k; water(c, { t: t + c.rnd() * 0.04, life: 2.05 * v / G + 0.12, k: DRAG, x: p[0] + cos(g) * r * 0.6, y: c.floor + 0.05, z: p[2] + sin(g) * r * 0.6, vx: cos(g) * v * out, vy: v, vz: sin(g) * v * out, s0: r * 0.2, s1: r * (0.3 + 0.25 * c.rnd()), a: 0.88, in: 0.02, fade: 0.9, len: 0.07, ...rgb(color) }); }
  } },
  // 霧環：柱子塌下來，貼著海面往外滾的白霧。照塌下來的先後分兩波，前緣厚、後面薄
  surge: { run: 'once', make(c, a, t0) {
    const H = c.z.plumeM, r = max(c.z.rootM, 0.3) * (a.size ?? 1); if (H < 3) return; const fall = towerSec(H), t = t0 + c.z.waitSec + fall * 0.62, n = count(c, a.n ?? 26, 4), { p } = c.src(t), color = tint(c, a.color), far = r * (1.2 + min(2.2, H / r * 0.22));
    for (let i = 0; i < n; i++) { const g = (i + c.rnd()) / n * TAU, late = i % 3 === 2 ? 1 : 0, s = far * (0.8 + 0.35 * c.rnd()) * (late ? 0.6 : 1), q = r * (late ? 0.85 : 0.6); puff(c, { t: t + (late * 0.25 + 0.15 * c.rnd()) * fall, life: 3.5 + 3.5 * c.rnd(), x: p[0] + cos(g) * r * 0.7, y: c.floor + q * 0.35, z: p[2] + sin(g) * r * 0.7, vx: cos(g) * s, vy: 0.3, vz: sin(g) * s, kind: KIND.mist, k: 0.85, rise: r * 0.35 * c.rnd(), q: 0.35, s0: q * 0.5, s1: q * (1.3 + 0.7 * c.rnd()), ...rgb(color, 0.95), a: 0.65, in: 0.14, fade: 1.4 }, 'water'); }
  } },
  // 氣泡湧上來：一片白、鼓一點
  boil: { run: 'flow', make(c, a, t, _age, i) {
    const deep = c.z.band === 'deep' ? 0.4 : 1, r = max(c.z.rootM, (c.q.sizeM ?? 0) * 0.5, 0.3) * (a.size ?? 1) * deep, g = c.rnd() * TAU, d = r * sqrt(c.rnd()), { p } = c.src(t), s = sqrt(2 * G * r * 0.2) * (0.4 + 0.6 * c.rnd()) * deep, x = p[0] + cos(g) * d, z = p[2] + sin(g) * d;
    water(c, { t, life: 2 * s / G + 0.35, x, y: c.floor - 0.1, z, vx: cos(g) * s * 0.25, vy: s, vz: sin(g) * s * 0.25, s0: min(r * 0.1, 1.4), s1: min(r * 0.24, 4), a: 0.7 * deep, in: 0.12, fade: 1, ...rgb(tint(c, a.color)) });
    if (i % 4 === 0) c.sea({ t, x, z, R: r * 0.45, lift: r * 0.05, foam: 0.6 * deep, milk: 0.85 * deep, dur: 0.2, join: c.z.band === 'deep' });
  } },
  // 船面最後一塊入水：先往下吸成一個凹洞、水從四周蓋進來，再從底下湧上來一大片，之後斷斷續續冒泡
  gulp: { run: 'flow', make(c, a, t, age, i) {
    const R = max((c.q.sizeM ?? 20) * 0.5 * (a.size ?? 1), 2), r = min(R * 0.55, 34), dur = a.dur ?? 40, { p } = c.src(t), g = c.rnd() * TAU, suck = max(0, 1 - age / 6), well = age < 5 ? 0 : max(0, 1 - (age - 5) / (dur - 5)), foam = rgb(tint(c));
    if (suck > 0) { const d = r * (0.75 + 0.5 * c.rnd()), v = 3 + 0.22 * r * c.rnd(); water(c, { t, life: 2 * v / G + 0.4, x: p[0] + cos(g) * d, y: c.floor, z: p[2] + sin(g) * d, vx: -cos(g) * v * 0.7, vy: v, vz: -sin(g) * v * 0.7, s0: 0.5, s1: 1.2 + 0.05 * r, a: 0.8, in: 0.05, fade: 0.9, len: 0.08, ...foam }); if (i % 10 === 0) c.sea({ t, x: p[0], z: p[2], R: r, lift: -0.09 * r * suck, foam: 0.55, milk: 0.8, dur: 0.4 }); }
    // 斷續：一陣一陣，越來越疏
    if (well > 0 && sin(t * 1.9) + sin(t * 0.83 + 2) > 1.1 - 2.2 * well) { const d = r * sqrt(c.rnd()) * 0.8, v = (2 + 0.16 * r * c.rnd()) * (0.4 + 0.6 * well), x = p[0] + cos(g) * d, z = p[2] + sin(g) * d; water(c, { t, life: 2 * v / G + 0.5, x, y: c.floor - 0.1, z, vx: cos(g) * v * 0.3, vy: v, vz: sin(g) * v * 0.3, s0: 0.5, s1: 1.4 + 0.06 * r, a: 0.75, in: 0.1, fade: 1, ...foam }); if (i % 6 === 0) c.sea({ t, x, z, R: max(1.5, r * 0.3), lift: 0.04 * r * well, foam: 0.6 * well + 0.15, milk: 0.9, dur: 0.25 }); }
  } },
  // 一整排水牆：船身打在水上、翻覆、斷開、艦艏上浪
  sheet: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 40, 6), long = (a.wide ?? 6) * max(c.z.rootM, 0.5), H = max(c.z.plumeM, 1) * (a.up ?? 0.5), { p, v } = c.src(t), l = Math.hypot(c.dir[0], c.dir[2]), f = l > 0.1 ? [c.dir[0] / l, c.dir[2] / l] : [1, 0], dur = a.dur ?? 0.4, color = tint(c, a.color), seed = c.rnd() * 9;
    for (let i = 0; i < n; i++) { // 牆頂一高一低，兩頭矮
      const k = (i + c.rnd()) / n - 0.5, at = k * long, tall = (0.55 + 0.45 * sin(k * 23 + seed) * sin(k * 9 + seed * 2)) * (1 - 1.6 * k * k), s = launch(H * max(0.08, tall) * (0.3 + 0.7 * c.rnd()), DRAG);
      water(c, { t: t + dur * c.rnd(), life: 2.05 * s / G + 0.3, k: DRAG, x: p[0] - f[1] * at, y: c.floor, z: p[2] + f[0] * at, vx: v[0] * 0.3 + f[0] * s * 0.35, vy: s, vz: v[2] * 0.3 + f[1] * s * 0.35, s0: H * 0.07, s1: H * (0.13 + 0.1 * c.rnd()), a: 0.85, in: 0.03, fade: 0.8, len: 0.1, ...rgb(color) });
    }
    c.sea({ t, x: p[0] - f[1] * long * 0.4, z: p[2] + f[0] * long * 0.4, x2: p[0] + f[1] * long * 0.4, z2: p[2] - f[0] * long * 0.4, R: max(H * 0.35, 0.5), lift: c.k.lift * H * 0.35, foam: 0.75, milk: 0.6, dur: max(0.15, dur) });
  } },
  // 灌進去、流下來的水
  pour: { run: 'flow', make(c, a, t) {
    const w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), { p, v } = c.src(t), d = cone(c.rnd, c.dir, 0.3), s = a.speed ?? 4;
    c.add(birth({ kind: KIND.water, t, life: 1.4, x: p[0] + (c.rnd() - 0.5) * w, y: p[1] + c.rnd() * w * 0.4, z: p[2] + (c.rnd() - 0.5) * w, vx: v[0] + d[0] * s, vy: v[1] + d[1] * s * 0.3, vz: v[2] + d[2] * s, g: G, k: 0.2, s0: w * 0.12, s1: w * 0.3, ...rgb(SMOKE.water), a: 0.75, in: 0.05, fade: 0.8, seed: c.rnd(), rot: c.rnd() * TAU, len: 0.12, floor: a.kind === 'inside' ? -1e6 : c.floor }), 'water');
  } },
  // ── 貼在海面、地面的
  // 浪環：先是震波掠過水面的一圈閃白，後面是真的浪一圈圈走出去。`kind: print`＝只印一下，不起浪（砲口）
  ring: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), R = (c.wet ? c.z.seaM : c.z.waveM) * (a.size ?? 1), dur = a.dur ?? (c.wet ? c.z.waveSec * 2.2 : c.z.waveSec), dim = c.z.band === 'deep' ? 0 : c.z.band === 'patch' ? 0.5 : 1, col = rgb(c.wet ? SMOKE.water : smoke('mat', c.q.mat));
    if (!c.wet || dim) c.mark(mark({ kind: MARK.foam, t, dur, x: p[0], y: c.floor, z: p[2], ...slope(c), r0: R * 0.05, r1: R, inner: a.wide ?? 0.86, ...col, a: (a.power ?? 0.75) * (c.wet ? dim * 0.6 : 1), in: 0.01, fade: 1.4, wet: c.wet ? 1 : 0, seed: c.rnd() }));
    if (!c.wet || !dim || a.kind === 'print') return; const r = max(c.z.rootM, 0.2), H = c.z.plumeM, deck = c.q.medium === 'skin' || c.q.medium === 'inside'; if (H < 0.5) return;
    // 爆在船上的，水沒有被頂起來：只被震波往下壓一點、刮白一片
    if (c.sea(deck ? { t, R: r * 1.6, lift: -0.05 * r, foam: 0.42, milk: 0.3, dur: 0.15 } : { t, R: r * 2, lift: c.k.lift * min(H, r * 6), foam: 0.8, milk: 1, dur: 0.15 }) || r < 0.8 || c.many < 0.3) return;
    // 這裡沒有互動海面：用兩圈慢慢走的淡白代替
    for (let i = 0; i < 2; i++) { const far = r * (9 - 3 * i), sec = far / sqrt(G * r * 0.9); c.mark(mark({ kind: MARK.foam, t: t + 0.6 + i * 1.6, dur: sec, x: p[0], y: c.floor, z: p[2], r0: r * 1.2, r1: far, inner: 0.72, ...col, a: 0.18, in: 0.12, fade: 1.2, wet: 1, seed: c.rnd(), level: 1 })); }
  } },
  foam: { run: 'once', make(c, a, t) {
    if (!c.wet) return; const { p } = c.src(t), dim = c.z.band === 'deep' ? 0.3 : c.z.band === 'patch' ? 0.75 : 1, R = max(c.z.rootM * 1.7, 0.5, a.kind === 'point' ? (c.q.sizeM ?? 0) : 0) * (a.size ?? 1), dur = a.dur ?? 22;
    const m = mark({ kind: MARK.foam, t, dur, x: p[0], y: c.floor, z: p[2], r0: R * 0.5, r1: R * 1.8, ...rgb(tint(c)), a: (a.power ?? 0.85) * dim, in: 0.03, fade: 1.1, wet: 1, seed: c.rnd(), level: 1 }); if (!c.sea({ t, R: R * 1.5, foam: dim * 0.8, milk: dim, dur: 0.3, keepSec: dur, mark: m })) c.mark(m);
  } },
  // 魚雷、船拖的白線：貼著水面的一串小泡沫；經過互動海面時，那一段也跟著白
  streakfoam: { run: 'flow', make(c, a, t) {
    const { p, v } = c.src(t), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), sp = Math.hypot(v[0], v[2]) || 1, off = (c.rnd() - 0.5) * w, gap = (c.gap ?? 0) / sp;
    c.add(birth({ kind: KIND.puff, t, life: (a.life ?? 10) * (0.7 + 0.5 * c.rnd()), x: p[0] - v[2] / sp * off, y: c.floor + w * 0.08, z: p[2] + v[0] / sp * off, s0: max(w * 0.5 * c.fat, (c.gap ?? 0) * 0.6), s1: max(w * 1.5 * c.fat, c.gap ?? 0), ...rgb(SMOKE.water), a: a.power ?? 0.5, in: 0.04, fade: 1.1, rot: c.rnd() * TAU, seed: c.rnd() }), 'water');
    c.sea({ t, x: p[0], z: p[2], x2: p[0] - v[0] * gap, z2: p[2] - v[2] * gap, R: max(w * 0.6, 0.6), foam: 0.6, milk: 0.4, join: true });
  } },
  slick: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), R = max(c.q.sizeM ?? 0, c.q.radiusM ?? 0, c.z.ballM * 2) * (a.size ?? 1);
    c.mark(mark({ kind: MARK.oil, t, dur: a.dur ?? 300, x: p[0], y: c.floor, z: p[2], r0: R * 0.4, r1: R * 1.4, r: 0.012, gr: 0.012, b: 0.015, a: a.power ?? 0.75, in: 0.05, fade: 0.6, wet: 1, seed: c.rnd(), level: 2, wx: c.wind[0] * 0.03, wz: c.wind[2] * 0.03 }));
  } },
};
