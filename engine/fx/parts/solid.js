// 實體的零件：碎片、大塊、漂浮物、土柱、焦痕、震波。碎片是有厚度的小塊，落點照拋物線算好，落地或落水的那一刻才有反應（fall）。
import { KIND, birth } from '../draw/pool.js';
import { MARK, mark } from '../draw/decals.js';
import { CHIP, DUST, SMOKE, smoke } from '../director/colors.js';
import { SHAPE, chipAt, toss } from '../draw/solids.js';
import { G, TAU, cone, count, launch, puff, rgb, slope, water } from './kit.js';
/** @typedef {import('../director/parts.js').Ctx} Ctx */
/** @typedef {import('../director/parts.js').Kind} Kind */
/** @typedef {import('../draw/solids.js').Chip} Chip */
const { cos, max, min, sin, sqrt } = Math;

/** 同一種東西深淺不一；三色一起變，不會變成紅的綠的 @param {readonly number[]} rgb @param {number} k */
const dim = (rgb, k) => rgb.map(v => v * k);
/** 落點的小反應：落水一小叢水、落地一小團塵。越大越快，反應越大 @param {Ctx} c @param {Chip} b */
function fall(c, b) {
  if (b.hit === null || b.hit < 0.25) return; const t = b.t + b.hit, [x, y, z] = b.p1, m = min(14, max(0.25, b.size * (0.8 + b.fast * 0.09)));
  if (c.wet) {
    const n = count(c, 5, 2); for (let i = 0; i < n; i++) { const g = c.rnd() * TAU, v = launch(m * (i ? 0.35 + 0.6 * c.rnd() : 1), 0.12), out = i ? 0.22 : 0.02; water(c, { t: t + 0.03 * c.rnd(), life: 2 * v / G + 0.15, x, y, z, vx: cos(g) * v * out, vy: v, vz: sin(g) * v * out, s0: m * 0.07, s1: m * (0.12 + 0.08 * c.rnd()), a: 0.85, in: 0.02, fade: 0.8, len: 0.09 }); }
    if (m > 1) c.sea({ t, x, z, R: m * 0.45, lift: m * 0.06, foam: 0.7, milk: 0.5, dur: 0.1, join: true });
  } else for (let i = 0, n = count(c, 2, 1); i < n; i++) puff(c, { t: t + 0.05 * c.rnd(), life: 1.2 + c.rnd(), x, y: y + 0.1, z, vx: (c.rnd() - 0.5) * m, vz: (c.rnd() - 0.5) * m, s0: m * 0.15, s1: m * (0.45 + 0.3 * c.rnd()), rise: m * 0.35, ...rgb(smoke('mat', c.q.mat)), a: 0.55, in: 0.06, fade: 1.3 });
}
/** 拖在後面的煙：沿著它真的飛過的路排，剛飛出去的那一段最濃；飛得遠就把每一團放大到接得起來 @param {Ctx} c @param {Chip} b @param {{ n: number, s0: number, s1: number, a: number, life: number, heat?: number, sec?: number }} o */
function smokeTail(c, b, o) {
  const end = min(min(b.hit ?? b.life, b.life) * 0.92, o.sec ?? Infinity) /* 只冒頭幾秒的：片飛遠就冷了 */, n = count(c, o.n, 2), q0 = chipAt(b, 0), q1 = chipAt(b, end * 0.5), gap = Math.hypot(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]) * 2 / n;
  for (let j = 0; j < n; j++) { const u = (j + 0.4 * c.rnd()) / n, age = end * u, q = chipAt(b, age), thin = 1 - 0.6 * u; puff(c, { t: b.t + age, life: o.life * (0.6 + 0.7 * c.rnd()), x: q[0], y: q[1], z: q[2], s0: max(o.s0, min(gap * 0.95, o.s0 * 7)), s1: max(o.s1 * (1 - 0.5 * u), min(gap * 1.5, o.s1 * 3)), rise: o.s1 * 0.5, q: 0.5, ...rgb(SMOKE.oil, 1 + 2 * c.rnd()), a: o.a * thin * (gap > o.s0 * 7 ? 0.7 : 1), in: 0.008, fade: 1.3, heat: u < 0.35 ? o.heat ?? 0 : 0, cool: 0.3 }); }
}
/** 船上飛出來的大塊：厚的、薄的、長的輪著來 */ const WRECK = [SHAPE.slab, SHAPE.plate, SHAPE.beam, SHAPE.plate];

/** @type {Readonly<Record<string, Kind>>} */
export const SOLID = {
  // 土柱：往上噴、照重力掉下來，裡面夾著土塊
  soil: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 20, 3), H = max(c.z.ballM * 4, 0.8) * (a.size ?? 1), v0 = sqrt(2 * G * H), col = smoke(a.color ?? 'mat', c.q.mat), { p } = c.src(t);
    for (let i = 0; i < n; i++) { const d = cone(c.rnd, c.dir, 0.45), s = v0 * (0.35 + 0.65 * sqrt((i + c.rnd()) / n)); c.add(birth({ kind: KIND.puff, t: t + c.rnd() * 0.05, life: 2.1 * v0 / G, x: p[0], y: p[1], z: p[2], vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, wx: c.wind[0] * 0.4, wz: c.wind[2] * 0.4, k: 0.25, g: G, rot: c.rnd() * TAU, spin: 0.5, seed: c.rnd(), s0: H * 0.07 * c.fat, s1: H * (0.13 + 0.09 * c.rnd()) * c.fat, ...rgb(col, 0.7 + 0.4 * c.rnd()), a: 0.92, in: 0.02, fade: 0.9, floor: c.floor - H * 0.05 })); }
    for (let i = 0, m = count(c, (a.n ?? 20) * 0.6, 0); i < m; i++) { const d = cone(c.rnd, c.dir, 0.6), s = v0 * (0.3 + 0.8 * c.rnd()), b = c.toss({ t, p, v: d.map(v => v * s), shape: c.rnd() < 0.7 ? SHAPE.clod : SHAPE.stone, size: H * (0.008 + 0.02 * c.rnd() ** 2), rgb: dim(col, 0.5 + 0.5 * c.rnd()), rest: 6 }); if (i < 3 && c.near) fall(c, b); }
  } },
  // 焦痕：中間一片黑，外面幾道噴濺，每次不同
  scar: { run: 'once', make(c, a, t) {
    if (c.wet || c.q.medium === 'air' || c.q.medium === 'skin' || c.q.medium === 'inside') return; const { p } = c.src(t), R = max(c.z.craterM * 1.3, 0.12) * (a.size ?? 1), hard = c.q.mat === 'concrete' || c.q.mat === 'rock', dur = a.dur ?? 300, col = rgb([0.02, 0.018, 0.016]), base = { kind: MARK.scorch, t, dur, ...slope(c), in: 0, fade: 0.25 };
    if (hard) c.mark(mark({ ...base, x: p[0], y: c.floor, z: p[2], r0: R * 1.5, r1: R * 1.5, ...rgb(DUST[c.q.mat ?? 'concrete']), a: 0.5, seed: c.rnd(), level: 1 }));
    c.mark(mark({ ...base, x: p[0], y: c.floor, z: p[2], r0: R, r1: R, ...col, a: a.power ?? 0.8, seed: c.rnd(), level: 2 }));
    if (c.near && R > 0.8) for (let i = 0, n = 5; i < n; i++) { const g = (i + c.rnd()) / n * TAU, d = R * (0.85 + 0.75 * c.rnd()), s = R * (0.14 + 0.2 * c.rnd()), x = p[0] + cos(g) * d, z = p[2] + sin(g) * d; c.mark(mark({ ...base, x, y: c.ground(x, z), z, r0: s, r1: s, ...col, a: (a.power ?? 0.8) * 0.7, seed: c.rnd(), level: 1, dur: dur * 0.6 })); }
  } },
  // 震波：很淡的一層殼。貼著水面的大爆炸，空氣一瞬間結出一片白
  wave: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), R = c.z.waveM * (a.size ?? 1); if (R < 4 || c.many < 0.12) return; const damp = c.wet && c.z.kg > 60 && p[1] - c.floor < R;
    c.shell({ t, dur: a.dur ?? c.z.waveSec, x: p[0], y: p[1], z: p[2], r0: R * 0.1, r1: R, a: a.power ?? 0.16, floor: c.floor, haze: damp ? 0.16 : 0, seed: c.rnd() });
  } },
  chip: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 24, 2), v0 = min(85, sqrt(max(c.z.chipM, 2) * G)) * (a.speed ?? 1), kind = a.kind ?? 'plate', col = CHIP[kind] ?? CHIP.plate, size = max(0.05, min(1.6, 0.075 * c.z.S)) * (a.size ?? 1), { p, v } = c.src(t); let falls = c.near ? 7 : c.many > 0.5 ? 2 : 0, tails = 7;
    for (let i = 0; i < n; i++) { // 大塊的飛得慢、少；小的快、多
      const d = cone(c.rnd, c.dir, a.wide ?? 0.9), big = c.rnd() ** 2.2, s = v0 * (0.2 + 0.8 * c.rnd()) * (1.1 - 0.45 * big), hot = c.rnd() < (a.fuel ?? 0), b = c.toss({ t, p, v: [0, 1, 2].map(j => v[j] * 0.5 + d[j] * s), wind: c.wind.map(w => w * 0.3), drag: kind === 'cloth' || kind === 'foil' ? 1.4 : 0.32 - 0.18 * big, shape: SHAPE[kind] ?? 0, size: size * (0.35 + 1.25 * big), rgb: dim(col, 0.7 + 0.6 * c.rnd()), heat: hot ? 0.95 - 0.3 * c.rnd() : 0, cool: 0.7 + 0.8 * c.rnd(), rest: 5 + 6 * c.rnd() });
      if (hot && c.near && tails-- > 0) smokeTail(c, b, { n: 14, s0: size * 0.8, s1: size * 4, a: 0.4, life: 1.6, sec: a.dur }); if (falls > 0 && b.hit !== null && b.hit > 0.3) { falls--; fall(c, b); }
    }
  } },
  // 大塊的：機身、砲塔、屋頂、牆。模型自己切好的塊由模型線演，這裡是沒有切塊時的替代
  bits: { run: 'once', make(c, a, t) {
    const n = max(1, a.n ?? 6), w = (c.q.sizeM ?? c.z.ballM) * (a.size ?? 0.5), { p, v } = c.src(t), sp = a.speed ?? 12, kind = a.kind ?? 'plate', wreck = kind === 'wreck', col = CHIP[kind] ?? CHIP.plate, life = a.dur ?? 8;
    for (let i = 0; i < n; i++) {
      const d = cone(c.rnd, c.dir, 1.1), s = sp * (0.4 + 0.8 * c.rnd()), b = c.toss({ t: t + (a.wide ?? 0) * i / n, p: [p[0] + (c.rnd() - 0.5) * w, p[1], p[2] + (c.rnd() - 0.5) * w], v: [0, 1, 2].map(j => v[j] * 0.9 + d[j] * s), wind: c.wind.map(q => q * 0.3), drag: a.life ?? 0.12, shape: wreck ? WRECK[i % 4] : SHAPE[kind] ?? 0, size: w * (0.3 + 0.4 * c.rnd()) * (wreck && i % 4 === 0 ? 1.3 : 1), rgb: dim(col, 0.8 + 0.4 * c.rnd()), heat: a.fuel ? 0.9 : 0, cool: 2.5, rest: life, room: max(2, c.level) });
      if (a.fuel) smokeTail(c, b, { n: wreck ? 36 : 18, s0: w * 0.28, s1: w * (wreck ? 1.1 : 1.6), a: 0.7, life: wreck ? 4.5 : 2.8, heat: a.fuel > 0.5 ? 1 : 0 }); fall(c, b);
    }
  } },
  // 漂在水上的木板、箱子、救生筏
  float: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 14, 3), R = max(c.q.sizeM ?? 0, c.z.ballM * 2, 4) * 0.8, { p } = c.src(t), kinds = ['wood', 'crate', 'wood', 'plate'];
    for (let i = 0; i < n; i++) { const g = c.rnd() * TAU, r = R * sqrt(c.rnd()), k = kinds[i % 4], x = p[0] + cos(g) * r, z = p[2] + sin(g) * r; c.toss({ t, p: [x, c.floor + 0.6, z], v: [0, 0.5, 0], shape: k === 'plate' ? SHAPE.crate : SHAPE[k], size: 0.35 + 0.6 * c.rnd(), rgb: dim(CHIP[k], 0.7 + 0.5 * c.rnd()), rest: a.dur ?? 300, room: 1 }); }
  } },
};
