// 零件的總表：每一種把「大小」變成幾片粒子、幾片貼花。效果檔的 parts 只是照順序點名。一類一個檔，放在 ../parts/。
// run：once＝那一刻噴一次；flow＝一直冒，每一片各叫一次；hold＝撐著的那段時間每一格叫一次。
import { KIND, birth, where } from '../draw/pool.js';
import { FIRE } from '../parts/fire.js';
import { G, TAU, any3, cone, cos, count, glow, max, min, puff, rgb, round, sin, slope, sqrt, water } from '../parts/kit.js';
import { LIGHTS } from '../parts/light.js';
import { SMOKES } from '../parts/smoke.js';
import { MARK, mark } from '../draw/decals.js';
import { CHIP, DUST, LIGHT, SMOKE, smoke } from './colors.js';
import { blaze } from './size.js';
/** @typedef {import('./types.js').Part} Part */
/** @typedef {import('./types.js').Size} Size */
/** @typedef {import('./types.js').Dose} Dose */
/** @typedef {import('../draw/pool.js').Birth} Birth */
/**
 * 零件拿得到的：`z` 尺寸、`q` 物理量、`rnd` 亂數、`src(t)` 那一刻從哪裡噴（位置與速度）、`dir` 往哪噴、`floor` 地面或水面多高、`wind` 風、`many` 片數的倍數、`fat` 片少的時候放大多少、`calm` 減少閃光的倍數、`roll` 這種火球的貼圖序列（圖還沒到或太遠是 null，用團塊）、`ball` 這個效果的火球是哪一種（沒有火球是 null）
 * @typedef {{ z: Size, q: Dose, rnd: () => number, src: (t: number) => { p: number[], v: number[] }, dir: readonly number[], wet: boolean, floor: number, slope: readonly number[], wind: readonly number[], many: number, fat: number, gap?: number, every?: number, calm: number, near: boolean, roll: (kind: string) => import('../draw/sheets.js').Roll | null, ball: 'he' | 'fuel' | 'powder' | null, level: number,
 *   add(b: Birth, room?: import('../draw/pool.js').Room): void, mark(m: any): void, quick(b: Birth): void, quickMark(m: any): void, lamp(l: { p: readonly number[], color: readonly number[], power: number, radiusM: number, sizeM?: number }): void, glare(power: number, sec: number): void, haze(h: import('../draw/heat.js').Haze): void, veil(kind: 'fog' | 'lens' | 'white', amount: number): void, calmFlash(sizeM: number): number, child(id: string, at: readonly number[], t: number, o: { chargeKg?: number, sizeM?: number }): void, until: number }} Ctx
 */
/** @typedef {{ run: 'once' | 'flow' | 'hold', rate?: number, make(c: Ctx, part: Part, t: number, age: number, i: number): void }} Kind */
/** @type {Readonly<Record<string, Kind>>} */
export const PARTS = {
  ...FIRE, ...SMOKES, ...LIGHTS,
  // 土柱：往上噴、照重力掉下來
  soil: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 20, 3), H = max(c.z.ballM * 4, 0.8) * (a.size ?? 1), v0 = sqrt(2 * G * H), col = smoke(a.color ?? 'mat', c.q.mat), { p } = c.src(t);
    for (let i = 0; i < n; i++) { const d = cone(c.rnd, c.dir, 0.45), s = v0 * (0.35 + 0.65 * sqrt((i + c.rnd()) / n)); c.add(birth({ kind: KIND.puff, t: t + c.rnd() * 0.05, life: 2.1 * v0 / G, x: p[0], y: p[1], z: p[2], vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, wx: c.wind[0] * 0.4, wz: c.wind[2] * 0.4, k: 0.25, g: G, rot: c.rnd() * TAU, spin: 0.5, seed: c.rnd(), s0: H * 0.07 * c.fat, s1: H * (0.13 + 0.09 * c.rnd()) * c.fat, ...rgb(col, 0.7 + 0.4 * c.rnd()), a: 0.92, in: 0.02, fade: 0.9, floor: c.floor - H * 0.05 })); }
  } },
  // ── 水
  plume: { run: 'once', make(c, a, t0) {
    const H = c.z.plumeM * (a.size ?? 1), r = c.z.rootM * (a.size ?? 1); if (H < 0.05) return;
    const n = count(c, a.n ?? 70, 8), t = t0 + c.z.waitSec, v0 = sqrt(2 * G * H) * 1.06, { p } = c.src(t), tint = a.color ? smoke(a.color, c.q.mat) : null;
    for (let i = 0; i < n; i++) {
      // 速度平均分，柱子從根到頂都有水；中間的最快，邊上的慢而散
      const k = (i + c.rnd()) / n, side = c.rnd() * TAU, off = r * 0.75 * sqrt(c.rnd()) * (1.1 - 0.5 * k), s = v0 * (0.12 + 0.88 * sqrt(k)), lean = (0.02 + 0.09 * (1 - k)) * s;
      water(c, { t: t + c.rnd() * 0.22, life: 2.05 * s / G + 0.4, x: p[0] + cos(side) * off, y: c.floor + 0.1, z: p[2] + sin(side) * off, vx: cos(side) * lean, vy: s, vz: sin(side) * lean, s0: r * 0.5, s1: r * (0.75 + 0.5 * c.rnd()), a: 0.95, in: 0.015, fade: 0.55, len: 0.16, ...(tint ? rgb(tint) : {}) });
    }
    // 頂端的霧停幾秒，隨風走
    for (let i = 0, m = count(c, 9, 1); i < m; i++) puff(c, { t: t + v0 / G * (0.75 + 0.3 * c.rnd()), life: 4 + 4 * c.rnd(), x: p[0] + (c.rnd() - 0.5) * r * 2, y: c.floor + H * (0.45 + 0.5 * c.rnd()), z: p[2] + (c.rnd() - 0.5) * r * 2, vy: -1.5, k: 0.5, s0: r * 0.8, s1: r * (1.8 + c.rnd()), ...rgb(tint ?? SMOKE.water), a: 0.35, in: 0.2, fade: 1.2 }, 'water');
  } },
  crown: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 22, 3), r = max(c.z.rootM, 0.15) * (a.size ?? 1), H = max(c.z.plumeM * 0.35, r * 1.2) * (a.up ?? 1), v0 = sqrt(2 * G * H), { p } = c.src(t);
    for (let i = 0; i < n; i++) { const g = (i + c.rnd()) / n * TAU, s = v0 * (0.5 + 0.5 * c.rnd()); water(c, { t: t + c.rnd() * 0.05, life: 2.05 * s / G + 0.15, x: p[0] + cos(g) * r * 0.5, y: c.floor + 0.05, z: p[2] + sin(g) * r * 0.5, vx: cos(g) * s * 0.35, vy: s, vz: sin(g) * s * 0.35, s0: r * 0.28, s1: r * 0.55, a: 0.9, in: 0.01, fade: 0.7, len: 0.08 }); }
  } },
  // 柱子塌下來，貼著海面往外擴的白霧
  surge: { run: 'once', make(c, a, t0) {
    const H = c.z.plumeM, r = max(c.z.rootM, 0.3) * (a.size ?? 1); if (H < 3) return; const t = t0 + c.z.waitSec + 1.65 * sqrt(2 * H / G), n = count(c, a.n ?? 22, 4), { p } = c.src(t);
    for (let i = 0; i < n; i++) { const g = (i + c.rnd()) / n * TAU, s = r * (1.6 + 0.8 * c.rnd()); puff(c, { t: t + c.rnd() * 0.6, life: 3.5 + 3 * c.rnd(), x: p[0] + cos(g) * r * 0.6, y: c.floor + r * 0.25, z: p[2] + sin(g) * r * 0.6, vx: cos(g) * s, vy: 0.5, vz: sin(g) * s, k: 0.8, rise: r * 0.4, q: 0.4, s0: r * 0.5, s1: r * (1.1 + 0.5 * c.rnd()), ...rgb(SMOKE.water), a: 0.5, in: 0.12, fade: 1.3 }, 'water'); }
  } },
  // 氣泡湧上來：一片白、鼓一點
  boil: { run: 'flow', make(c, a, t) {
    const r = max(c.z.rootM, (c.q.sizeM ?? 0) * 0.5, 0.3) * (a.size ?? 1), g = c.rnd() * TAU, d = r * sqrt(c.rnd()), { p } = c.src(t), s = sqrt(2 * G * r * 0.25) * (0.5 + 0.6 * c.rnd());
    water(c, { t, life: 0.9 + 0.7 * c.rnd(), x: p[0] + cos(g) * d, y: c.floor - 0.1, z: p[2] + sin(g) * d, vx: cos(g) * s * 0.2, vy: s, vz: sin(g) * s * 0.2, s0: r * 0.16, s1: r * 0.34, a: 0.8, in: 0.1, fade: 1 });
  } },
  // 一整排水牆：船身打在水上、翻覆、斷開、艦艏上浪
  sheet: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 40, 6), long = (a.wide ?? 6) * max(c.z.rootM, 0.5), H = max(c.z.plumeM, 1) * (a.up ?? 0.5), v0 = sqrt(2 * G * H), { p, v } = c.src(t), l = Math.hypot(c.dir[0], c.dir[2]), f = l > 0.1 ? [c.dir[0] / l, c.dir[2] / l] : [1, 0];
    for (let i = 0; i < n; i++) { const at = ((i + c.rnd()) / n - 0.5) * long, s = v0 * (0.35 + 0.65 * c.rnd()); water(c, { t: t + (a.dur ?? 0.4) * c.rnd(), life: 2.05 * s / G + 0.3, x: p[0] - f[1] * at, y: c.floor, z: p[2] + f[0] * at, vx: v[0] * 0.3 + f[0] * s * 0.4, vy: s, vz: v[2] * 0.3 + f[1] * s * 0.4, s0: H * 0.1, s1: H * (0.18 + 0.1 * c.rnd()), a: 0.9, in: 0.02, fade: 0.7, len: 0.1 }); }
  } },
  // 灌進去、流下來的水
  pour: { run: 'flow', make(c, a, t) {
    const w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), { p, v } = c.src(t), d = cone(c.rnd, c.dir, 0.3), s = a.speed ?? 4;
    c.add(birth({ kind: KIND.water, t, life: 1.4, x: p[0] + (c.rnd() - 0.5) * w, y: p[1] + c.rnd() * w * 0.4, z: p[2] + (c.rnd() - 0.5) * w, vx: v[0] + d[0] * s, vy: v[1] + d[1] * s * 0.3, vz: v[2] + d[2] * s, g: G, k: 0.2, s0: w * 0.12, s1: w * 0.3, ...rgb(SMOKE.water), a: 0.75, in: 0.05, fade: 0.8, seed: c.rnd(), rot: c.rnd() * TAU, len: 0.12, floor: a.kind === 'inside' ? -1e6 : c.floor }), 'water');
  } },
  // ── 貼在海面、地面的
  ring: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), R = (c.wet ? c.z.seaM : c.z.waveM) * (a.size ?? 1), dur = a.dur ?? (c.wet ? c.z.waveSec * 2.2 : c.z.waveSec);
    c.mark(mark({ kind: MARK.foam, t, dur, x: p[0], y: c.floor, z: p[2], ...slope(c), r0: R * 0.05, r1: R, inner: a.wide ?? 0.86, ...rgb(c.wet ? SMOKE.water : smoke('mat', c.q.mat)), a: (a.power ?? 0.75), in: 0.01, fade: 1.4, wet: c.wet ? 1 : 0, seed: c.rnd() }));
  } },
  foam: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), R = max(c.z.rootM * 1.7, 0.5, a.kind === 'point' ? (c.q.sizeM ?? 0) : 0) * (a.size ?? 1); if (!c.wet) return;
    c.mark(mark({ kind: MARK.foam, t, dur: a.dur ?? 22, x: p[0], y: c.floor, z: p[2], r0: R * 0.5, r1: R * 1.8, ...rgb(SMOKE.water), a: a.power ?? 0.85, in: 0.03, fade: 1.1, wet: 1, seed: c.rnd(), level: 1 }));
  } },
  // 魚雷、船拖的白線：貼著水面的一串小泡沫
  streakfoam: { run: 'flow', make(c, a, t) {
    const { p, v } = c.src(t), w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), sp = Math.hypot(v[0], v[2]) || 1, off = (c.rnd() - 0.5) * w;
    c.add(birth({ kind: KIND.puff, t, life: (a.life ?? 10) * (0.7 + 0.5 * c.rnd()), x: p[0] - v[2] / sp * off, y: c.floor + w * 0.08, z: p[2] + v[0] / sp * off, s0: max(w * 0.5 * c.fat, (c.gap ?? 0) * 0.6), s1: max(w * 1.5 * c.fat, c.gap ?? 0), ...rgb(SMOKE.water), a: a.power ?? 0.5, in: 0.04, fade: 1.1, rot: c.rnd() * TAU, seed: c.rnd() }), 'water');
  } },
  slick: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), R = max(c.q.sizeM ?? 0, c.q.radiusM ?? 0, c.z.ballM * 2) * (a.size ?? 1);
    c.mark(mark({ kind: MARK.oil, t, dur: a.dur ?? 300, x: p[0], y: c.floor, z: p[2], r0: R * 0.4, r1: R * 1.4, r: 0.012, gr: 0.012, b: 0.015, a: a.power ?? 0.75, in: 0.05, fade: 0.6, wet: 1, seed: c.rnd(), level: 2, wx: c.wind[0] * 0.03, wz: c.wind[2] * 0.03 }));
  } },
  scar: { run: 'once', make(c, a, t) {
    if (c.wet || c.q.medium === 'air' || c.q.medium === 'skin' || c.q.medium === 'inside') return; const { p } = c.src(t), R = max(c.z.craterM * 1.3, 0.12) * (a.size ?? 1);
    c.mark(mark({ kind: MARK.scorch, t, dur: a.dur ?? 300, x: p[0], y: c.floor, z: p[2], ...slope(c), r0: R, r1: R, ...rgb(c.q.mat === 'concrete' ? DUST.concrete : [0.02, 0.018, 0.016]), a: a.power ?? 0.8, in: 0, fade: 0.25, seed: c.rnd(), level: 2 }));
  } },
  // ── 實體
  wave: { run: 'once', make(c, a, t) {
    const { p } = c.src(t), R = c.z.waveM * (a.size ?? 1); if (R < 4 || c.many < 0.12) return;
    c.add(birth({ kind: KIND.shell, t, life: a.dur ?? c.z.waveSec, x: p[0], y: p[1], z: p[2], s0: R * 0.1, s1: R, r: 1, gr: 1, b: 1, a: a.power ?? 0.22, in: 0, fade: 1.3, seed: c.rnd() }));
  } },
  chip: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 24, 2), v0 = min(85, sqrt(max(c.z.chipM, 2) * G)) * (a.speed ?? 1), kind = a.kind ?? 'plate', col = CHIP[kind] ?? CHIP.plate, size = max(0.05, min(1.6, 0.075 * c.z.S)) * (a.size ?? 1), { p, v } = c.src(t); let falls = c.near ? 4 : 0;
    for (let i = 0; i < n; i++) {
      const d = cone(c.rnd, c.dir, a.wide ?? 0.9), s = v0 * (0.2 + 0.8 * c.rnd()), hot = c.rnd() < (a.fuel ?? 0), fly = max(0.8, 2.2 * s * max(0.2, d[1]) / G) + 1.2;
      const b = birth({ kind: KIND.chip, t, life: fly, x: p[0], y: p[1], z: p[2], vx: v[0] * 0.5 + d[0] * s, vy: v[1] * 0.5 + d[1] * s, vz: v[2] * 0.5 + d[2] * s, k: 0.25, g: G, rot: c.rnd() * TAU, spin: (c.rnd() - 0.5) * 18, seed: c.rnd(), s0: size * (0.5 + c.rnd()), s1: size * (0.5 + c.rnd()), ...rgb(col, 0.7 + 0.6 * c.rnd()), a: 1, in: 0, fade: 0.05, heat: hot ? 1.1 : 0, cool: 1.5, floor: c.floor, stick: c.wet ? 0 : 1 });
      c.add(b);
      if (hot && c.near) for (let j = 0, m = count(c, 5, 1); j < m; j++) { const age = fly * 0.6 * (j + 1) / (m + 1), q = where(b, age); if (q[1] > c.floor) puff(c, { t: t + age, life: 1.6 + c.rnd(), x: q[0], y: q[1], z: q[2], s0: size * 1.2, s1: size * 5, rise: 2, q: 0.6, ...rgb(SMOKE.oil), a: 0.55, in: 0.05, fade: 1.3 }); }
      if (falls > 0) { let hit = 0; for (let k = 1; k <= 24 && !hit; k++) { const age = fly * k / 24; if (where(b, age)[1] < c.floor) hit = age; } if (hit > 0.3) { falls--; const q = where(b, hit), m = size * 6; if (c.wet) for (let k = 0; k < 2; k++) water(c, { t: t + hit, life: 0.7 + 0.3 * c.rnd(), x: q[0], y: c.floor, z: q[2], vy: sqrt(2 * G * m), s0: m * 0.12, s1: m * 0.3, a: 0.85, in: 0.02, fade: 0.8, len: 0.08 }); else puff(c, { t: t + hit, life: 1.4, x: q[0], y: c.floor + 0.2, z: q[2], s0: m * 0.15, s1: m * 0.5, rise: m * 0.3, ...rgb(smoke('mat', c.q.mat)), a: 0.6, in: 0.05, fade: 1.2 }); } }
    }
  } },
  // 大塊的：機身、砲塔、屋頂、牆。替身先用大的碎片
  bits: { run: 'once', make(c, a, t) {
    const n = max(1, a.n ?? 6), w = (c.q.sizeM ?? c.z.ballM) * (a.size ?? 0.5), { p, v } = c.src(t), sp = a.speed ?? 12, col = CHIP[a.kind ?? 'plate'] ?? CHIP.plate, life = a.dur ?? 8, drag = a.life ?? 0.12;
    for (let i = 0; i < n; i++) {
      const d = cone(c.rnd, c.dir, 1.1), s = sp * (0.4 + 0.8 * c.rnd()), b = birth({ kind: KIND.chip, t: t + (a.wide ?? 0) * i / n, life, x: p[0] + (c.rnd() - 0.5) * w, y: p[1], z: p[2] + (c.rnd() - 0.5) * w, vx: v[0] * 0.9 + d[0] * s, vy: v[1] * 0.9 + d[1] * s, vz: v[2] * 0.9 + d[2] * s, wx: c.wind[0] * 0.3, wz: c.wind[2] * 0.3, k: drag, g: G, rot: c.rnd() * TAU, spin: (c.rnd() - 0.5) * 5, seed: c.rnd(), s0: w * (0.3 + 0.4 * c.rnd()), s1: w * (0.3 + 0.4 * c.rnd()), ...rgb(col, 0.8 + 0.4 * c.rnd()), a: 1, in: 0, fade: 0.05, floor: c.floor, stick: c.wet ? 0 : 1 });
      c.add(b); if (a.fuel) for (let j = 0, m = count(c, 16, 2); j < m; j++) { const age = life * 0.75 * j / m, q = where(b, age); if (q[1] > c.floor) puff(c, { t: b.t + age, life: 2.5 + c.rnd(), x: q[0], y: q[1], z: q[2], s0: w * 0.3, s1: w * 1.5, rise: w, q: 0.5, ...rgb(SMOKE.oil), a: 0.65, in: 0.04, fade: 1.2, heat: j < m * 0.4 && a.fuel > 0.5 ? 1 : 0, cool: 0.35 }); }
    }
  } },
  // 漂在水上的木板、箱子、救生筏
  float: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 14, 3), R = max(c.q.sizeM ?? 0, c.z.ballM * 2, 4) * 0.8, { p } = c.src(t), kinds = [CHIP.wood, CHIP.crate, CHIP.plate];
    for (let i = 0; i < n; i++) { const g = c.rnd() * TAU, r = R * sqrt(c.rnd()); c.add(birth({ kind: KIND.chip, t, life: a.dur ?? 300, x: p[0] + cos(g) * r, y: c.floor + 0.15, z: p[2] + sin(g) * r, wx: c.wind[0] * 0.02, wz: c.wind[2] * 0.02, vx: cos(g) * 0.4, vz: sin(g) * 0.4, k: 0.2, s0: 0.5 + 0.9 * c.rnd(), s1: 0.5 + 0.9 * c.rnd(), rot: c.rnd() * TAU, spin: 0.05 * (c.rnd() - 0.5), seed: c.rnd(), ...rgb(kinds[i % 3]), a: 1, in: 0.01, fade: 0.05 }), 'hold'); }
  } },
  // ── 接著叫別的效果：一群一起爆、待發彈藥劈啪、傳到下一座
  volley: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 8, 3), { p } = c.src(t), w = a.wide ?? 100; for (let i = 0; i < n; i++) { const d = any3(c.rnd), r = w * (0.3 + 0.7 * c.rnd()); c.child(a.kind ?? 'blast.flak', [p[0] + d[0] * r, max(c.floor, p[1] + d[1] * r * 0.35), p[2] + d[2] * r], t + (a.dur ?? 1) * c.rnd(), a.kind === 'fire.flash' ? { sizeM: 3 } : { chargeKg: c.q.chargeKg }); }
  } },
  again: { run: 'once', make(c, a, t) {
    const n = c.near ? a.n ?? 4 : round((a.n ?? 4) / 2), { p, v } = c.src(t); for (let i = 0; i < n; i++) { const g = c.rnd() * TAU, r = (a.wide ?? 5) * sqrt(c.rnd()), at = t + (a.dur ?? 2) * (i + c.rnd()) / n; c.child(a.kind ?? 'blast.small', [p[0] + v[0] * (at - t) + cos(g) * r, p[1] + c.rnd() * r * 0.2, p[2] + v[2] * (at - t) + sin(g) * r], at, { chargeKg: c.z.kg * (a.size ?? 0.02) }); }
  } },
  run: { run: 'flow', make(c, a, t, age) {
    const { p } = c.src(t), k = min(1, age / (a.dur ?? 0.8)) * (a.wide ?? 25), x = p[0] + c.dir[0] * k, z = p[2] + c.dir[2] * k, y = c.floor + (p[1] - c.floor) * 0.5;
    const d = cone(c.rnd, [0, 1, 0], 0.8), s = 4 + 10 * c.rnd(); c.add(birth({ kind: KIND.spark, t, life: 0.5 + 0.5 * c.rnd(), x, y, z, vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, k: 0.8, g: G, s0: 0.09, s1: 0.04, ...rgb(LIGHT.fire), a: 1, in: 0, heat: 5, cool: 1, len: 0.05, floor: c.floor }));
    if (c.rnd() < 0.35) puff(c, { t, life: 2 + 2 * c.rnd(), x, y: c.floor + 0.3, z, s0: 0.4, s1: 2.2, rise: 1.5, q: 0.6, ...rgb(smoke('mat', c.q.mat)), a: 0.6, in: 0.05, fade: 1.3 });
  } },
  // 「要爆了」：越接近越密的火舌；最後一秒先暗一下，再一陣小閃。爆不爆由模擬決定
  gusts: { run: 'flow', rate: 34, make(c, a, t, age) {
    const left = c.until - t, w = c.q.sizeM ?? c.z.ballM * 2, on = left > 15 ? 0 : left > 5 ? (sin(t * (1.6 + (15 - left) * 0.55)) > 1 - (15 - left) * 0.12 ? 1 : 0) : left > 1 ? 1 : 0, { p } = c.src(t);
    if (left <= 0.45 && left > 0) { if (c.rnd() < 0.5) c.add(glow(c, t, [p[0] + (c.rnd() - 0.5) * w * 3, p[1], p[2] + (c.rnd() - 0.5) * w * 3], w * 0.7, 0.05, LIGHT.white, 3 * c.calm), 'own'); return; }
    if (on) PARTS.jet.make(c, { p: 'jet', size: left > 5 ? 0.9 : 1.5, wide: left > 5 ? 0.12 : 0.3 }, t, age, 0); else if (left > 1 && c.rnd() < 0.3) PARTS.flame.make(c, a, t, age, 0);
  } },
  // ── 撐著的
  dart: { run: 'hold', make(c, a, t) {
    const { p, v } = c.src(t), size = max(0.05, c.z.S * 0.12) * (a.size ?? 1); c.quick(birth({ kind: KIND.spark, t, life: 1, x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], s0: size, s1: size, ...rgb(LIGHT[a.color ?? 'tracer'] ?? LIGHT.tracer), a: 1, fade: 0, heat: a.power ?? 6, cool: 1e6, len: a.dur ?? 0.03, seed: 0 }));
  } },
  beam: { run: 'hold', make(c, a, t) {
    const { p } = c.src(t), long = (a.size ?? 1) * 1500, d = c.dir, w = (c.q.sizeM ?? 1.5) * 0.5; c.quick(birth({ kind: KIND.beam, t, life: 1, x: p[0] + d[0] * long / 2, y: p[1] + d[1] * long / 2, z: p[2] + d[2] * long / 2, vx: d[0] * long / 2, vy: d[1] * long / 2, vz: d[2] * long / 2, s0: w * 18, s1: w * 18, ...rgb(LIGHT.cold), a: a.power ?? 0.3, fade: 0, len: 1, seed: 0 }));
    c.quick(glow(c, t, p, w * 6, 1, LIGHT.cold, 5));
  } },
  // 整個畫面：座艙起霧、鏡頭水膜、白光
  veil: { run: 'hold', make(c, a, _t, age) {
    const dur = a.dur ?? 2, u = age / dur, kind = /** @type {'fog' | 'lens' | 'white'} */ (a.kind ?? 'fog'); if (kind !== 'white') return c.veil(kind, (a.power ?? 1) * (c.q.fire ?? (kind === 'lens' ? max(0, 1 - u) : min(1, u * 3) * (u > 0.7 ? max(0, (1 - u) / 0.3) : 1))));
    // 白光：0.4 秒亮、2 秒內退；開了「減少閃光」改成慢慢亮、慢慢退，也淡很多
    const on = c.calm < 1 ? 1.5 : 0.08, off = c.calm < 1 ? 1.5 : 1.6, hold = 0.32; c.veil('white', (c.calm < 1 ? 0.35 : 1) * (age < on ? age / on : age < on + hold ? 1 : max(0, 1 - (age - on - hold) / off) ** 1.6));
  } },
};
