// 飛機、對空、砲口、尾跡的零件：空中解體、墜海、機身的火與煙、高射砲的黑煙、對空的火星雨、砲口的火與煙、火箭、魚雷、曳光彈、熱焰彈。
import { LIGHT, SMOKE, smoke } from '../director/colors.js';
import { MARK, mark } from '../draw/decals.js';
import { KIND, birth, where } from '../draw/pool.js';
import { bitAt, turned } from '../draw/wrecks.js';
import { FIRE, roll } from './fire.js';
import { G, TAU, any3, cone, cos, count, glow, launch, max, min, puff, rgb, round, sin, sqrt, water } from './kit.js';
/** @typedef {import('../director/parts.js').Ctx} Ctx */
/** @typedef {import('../director/parts.js').Kind} Kind */
/** @typedef {import('../draw/wrecks.js').Wreck} Wreck */
const { exp, hypot } = Math;
/** 這一次演的那一架散成哪幾塊：斷開的那一刻放進來，拖煙的零件再拿 @type {WeakMap<object, Wreck>} */ const BROKEN = new WeakMap();
const unit = (/** @type {readonly number[]} */ v) => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** 和 `d` 垂直的兩個方向 @param {readonly number[]} d */
const across = d => { const a = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = unit([d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]]); return [x, [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]]]; };
/** 模擬交來的速度；沒有就往上 @param {Ctx} c */
const heading = c => c.q.vel && hypot(c.q.vel[0], c.q.vel[1], c.q.vel[2]) > 1 ? unit(c.q.vel) : c.dir;

/** 拖在後面的一團煙：補在這一段路上隨便一點，不會一顆一顆排隊；剛出來細、越後面越寬越破 @param {Ctx} c @param {number} t @param {readonly number[]} p @param {readonly number[]} v @param {{ w: number, wide: number, life: number, a: number, rgb: readonly number[], late?: number, up?: number, stir?: number, near?: number, heat?: number }} o `near` 每一團至少是間距的幾倍，越小越細、越大越接得起來 */
function wisp(c, t, p, v, o) {
  const sp = hypot(v[0], v[1], v[2]), every = c.every ?? 0.03, gap = sp * every, back = every * 0.4 * c.rnd() - (o.late ?? 0), s = max(o.w, gap * (o.near ?? 1.35)), d = any3(c.rnd), stir = o.stir ?? o.w * 1.4, off = o.w * 0.45;
  const at = (/** @type {any} */ x) => puff(c, { t: t + max(0, -back), life: o.life * (0.6 + 0.8 * c.rnd()), x: p[0] - v[0] * max(0, back) + d[0] * off, y: p[1] - v[1] * max(0, back) + d[1] * off, z: p[2] - v[2] * max(0, back) + d[2] * off, vx: v[0] * 0.06 + d[0] * stir, vy: v[1] * 0.06 + d[1] * stir, vz: v[2] * 0.06 + d[2] * stir, k: 1.8, rise: (o.up ?? o.w) * (0.4 + 1.2 * c.rnd()), q: 0.45, s0: s * (0.85 + 0.4 * c.rnd()), s1: max(o.w * o.wide, gap * 1.4) * (0.7 + 0.7 * c.rnd()), spin: (c.rnd() - 0.5) * 0.9, ...rgb(o.rgb, 0.7 + 0.6 * c.rnd()), a: o.a * (0.7 + 0.3 * c.rnd()), in: 0.006, fade: 1.5, ...x });
  at(o.heat ? { heat: o.heat * (0.4 + 0.6 * c.rnd()), cool: 0.07 + 0.08 * c.rnd() } : {}); // 團塊之間用一片同色的軟霧填起來，遠看才是一條，不是一串
  if (c.near ? c.rnd() < 0.6 : c.rnd() < 0.35) { const soft = max(s * 1.5, gap * 2.2); at({ kind: KIND.mist, s0: soft, s1: max(o.w * o.wide * 1.25, soft * 1.4), a: o.a * 0.6 }); }
}
/** 被風拉在後面的火：貼著機身跑，不會留在原地 @param {Ctx} c @param {number} t @param {readonly number[]} p @param {readonly number[]} v @param {number} w 根部多寬 @param {number} long 多長 */
function streamer(c, t, p, v, w, long) {
  const sp = hypot(v[0], v[1], v[2]), back = sp > 3 ? unit([-v[0], -v[1], -v[2]]) : [0, 1, 0], j = () => (c.rnd() - 0.5) * w * 0.8, l = long * (0.55 + 0.6 * c.rnd()), at = [p[0] + j() + back[0] * l * 0.42, p[1] + j() + back[1] * l * 0.42, p[2] + j() + back[2] * l * 0.42], ride = { vx: v[0], vy: v[1], vz: v[2], wx: v[0], wy: v[1], wz: v[2] };
  c.add(birth({ kind: KIND.flame, t, life: 0.1 + 0.12 * c.rnd(), x: at[0], y: at[1], z: at[2], ...ride, s0: w * 0.95 * c.fat, s1: w * 0.8 * c.fat, r: 1, gr: 1, b: 1, a: 0.98, in: 0.12, fade: 0.7, heat: 1.35 + 0.35 * c.rnd(), cool: 1, len: sp > 3 ? -l * 0.4 / sp : 0, seed: c.rnd() }));
  // 火光：夜裡遠遠就看得到
  if (c.rnd() < 0.5) c.add({ ...glow(c, t, p, w * 3.4, 0.12, LIGHT.fire, 0.42 * c.calm), ...ride });
  // 尾端捲起來的火團，慢下來就變成煙
  const life = 0.2 + 0.2 * c.rnd(), slip = 0.72 + 0.22 * c.rnd(); puff(c, { t, life, x: p[0] + j() + back[0] * w * 0.5, y: p[1] + j() + back[1] * w * 0.5, z: p[2] + j() + back[2] * w * 0.5, vx: v[0] * slip, vy: v[1] * slip, vz: v[2] * slip, k: 1.5, s0: w * 0.55, s1: w * (0.8 + 0.5 * c.rnd()), spin: (c.rnd() - 0.5) * 9, ...rgb(SMOKE.oil), a: 0.9, in: 0.04, fade: 1.1, heat: 1.4, cool: life * 0.6, grip: 0 });
}
/** 一股水：從海面往 `d` 噴，照重力掉回來 @param {Ctx} c @param {number} t @param {readonly number[]} at @param {readonly number[]} d @param {number} v @param {number} size @param {number} [a] */
const jet = (c, t, at, d, v, size, a = 0.88) => { const fly = 2.05 * max(0.5, v * d[1]) / G, fog = c.rnd() < 0.5; if (!fog) sliver(c, t, at, d, v, size * (0.3 + 0.4 * c.rnd()), a); else puff(c, { kind: KIND.mist, t, life: fly * (0.75 + 0.5 * c.rnd()), k: 0.35, g: G, x: at[0], y: c.floor + 0.1, z: at[2], vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, s0: size * 0.7, s1: size * (2 + 1.8 * c.rnd()), ...rgb(SMOKE.water), a: a * 0.75, in: 0.03, fade: 1.1 }, 'water'); };
/** 一條細水絲 @param {Ctx} c @param {number} t @param {readonly number[]} at @param {readonly number[]} d @param {number} v @param {number} size @param {number} a */
const sliver = (c, t, at, d, v, size, a) => water(c, { t, life: 2.05 * max(0.5, v * d[1]) / G + 0.25, k: 0.12, x: at[0], y: c.floor + 0.1, z: at[2], vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, wx: 0, wz: 0, s0: size * 0.45, s1: size * (1 + 0.7 * c.rnd()), a, in: 0.03, fade: 0.9, len: 0.075 });
/** 海面上的一片白：有互動海面就推它，沒有就用貼花 @param {Ctx} c @param {number} t @param {number} x @param {number} z @param {number} R @param {{ dur: number, a: number, lift?: number, grow?: number }} o */
function froth(c, t, x, z, R, o) { const m = mark({ kind: MARK.foam, t, dur: o.dur, x, y: c.floor, z, r0: R * 0.6, r1: R * (o.grow ?? 1.4), ...rgb(SMOKE.water), a: o.a, in: 0.04, fade: 1.2, wet: 1, seed: c.rnd(), level: 1 }); if (!c.sea({ t, x, z, R, lift: o.lift ?? 0, foam: o.a, milk: o.a, dur: 0.2, keepSec: min(o.dur, 12), mark: m, join: true })) c.mark(m); }
/** 熱焰彈、燃燒的油滴自己怎麼飛：丟出去以後照重力與空氣走；模擬裡真的有那一顆就用模擬的 @param {Ctx} c @param {number} t @param {number} age @param {number} k */
function fallen(c, t, age, k) { const s = c.src(t); if (!c.q.vel) return s; const b = birth({ x: s.p[0], y: s.p[1], z: s.p[2], vx: c.q.vel[0], vy: c.q.vel[1], vz: c.q.vel[2], k, g: G }), p = where(b, age), n = where(b, age + 0.02); return { p, v: [0, 1, 2].map(i => (n[i] - p[i]) / 0.02) }; }

/** @type {Readonly<Record<string, Kind>>} */
export const AIR = {
  // ── 空中解體：5 塊或 7 塊，各自打轉
  shatter: { run: 'once', make(c, a, t) {
    const { p, v } = c.src(t), keep = a.speed ?? 1, sea = c.q.medium !== 'air', w = c.wreck({ t, p: sea ? [p[0], max(p[1], c.floor + 1), p[2]] : p, v: sea ? [c.q.vel?.[0] ?? 0, 0, c.q.vel?.[2] ?? 0].map((x, i) => x * keep + (i === 1 ? a.up ?? 0 : 0)) : v, lenM: c.q.sizeM ?? cbrtLen(c.q.massKg), fire: a.fuel ?? 1 });
    if (w) BROKEN.set(c.q, w);
  } },
  // 斷口拖出來的煙與火，落水落地的那一下
  wreckage: { run: 'flow', rate: 30, trail: true, make(c, a, t, age, i) {
    const w = BROKEN.get(c.q); if (!w) return; const every = c.every ?? 1 / 30, L = w.lenM, H = w.halfM;
    w.bits.forEach((b, j) => {
      if (b.hit !== null && age >= b.hit) { if (age - b.hit < every * 1.01) dropIn(c, t, b); return; }
      if (b.kind !== 'body' && age < b.from) return; const hot = b.burn > 0.6, fade = hot ? 1 : max(0, 1 - (age - b.from) / (b.burn > 0 ? 5 : 1.8)); if (fade <= 0 || !hot && (i + j) % 2) return;
      const now = bitAt(w, b, t), was = bitAt(w, b, t - 0.03), v = [0, 1, 2].map(k => (now.p[k] - was.p[k]) / 0.03), name = b.kind, s = name.endsWith('L') ? 1 : -1, r = turned(now.q, name === 'body' ? [((i % 2) - 0.5) * L * 0.1, 0, L * (i % 3 ? 0.05 : 0.2)] : name === 'tail' ? [0, 0, -L * 0.15] : name.startsWith('nose') ? [0, 0, L * 0.11] : [s * H * (name.startsWith('wing') ? 0.34 : 0.17), 0, 0]), at = [now.p[0] + r[0], now.p[1] + r[1], now.p[2] + r[2]], fat = L * (hot ? 0.062 : 0.04), full = a.power ?? 1, lit = hot ? max(0, 1 - age / 7) * full : 0;
      if (lit > 0.1) streamer(c, t, at, v, fat * 1.5 * (0.5 + 0.5 * lit), L * 0.5 * lit);
      wisp(c, t, at, v, { w: fat, wide: hot ? 7 : 5, life: (a.life ?? 5) * (hot ? 1 : 0.6), a: (hot ? 0.66 : 0.36) * fade * full, rgb: hot ? SMOKE.oil : SMOKE.he, late: lit > 0.1 ? 0.05 + 0.08 * c.rnd() : 0, heat: full < 1 ? 0 : lit * 0.8 });
    });
  } },
  // 那一刻噴出來的一陣油霧、蒙皮碎片：跟著原來的速度往前散
  gush: { run: 'once', make(c, a, t) {
    const { p, v } = c.src(t), L = c.q.sizeM ?? 9, n = count(c, a.n ?? 16, 3); for (let i = 0; i < n; i++) { const d = any3(c.rnd), hot = c.rnd() < (a.fuel ?? 0.5), s = L * (0.5 + 1.2 * c.rnd()), k = 1.6 + c.rnd() * 1.5; puff(c, { t: t + 0.05 * c.rnd(), life: (a.dur ?? 3) * (0.5 + 0.8 * c.rnd()), x: p[0] + d[0] * L * 0.12, y: p[1] + d[1] * L * 0.08, z: p[2] + d[2] * L * 0.2, vx: v[0] * 0.8 + d[0] * s, vy: v[1] * 0.8 + d[1] * s, vz: v[2] * 0.8 + d[2] * s, k, s0: L * 0.06, s1: L * (0.2 + 0.2 * c.rnd()), spin: (c.rnd() - 0.5) * 2, ...rgb(smoke(a.color ?? 'he', c.q.mat), 0.7 + 0.8 * c.rnd()), a: 0.62, in: 0.02, fade: 1.6, ...(hot ? { heat: 1.5, cool: 0.22 + 0.25 * c.rnd() } : {}) }); }
  } },
  // ── 墜海：入水角度決定樣子。陡＝又高又窄的一根；中＝整叢往前倒、往前潑；淺＝見 skid
  plunge: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), v = c.q.vel ?? [0, -100, 0], sp = hypot(v[0], v[1], v[2]) || 1, flat = hypot(v[0], v[2]), f = flat > 1 ? [v[0] / flat, v[2] / flat] : [0, -1], steep = min(1, max(0, (-v[1] / sp - 0.5) / 0.45)), H = c.z.plumeM * (1.25 + 0.75 * steep) * (a.size ?? 1), r = max(c.z.rootM, 0.4) * (4.4 - 1.5 * steep) * (a.size ?? 1), lean = 0.62 * (1 - steep) ** 1.2, n = count(c, a.n ?? 90, 10), color = rgb(SMOKE.water);
    const body = { t, y: c.floor - 0.4, ...color, level: c.level, long: 0.95 }; c.tower({ ...body, x: p[0], z: p[2], H, root: r * 0.4, flare: 1.5 + 0.8 * (1 - steep), ragged: 0.95, lean: [f[0] * lean, f[1] * lean], a: 0.95, seed: c.rnd() }); c.tower({ ...body, x: p[0] + f[0] * r * 0.5 * (1 - steep), z: p[2] + f[1] * r * 0.5 * (1 - steep), H: H * 0.62, root: r * 0.7, flare: 1.7 + 0.6 * (1 - steep), ragged: 1, lean: [f[0] * lean * 1.3, f[1] * lean * 1.3], a: 0.8, seed: c.rnd() });
    for (let i = 0; i < n; i++) { // 外圍一股一股的水：陡的貼著柱子往上，斜的往前潑成一把扇子
      const k = (i % 12 + c.rnd()) / 12, g = c.rnd() * TAU, ahead = (1 - steep) * (0.35 + 0.9 * c.rnd()), out = (0.05 + 0.1 * steep * c.rnd() + 0.2 * (1 - steep) * c.rnd()), d = unit([cos(g) * out + f[0] * ahead * lean * 1.7, 1, sin(g) * out + f[1] * ahead * lean * 1.7]); jet(c, t + 0.1 * c.rnd(), [p[0] + cos(g) * r * 0.5, 0, p[2] + sin(g) * r * 0.5], d, launch(H * (0.12 + 0.95 * k), 0.12) / max(0.5, d[1]) ** 0.5, r * (0.15 + 0.12 * c.rnd()));
    }
    for (let i = 0, m = round(n * 0.5); i < m; i++) { const g = c.rnd() * TAU, s = launch(r * (0.6 + 1.5 * c.rnd())), d = unit([cos(g) * 0.9 + f[0] * (1 - steep), 1, sin(g) * 0.9 + f[1] * (1 - steep)]); jet(c, t + 0.05 + 0.5 * c.rnd(), [p[0] + cos(g) * r * 0.8, 0, p[2] + sin(g) * r * 0.8], d, s * 1.25, r * 0.3, 0.8); }
    const up = sqrt(2 * H / G); for (let i = 0, m = count(c, 34, 3); i < m; i++) { const k = c.rnd(), h = H * (0.1 + 0.8 * k), g = c.rnd() * TAU; puff(c, { t: t + up * (1 - sqrt(1 - 0.95 * k)) + up * 0.35 * c.rnd(), life: 2.2 + 3.2 * c.rnd(), x: p[0] + f[0] * lean * h + cos(g) * r * 0.6, y: c.floor + h, z: p[2] + f[1] * lean * h + sin(g) * r * 0.6, vx: f[0] * lean * 6, vy: 3, vz: f[1] * lean * 6, kind: KIND.mist, k: 0.6, g: 2.2, s0: r * 0.55, s1: r * (1.4 + 1.1 * c.rnd()), ...color, a: 0.55, in: 0.1, fade: 1.4 }, 'water'); }
    c.sea({ t, x: p[0], z: p[2], R: r * 1.6, lift: min(1.6, c.k.lift * r), foam: 1, milk: 1, dur: 0.2 }); for (let i = 0; i < 3; i++) froth(c, t + 0.2 + i * 0.35, p[0] + f[0] * r * i * 1.5 * (1 - steep), p[2] + f[1] * r * i * 1.5 * (1 - steep), r * (1.6 - 0.3 * i), { dur: a.dur ?? 24, a: 0.85 });
  } },
  // 淺的：擦著海面往前犁，兩側掀起一長排水幕，跳一下、再重重打下去、散掉
  skid: { run: 'flow', rate: 60, make(c, a, t, age) {
    const { p } = c.src(t), v = c.q.vel ?? [0, 0, -90], flat = hypot(v[0], v[2]) || 1, f = [v[0] / flat, v[2] / flat], dur = a.dur ?? 1.5, u = min(1, age / dur), run = flat * 0.62 * dur * (u - u * u * 0.55), H0 = c.z.plumeM * (a.up ?? 0.95), hop = u > 0.2 && u < 0.36 ? 0.12 : 1, H = H0 * hop * (u < 0.36 ? 0.75 : 1.25 - 0.9 * (u - 0.36)), x = p[0] + f[0] * run, z = p[2] + f[1] * run, wide = 1 + 2.2 * u;
    for (let i = 0, n = max(1, round(5 * c.many)); i < n; i++) for (const s of [-1, 1]) { const out = 0.35 + 0.75 * c.rnd(), d = unit([-f[1] * s * out + f[0] * 0.55, 1, f[0] * s * out + f[1] * 0.55]), back = flat * 0.5 / 60 * c.rnd(); jet(c, t + 0.02 * c.rnd(), [x - f[0] * back - f[1] * s * wide * 0.6, 0, z - f[1] * back + f[0] * s * wide * 0.6], d, launch(H * (0.15 + 0.9 * c.rnd() ** 1.3), 0.12) * 1.1, H0 * (0.055 + 0.05 * c.rnd()), 0.86); }
    if (c.rnd() < 0.4 * hop) puff(c, { t, life: 2 + 2.5 * c.rnd(), x, y: c.floor + H * 0.4, z, vx: f[0] * 9 + (c.rnd() - 0.5) * 6, vy: 2.5, vz: f[1] * 9 + (c.rnd() - 0.5) * 6, kind: KIND.mist, k: 0.9, s0: H0 * 0.18, s1: H0 * (0.4 + 0.35 * c.rnd()), ...rgb(SMOKE.water), a: 0.5, in: 0.15, fade: 1.3 }, 'water');
    if (hop === 1 && c.rnd() < 0.22) froth(c, t, x, z, max(1.5, H0 * (0.22 + 0.2 * u)), { dur: 16 + 8 * c.rnd(), a: 0.85, lift: 0.2, grow: 1.7 });
  } },
  // 沒燒完的油在海面燒一小片：越陡越往下鑽，油帶進水裡，幾乎不燒；越淺灑得越開、燒得越大。從一點火苗慢慢長起來
  oilfire: { run: 'flow', rate: 16, make(c, a, t, age, i) {
    const v = c.q.vel ?? [0, -1, 0], sp = hypot(v[0], v[1], v[2]) || 1, kg = (c.q.fuelKg ?? 0) * max(0, 1 + v[1] / sp * 1.35); if (kg < 15 || !c.wet) return; const { p } = c.src(t), ahead = a.wide ?? 0.05, dur = a.dur ?? 24, u = (1 - exp(-age / 3.5)) * min(1, (dur - age) / 5), w = 0.9 * Math.cbrt(kg) * (a.size ?? 1) * (0.2 + 0.8 * u); if (u <= 0.02) return;
    const x = p[0] + v[0] * ahead, z = p[2] + v[2] * ahead, src = () => ({ p: [x, c.floor + 0.15, z], v: [0, 0, 0] }); FIRE.flame.make({ ...c, src, dir: [0, 1, 0], q: { ...c.q, sizeM: w, fire: 0.15 + 0.45 * u } }, { p: 'flame', rate: 16, up: 0.9 }, t, age, i);
    const g = c.rnd() * TAU, life = 5 + 5 * c.rnd(), soft = i % 3 === 0, s = w * (0.34 + 0.2 * c.rnd()); puff(c, { t, life: life * (0.5 + 0.5 * u), x: x + cos(g) * w * 0.25, y: c.floor + w * (0.5 + 0.5 * c.rnd()), z: z + sin(g) * w * 0.25, vx: cos(g) * 0.4, vy: 1.5 + w * 0.5, vz: sin(g) * 0.4, k: 0.5, rise: w * (3 + 7 * u) * (0.6 + 0.7 * c.rnd()), q: 0.2, s0: soft ? s * 1.6 : s, s1: w * (1.5 + 1.5 * c.rnd()) * (0.4 + 0.6 * u), spin: (c.rnd() - 0.5) * 0.5, ...rgb(SMOKE.oil, 0.8 + 0.8 * c.rnd()), a: (soft ? 0.45 : 0.62) * (0.35 + 0.65 * u), in: 0.05, fade: 1.3, ...(soft ? { kind: KIND.mist } : {}) }, 'hold');
  } },
  // ── 機身的火：被風拉長貼著機身。火越旺越長越寬；前面亮、尾端捲成煙
  burn: { run: 'flow', rate: 40, make(c, a, t) {
    const { p, v } = c.src(t), f = c.q.fire ?? 0.7, w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1.5) * (0.45 + 0.55 * f), sp = hypot(v[0], v[1], v[2]); streamer(c, t, p, v, w * 0.75, w * (1.2 + 3.2 * f) * (0.7 + min(0.8, sp / 160)));
    if (c.near && c.rnd() < 0.5 * f) { const d = any3(c.rnd); c.add(birth({ kind: KIND.spark, t, life: 0.3 + 0.5 * c.rnd(), x: p[0], y: p[1], z: p[2], vx: v[0] * 0.7 + d[0] * 5, vy: v[1] * 0.7 + d[1] * 5, vz: v[2] * 0.7 + d[2] * 5, k: 1.6, g: G * 0.5, s0: 0.05, s1: 0.02, ...rgb(LIGHT.fire), a: 1, in: 0, fade: 0.7, heat: 5, cool: 0.5, len: 0.02, seed: c.rnd() })); }
  } },
  // 機身拖的煙：`hurt` 傷得多重，輕傷一縷灰、重傷一條粗黑、快不行了黑煙裡夾火星
  trailing: { run: 'flow', rate: 34, trail: true, make(c, a, t) {
    const { p, v } = c.src(t), hurt = c.q.fire !== undefined ? 0.55 + 0.45 * c.q.fire : c.q.hurt ?? a.power ?? 0.6, w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1) * (0.16 + 0.3 * hurt), k = min(1, max(0, (hurt - 0.3) / 0.35)), col = SMOKE.grey.map((g, i) => g * 1.3 * (1 - k) + SMOKE.oil[i] * k);
    wisp(c, t, p, v, { w, wide: a.wide ?? 5.5, life: (a.life ?? 5) * (0.5 + 0.5 * hurt), a: 0.24 + 0.56 * hurt, rgb: col, late: c.q.fire !== undefined ? 0.05 + 0.06 * c.rnd() : 0, heat: (c.q.fire ?? 0) * 0.85 });
    if (c.q.fire === undefined && hurt > 0.75 && c.near && c.rnd() < 0.35) { const d = any3(c.rnd); c.add(birth({ kind: KIND.spark, t, life: 0.25 + 0.4 * c.rnd(), x: p[0], y: p[1], z: p[2], vx: v[0] * 0.75 + d[0] * 4, vy: v[1] * 0.75 + d[1] * 4, vz: v[2] * 0.75 + d[2] * 4, k: 1.4, g: G * 0.5, s0: 0.05, s1: 0.02, ...rgb(LIGHT.fire), a: 1, in: 0, fade: 0.7, heat: 5, cool: 0.4, len: 0.02, seed: c.rnd() })); }
  } },
  // 油箱在空中爆：火球帶著飛機原來的速度往前拖，邊燒邊散
  fuelball: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), v = (c.q.vel ?? [0, 0, 0]).map(x => x * 1.4), sec = c.z.ballSec, R = c.z.ballM * (a.size ?? 1), go = v.map(x => x * 0.3 * sec / 5);
    // 亮光跟著火球走，不留在原地
    FIRE.ball.make({ ...c, src: () => ({ p, v }), add: (b, r) => c.add(b.kind === KIND.glow ? { ...b, vx: v[0] * 0.3, vy: v[1] * 0.3, vz: v[2] * 0.3, k: 5 / sec, s0: b.s0 * 0.7, s1: b.s1 * 0.7, heat: b.heat * 0.6 } : b, r) }, { ...a, p: 'ball', kind: 'fuel' }, t, 0, 0);
    // 燒完翻出來的黑煙，在火球停下來的地方接手
    for (let i = 0, n = count(c, 14, 4); i < n; i++) { const d = any3(c.rnd), late = sec * (0.75 + 0.6 * c.rnd()); puff(c, { t: t + late, life: 8 + 7 * c.rnd(), x: p[0] + go[0] * 0.85 + d[0] * R * 0.6, y: p[1] + go[1] + R * (0.5 + 0.5 * d[1]), z: p[2] + go[2] * 0.85 + d[2] * R * 0.6, vx: d[0] * R * 0.4, vy: R * 0.5, vz: d[2] * R * 0.4, k: 1.2, rise: R * (0.8 + 1.4 * c.rnd()), q: 0.16, s0: R * 0.35, s1: R * (1 + 0.8 * c.rnd()), spin: (c.rnd() - 0.5) * 0.4, ...rgb(SMOKE.oil, 0.8 + 0.9 * c.rnd()), a: 0.7, in: 0.08, fade: 1.3, heat: 0.7 * c.rnd(), cool: sec * 0.4 }, 'hold'); }
  } },
  // 燒著掉下來的油：一條一條往下淌，後面拖著細黑煙
  rain: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), v = c.q.vel ?? [0, 0, 0], R = c.z.ballM, n = count(c, a.n ?? 14, 3); for (let i = 0; i < n; i++) {
      const d = cone(c.rnd, [0, -0.25, 0], 1.6), s = R * (0.9 + 1.3 * c.rnd()), from = t + (a.dur ?? 0.4) * c.rnd(), b = birth({ x: p[0] + d[0] * R * 0.5 + v[0] * 0.15, y: p[1] + d[1] * R * 0.4, z: p[2] + d[2] * R * 0.5 + v[2] * 0.15, vx: v[0] * 0.35 + d[0] * s, vy: d[1] * s, vz: v[2] * 0.35 + d[2] * s, k: 0.9, g: G, wx: c.wind[0] * 0.4, wz: c.wind[2] * 0.4 }), life = 2 + 2.2 * c.rnd(), w = R * (0.035 + 0.04 * c.rnd());
      // 沿著它真的飛過的路排；每一團不小於到上一團的距離，中間再塞一片軟霧，才接成一條
      for (let j = 0, m = c.near ? 20 : 4, was = where(b, 0); j < m; j++) { const u = (j + 0.6 + 0.4 * c.rnd()) / m, age = life * u ** 1.15, q = where(b, age), gap = hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2]), s0 = max(w * 2, gap * 0.8), thin = 1 - 0.55 * u; was = q;
        const at = (/** @type {any} */ x) => puff(c, { t: from + age, life: 1.7 + 1.5 * c.rnd(), x: q[0], y: q[1], z: q[2], s0, s1: max(w * 5.5, gap * 1.3) * (0.8 + 0.5 * c.rnd()), rise: w * 4 * c.rnd(), q: 0.6, spin: (c.rnd() - 0.5) * 0.8, ...rgb(SMOKE.oil, 0.7 + 0.6 * c.rnd()), a: 0.6 * thin, in: 0.03, fade: 1.4, ...x });
        at({}); if (c.near && j % 2) at({ kind: KIND.mist, s0: max(w * 3, gap * 1.5), s1: max(w * 7, gap * 2.2), a: 0.45 * thin }); }
      c.add(birth({ ...b, kind: KIND.flame, t: from, life, s0: w * 1.6 * c.fat, s1: w * 0.9 * c.fat, r: 1, gr: 1, b: 1, a: 0.95, in: 0.02, fade: 0.5, heat: 1.35, cool: life * 1.5, len: 0.05, seed: c.rnd() }));
    }
  } },
  // ── 高射砲：小而短的橘閃，一團黑煙往四面伸出幾根短臂，停住以後慢慢散、順風走
  airburst: { run: 'once', make(c, a, t) {
    const R = c.z.ballM * (a.size ?? 1), life = a.dur ?? 20, { p } = c.src(t), go = heading(c), arms = c.near ? 7 + round(3 * c.rnd()) : 4, each = c.near ? 4 : 2, core = count(c, a.n ?? 7, 2), col = smoke(a.color ?? 'flak', c.q.mat);
    const blob = (/** @type {readonly number[]} */ d, /** @type {number} */ far, /** @type {number} */ s0, /** @type {number} */ s1, /** @type {number} */ live, /** @type {number} */ hot) => puff(c, { t: t + 0.01 * c.rnd(), life: live, x: p[0], y: p[1], z: p[2], vx: d[0] * far * 9, vy: d[1] * far * 9, vz: d[2] * far * 9, k: 9, rise: R * (0.2 + 0.9 * c.rnd()), q: 0.12, s0, s1, spin: (c.rnd() - 0.5) * 0.35, ...rgb(col, 0.75 + 0.9 * c.rnd()), a: 0.82, in: 0.004, fade: 1.7, heat: hot, cool: 0.05 + 0.04 * c.rnd() });
    for (let i = 0; i < core; i++) blob(any3(c.rnd), R * (0.15 + 0.6 * c.rnd()), R * (0.5 + 0.25 * c.rnd()), R * (1.6 + 0.9 * c.rnd()), life * (0.6 + 0.5 * c.rnd()), 1.6);
    for (let i = 0; i < arms; i++) { const r = any3(c.rnd), d = unit([r[0] + go[0] * 0.45, r[1] + go[1] * 0.45, r[2] + go[2] * 0.45]), far = R * (1.1 + 1.1 * c.rnd()); for (let j = 0; j < each; j++) { const k = (j + 1) / each; blob(cone(c.rnd, d, 0.1), far * k, R * (0.52 - 0.28 * k), R * (1.5 - 0.75 * k) * (0.8 + 0.5 * c.rnd()), life * (0.95 - 0.35 * k) * (0.7 + 0.5 * c.rnd()), 1.2); } }
    for (let i = 0, n = c.near ? 5 : 2; i < n; i++) { const d = any3(c.rnd), l = R * 0.7 * c.rnd(); puff(c, { kind: KIND.mist, t: t + 0.05, life: life * (0.8 + 0.4 * c.rnd()), x: p[0] + d[0] * l, y: p[1] + d[1] * l, z: p[2] + d[2] * l, k: 2, rise: R * 0.6, q: 0.12, s0: R * 0.9, s1: R * (2 + 1.2 * c.rnd()), ...rgb(col, 1 + 0.6 * c.rnd()), a: 0.5, in: 0.01, fade: 1.3 }); }
    if (c.near) for (let i = 0; i < 7; i++) { const d = any3(c.rnd), s = 90 + 130 * c.rnd(); c.add(birth({ kind: KIND.spark, t, life: 0.12 + 0.14 * c.rnd(), x: p[0], y: p[1], z: p[2], vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, k: 3, s0: R * 0.03, s1: R * 0.01, ...rgb(LIGHT.flash), a: 0.9, in: 0, fade: 1, heat: 5, cool: 0.15, len: 0.03, seed: c.rnd() })); }
  } },
  // 主砲的對空彈：往前方噴出一個錐形的火星雨，拖著細白煙，幾秒內燒完
  shower: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), d0 = heading(c), n = count(c, a.n ?? 300, 14), S = c.z.S, life = a.life ?? 4.6, reach = a.speed ?? 62 * S;
    for (let i = 0; i < n; i++) {
      const streak = i % 9 === 0, d = cone(c.rnd, d0, (a.wide ?? 0.4) * sqrt(c.rnd())), s = reach * (0.5 + 0.75 * c.rnd()), k = 0.95, b = birth({ x: p[0], y: p[1], z: p[2], vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, wx: c.wind[0] * 0.3, wz: c.wind[2] * 0.3, k, g: G * 0.9 }), on = life * (0.45 + 0.6 * c.rnd()), size = S * (streak ? 0.17 : 0.07 + 0.06 * c.rnd());
      c.add(birth({ ...b, kind: KIND.spark, t: t + 0.03 * c.rnd(), life: on, s0: size, s1: size * 0.55, ...rgb(LIGHT[c.rnd() < 0.6 ? 'white' : 'flash']), a: 1, in: 0, fade: 0.35, heat: 8.5, cool: on * 0.8, len: 0.1, seed: c.rnd() }));
      if (streak) for (let j = 0, m = c.near ? 12 : 3; j < m; j++) { const age = on * (0.04 + 0.9 * ((j + 0.5 * c.rnd()) / m) ** 1.6), q = where(b, age); puff(c, { t: t + age, life: 3 + 3 * c.rnd(), x: q[0], y: q[1], z: q[2], s0: S * 0.6, s1: S * (1.8 + 1.4 * c.rnd()), rise: S * 0.5, ...rgb(SMOKE.screen, 0.8), a: 0.34, in: 0.08, fade: 1.4 }); }
    }
  } },
  // ── 砲口：火往砲管前方噴，越遠越寬；燒完就是煙，再順風走。一根砲管一團
  gunfire: { run: 'once', make(c, a, t) {
    const { p, v } = c.src(t), d = c.dir, R = c.z.ballM * (a.size ?? 1), far = R * (a.up ?? 3), n = count(c, a.n ?? 26, 5), sec = a.dur ?? 0.4, life = a.life ?? 8, [X, Y] = across(d), K = 5.2 / sec, col = smoke(a.color ?? 'powder', c.q.mat), seq = a.fuel ? c.roll('powder') : null;
    // 大的砲口：先用貼圖序列的火球，一顆比一顆大、一路排到前面，團塊鋪在外圈
    if (seq) for (let i = 0, m = c.near ? 4 : 2; i < m; i++) { const k = (i + 0.4 + 0.3 * c.rnd()) / m, off = any3(c.rnd), dist = far * (0.12 + 0.72 * k); roll(c, 'powder', seq, sec * (1 + 0.5 * c.rnd()), R * (0.42 + 0.55 * k), { t: t + 0.05 * sec * i, x: p[0] + d[0] * R * 0.15, y: p[1] + d[1] * R * 0.15, z: p[2] + d[2] * R * 0.15, vx: v[0] * 0.4 + (d[0] * dist + off[0] * R * 0.1) * K, vy: v[1] * 0.4 + (d[1] * dist + off[1] * R * 0.1) * K, vz: v[2] * 0.4 + (d[2] * dist + off[2] * R * 0.1) * K, k: K, rise: R * 0.6, q: 0.35, ...rgb(col, 0.7 + 0.3 * c.rnd()) }); }
    for (let i = 0; i < n; i++) {
      const k = (i + c.rnd()) / n, g = c.rnd() * TAU, r = R * (0.08 + 0.44 * k ** 0.9) * sqrt(c.rnd()), dist = far * (0.1 + 0.9 * k), side = [0, 1, 2].map(q => (X[q] * cos(g) + Y[q] * sin(g)) * r), s = R * (0.2 + 0.42 * k) * (0.85 + 0.5 * c.rnd()), back = i % 5 === 4 ? 0.35 : 1;
      puff(c, { t: t + 0.04 * sec * c.rnd(), life: life * (0.45 + 0.65 * c.rnd()), x: p[0] + d[0] * R * 0.1, y: p[1] + d[1] * R * 0.1, z: p[2] + d[2] * R * 0.1, vx: v[0] * 0.4 + (d[0] * dist * back + side[0]) * K, vy: v[1] * 0.4 + (d[1] * dist * back + side[1]) * K, vz: v[2] * 0.4 + (d[2] * dist * back + side[2]) * K, k: K, rise: R * (0.5 + 1.3 * c.rnd()), q: 0.35, s0: s * 0.6, s1: s * (a.wide ?? 2.2) * (1 + 0.55 * c.rnd()), spin: (c.rnd() - 0.5) * 0.7, ...rgb(col, 0.5 + 0.6 * c.rnd()), a: a.power ?? 0.9, in: 0.004, fade: 1.6, heat: (1.75 - 0.35 * k) * (0.85 + 0.3 * c.rnd()), cool: sec * (0.45 + 0.55 * c.rnd()) * (1.15 - 0.45 * k) }, life >= 10 ? 'hold' : undefined);
    }
    if (c.near) for (let i = 0; i < 4; i++) { const e = cone(c.rnd, d, 0.16), l = far * (0.5 + 0.35 * c.rnd()), sp = l * 0.5 / (sec * 0.55); c.add(birth({ kind: KIND.flame, t: t + 0.02 * i * sec, life: sec * (0.45 + 0.3 * c.rnd()), x: p[0], y: p[1], z: p[2], vx: v[0] + e[0] * sp, vy: v[1] + e[1] * sp, vz: v[2] + e[2] * sp, wx: v[0] + e[0] * sp * 0.6, wy: v[1] + e[1] * sp * 0.6, wz: v[2] + e[2] * sp * 0.6, k: 3, s0: R * 0.3, s1: R * 0.5, r: 1, gr: 1, b: 1, a: 1, in: 0.05, fade: 0.8, heat: 1.7, cool: sec, len: l * 0.4 / sp, seed: c.rnd() }), 'own'); }
    // 砲管裡剩下的：一縷煙從砲口慢慢冒
    if (a.fuel && c.near) for (let i = 0; i < 5; i++) puff(c, { t: t + sec + 0.45 * (i + c.rnd()), life: 2 + 1.5 * c.rnd(), x: p[0], y: p[1], z: p[2], vx: v[0] + d[0] * R * 0.8, vy: v[1] + d[1] * R * 0.8, vz: v[2] + d[2] * R * 0.8, k: 1.5, rise: R * 0.4, s0: R * 0.05, s1: R * 0.3, ...rgb(SMOKE.grey, 1.4), a: 0.35 * (1 - i / 6), in: 0.1, fade: 1.4 });
  } },
  // 砲口的風把海面壓平、打出一片白：砲管前方一長條，邊上掀起一圈細水霧
  press: { run: 'once', make(c, a, t) {
    if (!c.wet) return; const { p } = c.src(t), R = c.z.ballM * (a.size ?? 1), l = hypot(c.dir[0], c.dir[2]), high = p[1] - c.floor; if (l < 0.2 || high > R * 3.2) return; const f = [c.dir[0] / l, c.dir[2] / l], k = min(1, 1.35 - high / (R * 3.2)), color = rgb(SMOKE.water);
    for (let i = 0; i < 4; i++) { const at = R * (0.35 + 0.85 * i), r = R * (0.75 + 0.28 * i) * (0.9 + 0.2 * c.rnd()), x = p[0] + f[0] * at, z = p[2] + f[1] * at, late = 0.03 + 0.03 * i; c.mark(mark({ kind: MARK.foam, t: t + late, dur: (a.dur ?? 1.8) * (0.8 + 0.5 * c.rnd()), x, y: c.floor, z, r0: r * 0.55, r1: r * 1.45, ...color, a: (a.power ?? 0.8) * k * (1 - 0.13 * i), in: 0.05, fade: 1.3, wet: 1, seed: c.rnd(), level: 1 })); if (i === 1) c.sea({ t: t + late, x: p[0] + f[0] * R, z: p[2] + f[1] * R, x2: p[0] + f[0] * R * 2.6, z2: p[2] + f[1] * R * 2.6, R: R * 0.8, lift: -0.45 * k, foam: 0.7 * k, milk: 0.35, dur: 0.12, join: true }); }
    for (let i = 0, n = count(c, a.n ?? 16, 2); i < n; i++) { const at = R * (0.3 + 2.9 * c.rnd()), s = c.rnd() < 0.5 ? -1 : 1, out = R * (1 + 1.4 * c.rnd()); puff(c, { t: t + 0.06 + 0.1 * c.rnd(), life: 1.2 + 1.5 * c.rnd(), x: p[0] + f[0] * at - f[1] * s * R * 0.4, y: c.floor + R * 0.08, z: p[2] + f[1] * at + f[0] * s * R * 0.4, vx: (f[0] * 0.6 - f[1] * s) * out * 1.8, vy: R * 0.22, vz: (f[1] * 0.6 + f[0] * s) * out * 1.8, kind: KIND.mist, k: 2, rise: R * 0.12, s0: R * 0.16, s1: R * (0.5 + 0.35 * c.rnd()), ...color, a: 0.5 * k, in: 0.08, fade: 1.3 }, 'water'); }
  } },
  // 機槍、機砲：星形的閃，每一發根數、長短、角度都不同。跟著槍口走，所以每一格重畫
  star: { run: 'hold', make(c, a, t, age) {
    const { p } = c.src(t), d = c.dir, R = c.z.ballM * (a.size ?? 1), k = max(0.25, 1 - age / (a.dur ?? 0.045)) * c.calm ** 0.5, [X, Y] = across(d), n = c.near ? 4 + round(3 * c.rnd()) : 2, turn = c.rnd() * TAU;
    const ray = (/** @type {readonly number[]} */ e, /** @type {number} */ l, /** @type {number} */ w) => c.quick(birth({ kind: KIND.flame, t, life: 1, x: p[0] + e[0] * l * 0.5, y: p[1] + e[1] * l * 0.5, z: p[2] + e[2] * l * 0.5, vx: e[0], vy: e[1], vz: e[2], s0: w, s1: w, r: 1, gr: 1, b: 1, a: k, fade: 0, heat: 1.75, cool: 1e6, len: l * 0.42, seed: c.rnd() }));
    ray(d, R * (2.6 + 1.6 * c.rnd()), R * 0.42); for (let i = 0; i < n; i++) { const g = turn + (i + 0.5 * c.rnd()) / n * TAU, lean = 0.35 + 0.5 * c.rnd(), e = unit([0, 1, 2].map(q => d[q] * lean + X[q] * cos(g) + Y[q] * sin(g))); ray(e, R * (0.9 + 1.1 * c.rnd()), R * 0.2); }
    c.quick(glow(c, t, [p[0] + d[0] * R * 0.3, p[1] + d[1] * R * 0.3, p[2] + d[2] * R * 0.3], R * 1.1, 1, LIGHT.flash, 3.4 * k));
  } },
  // ── 尾跡。火箭：噴口後面一道白亮的火，接一條又濃又直的白煙，越後面越寬越散
  motor: { run: 'hold', make(c, a, t) {
    const { p, v } = c.src(t), sp = hypot(v[0], v[1], v[2]), back = sp > 3 ? unit([-v[0], -v[1], -v[2]]) : [0, -1, 0], w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), shake = 0.85 + 0.15 * sin(t * 91 + w * 7) * sin(t * 57);
    for (const [l, s, h] of [[7 * shake, 0.62, 1.25], [3.4, 0.4, 2]]) c.quick(birth({ kind: KIND.flame, t, life: 1, x: p[0] + back[0] * w * l * 0.5, y: p[1] + back[1] * w * l * 0.5, z: p[2] + back[2] * w * l * 0.5, vx: back[0], vy: back[1], vz: back[2], s0: w * s, s1: w * s, r: 1, gr: 1, b: 1, a: 1, fade: 0, heat: h, cool: 1e6, len: w * l * 0.42, seed: (t * 13) % 1 }));
    c.quick(glow(c, t, p, w * 2.6, 1, LIGHT.flash, 4.5)); c.lamp({ p: [p[0], p[1], p[2]], color: LIGHT.flash, power: 240 * w * w, radiusM: 150 * w, sizeM: w });
  } },
  contrail: { run: 'flow', rate: 34, trail: true, make(c, a, t) { const { p, v } = c.src(t), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1); wisp(c, t, p, v, { w, wide: a.wide ?? 6, life: a.life ?? 5, a: a.power ?? 0.62, rgb: smoke(a.color ?? 'steam', c.q.mat), late: 0.012, up: 0, stir: a.speed ?? w * 2.2, near: 0.95 }); } },
  // 魚雷：氣泡浮上來的一條細白線。剛浮上來最白最細，隔幾秒就散成淡淡一條
  bubbles: { run: 'flow', rate: 26, make(c, a, t) {
    if (!c.wet) return; const { p, v } = c.src(t), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), sp = hypot(v[0], v[2]) || 1, late = max(0, c.floor - p[1]) / 6, back = sp * (c.every ?? 0.04) * c.rnd(), off = (c.rnd() - 0.5) * w * 0.7, x = p[0] - v[0] / sp * back - v[2] / sp * off, z = p[2] - v[2] / sp * back + v[0] / sp * off, side = (c.rnd() - 0.5) * 0.22;
    c.add(birth({ kind: KIND.mist, t: t + late, life: (a.life ?? 10) * (0.45 + 0.75 * c.rnd()), x, y: c.floor + 0.05, z, vx: -v[2] / sp * side, vz: v[0] / sp * side, s0: w * 0.36 * c.fat, s1: w * (1 + 0.8 * c.rnd()) * c.fat, ...rgb(SMOKE.water), a: a.power ?? 0.85, in: 0.03, fade: 1.6, rot: c.rnd() * TAU, seed: c.rnd() }), 'water');
    if (c.rnd() < 0.3) c.sea({ t: t + late, x, z, x2: x - v[0] / sp * 3, z2: z - v[2] / sp * 3, R: max(w * 0.6, 0.6), foam: 0.55, milk: 0.5, join: true });
  } },
  // 曳光彈：白熱的頭，後面一段橘色的光；遠了還是看得到一個點
  bolt: { run: 'hold', make(c, a, t) {
    const { p, v } = c.src(t), size = max(0.045, c.z.S * 0.13) * (a.size ?? 1), color = LIGHT[a.color ?? 'tracer'] ?? LIGHT.tracer, ray = { kind: KIND.spark, t, life: 1, vx: v[0], vy: v[1], vz: v[2], a: 1, fade: 0, cool: 1e6, seed: 0 }, dur = a.dur ?? 0.03;
    c.quick(birth({ ...ray, x: p[0] - v[0] * dur * 0.5, y: p[1] - v[1] * dur * 0.5, z: p[2] - v[2] * dur * 0.5, s0: size * 3.6, s1: size * 3.6, ...rgb(color), heat: 2.6, len: dur })); c.quick(birth({ ...ray, x: p[0], y: p[1], z: p[2], s0: size * 1.6, s1: size * 1.6, ...rgb(LIGHT.flash), heat: 5, len: dur * 0.14 })); if (c.near) c.quick(glow(c, t, p, size * 13, 1, color, 1.6));
  } },
  // 熱焰彈：白得刺眼的一點，往後往下掉，忽明忽暗，拖一條白煙
  magnesium: { run: 'hold', make(c, a, t, age) {
    const { p } = fallen(c, t, age, 0.55), w = (c.q.sizeM ?? 0.35) * (a.size ?? 1), left = min(1, max(0, (c.until - t) / 0.6)), k = (0.8 + 0.2 * sin(t * 47 + c.z.S * 5) * sin(t * 71)) * left * min(1, age / 0.08 + 0.3); if (k <= 0) return;
    c.quick(glow(c, t, p, w * 9, 1, LIGHT.white, 2.2 * k)); c.quick(glow(c, t, p, w * 2.6, 1, LIGHT.white, 14 * k)); c.lamp({ p, color: LIGHT.white, power: 45 * k, radiusM: 60, sizeM: w }); // 只照亮身邊幾公尺的煙，後面的留在夜色裡，才看得出一顆一顆
    const d = c.near ? 5 : 0; for (let i = 0; i < d; i++) { const g = i / d * TAU + t * 3; c.quick(birth({ kind: KIND.spark, t, life: 1, x: p[0], y: p[1], z: p[2], vx: cos(g), vy: sin(g), vz: 0.2, s0: w * 0.2, s1: w * 0.2, ...rgb(LIGHT.white), a: 0.6 * k, fade: 0, heat: 6, cool: 1e6, len: w * (2 + 2 * sin(t * 40 + i * 9)), seed: 0 })); }
  } },
  flaresmoke: { run: 'flow', rate: 24, trail: true, make(c, a, t, age) { const { p, v } = fallen(c, t, age, 0.55), w = (c.q.sizeM ?? 0.35) * (a.size ?? 1); wisp(c, t, p, v, { w: w * 0.8, wide: a.wide ?? 7, life: a.life ?? 4, a: a.power ?? 0.6, rgb: SMOKE.steam, up: 0, stir: w * 2, near: 1.1 }); if (c.near && c.rnd() < 0.5) { const d = any3(c.rnd); c.add(birth({ kind: KIND.spark, t, life: 0.2 + 0.35 * c.rnd(), x: p[0], y: p[1], z: p[2], vx: v[0] * 0.6 + d[0] * 6, vy: v[1] * 0.6 + d[1] * 6, vz: v[2] * 0.6 + d[2] * 6, k: 1.5, g: G, s0: 0.05, s1: 0.02, ...rgb(LIGHT.white), a: 1, in: 0, fade: 0.8, heat: 6, cool: 0.4, len: 0.03, seed: c.rnd() })); } } },
};
/** 沒給多長時照重量猜 @param {number | undefined} kg */
function cbrtLen(kg) { return max(7, min(24, 0.66 * Math.cbrt(kg ?? 3000))); }
/** 一塊殘骸落水、落地 @param {Ctx} c @param {number} t @param {import('../draw/wrecks.js').Bit} b */
function dropIn(c, t, b) {
  const [x, , z] = b.p1, heavy = b.kind === 'body' || b.kind.startsWith('nose'), H = min(22, b.big * (heavy ? 1.6 : 0.8) * (0.35 + b.fast / 70)), r = b.big * 0.32;
  if (!c.wet) { for (let i = 0, n = count(c, heavy ? 9 : 4, 1); i < n; i++) { const g = c.rnd() * TAU, s = b.big * (0.6 + c.rnd()); puff(c, { t, life: 3 + 4 * c.rnd(), x, y: c.ground(x, z) + 0.3, z, vx: cos(g) * s, vy: s * 1.2 * c.rnd(), vz: sin(g) * s, k: 1.6, rise: b.big * 0.6, s0: b.big * 0.14, s1: b.big * (0.4 + 0.4 * c.rnd()), ...rgb(smoke('mat', c.q.mat === 'steel' ? 'soil' : c.q.mat)), a: 0.6, in: 0.05, fade: 1.3 }); } return; }
  if (heavy) c.tower({ t, x, y: c.floor - 0.3, z, H, root: r * 0.7, flare: 1.4, ragged: 0.8, lean: [0, 0], ...rgb(SMOKE.water), a: 0.85, seed: c.rnd(), level: c.level, long: 0.95 });
  for (let i = 0, n = count(c, heavy ? 22 : 12, 3); i < n; i++) { const g = c.rnd() * TAU, out = 0.12 + 0.6 * c.rnd(); jet(c, t + 0.05 * c.rnd(), [x + cos(g) * r * 0.5, 0, z + sin(g) * r * 0.5], unit([cos(g) * out, 1, sin(g) * out]), launch(H * (0.15 + 0.85 * c.rnd()), 0.12), r * (0.3 + 0.2 * c.rnd())); }
  froth(c, t, x, z, r * 1.6, { dur: heavy ? 18 : 10, a: 0.75, lift: 0.2 });
}
