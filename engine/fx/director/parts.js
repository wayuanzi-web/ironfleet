// 零件的總表：每一種把「大小」變成幾片粒子、幾片貼花。效果檔的 parts 只是照順序點名。一類一個檔，放在 ../parts/。
// run：once＝那一刻噴一次；flow＝一直冒，每一片各叫一次；hold＝撐著的那段時間每一格叫一次。trail＝拖在後面的一條，飛得快就噴得密。
import { KIND, birth } from '../draw/pool.js';
import { AIR } from '../parts/air.js';
import { FIRE } from '../parts/fire.js';
import { GRAND } from '../parts/grand.js';
import { HIT } from '../parts/hit.js';
import { G, TAU, any3, cone, cos, count, glow, max, min, puff, rgb, round, sin, sqrt } from '../parts/kit.js';
import { LIGHTS } from '../parts/light.js';
import { SMOKES } from '../parts/smoke.js';
import { SOLID } from '../parts/solid.js';
import { WATER } from '../parts/water.js';
import { LIGHT, smoke } from './colors.js';
/** @typedef {import('./types.js').Part} Part */
/** @typedef {import('./types.js').Size} Size */
/** @typedef {import('./types.js').Dose} Dose */
/** @typedef {import('../draw/pool.js').Birth} Birth */
/**
 * 零件拿得到的：`z` 尺寸、`q` 物理量、`rnd` 亂數、`src(t)` 那一刻從哪裡噴（位置與速度）、`dir` 往哪噴、`right` 那個單位的右舷、`floor` 地面或水面多高、`wind` 風、`many` 片數的倍數、`fat` 片少的時候放大多少、`calm` 減少閃光的倍數、`px` 玩家親手打的那一下，畫面高的四百分之一在那裡是幾公尺（不是親手打的是 0）、`roll` 這種火球的貼圖序列（圖還沒到或太遠是 null，用團塊）、`ball` 這個效果的火球是哪一種（沒有火球是 null）、`until` 演到第幾秒、`hot` 被取消後剩幾成（沒取消是 1）
 * @typedef {{ z: Size, q: Dose, rnd: () => number, src: (t: number) => { p: number[], v: number[] }, dir: readonly number[], right: readonly number[], wet: boolean, floor: number, slope: readonly number[], wind: readonly number[], many: number, fat: number, gap?: number, every?: number, calm: number, near: boolean, px: number, roll: (kind: string) => import('../draw/sheets.js').Roll | null, ball: 'he' | 'fuel' | 'powder' | null, level: number,
 *   add(b: Birth, room?: import('../draw/pool.js').Room): void, mark(m: any): void, quick(b: Birth): void, quickMark(m: any): void, lamp(l: { p: readonly number[], color: readonly number[], power: number, radiusM: number, sizeM?: number }): void, glare(power: number, sec: number): void, haze(h: import('../draw/heat.js').Haze): void, veil(kind: 'fog' | 'lens' | 'white', amount: number): void, calmFlash(sizeM: number): number, child(id: string, at: readonly number[], t: number, o: { chargeKg?: number, sizeM?: number, how?: string }): void, until: number, hot: number,
 *   k: import('../sea/steps.js').SeaK, ground(x: number, z: number): number, sea(o: Partial<import('../sea/steps.js').Push> & { R: number, join?: boolean }): boolean, tower(o: import('../draw/solids.js').Tower): void, shell(o: import('../draw/solids.js').Shell): void, toss(o: { t: number, p: readonly number[], v: readonly number[], wind?: readonly number[], drag?: number, shape: number, size: number, rgb: readonly number[], heat?: number, cool?: number, rest: number, room?: number, bob?: boolean }): import('../draw/solids.js').Chip,
 *   wreck(o: { t: number, p: readonly number[], v: readonly number[], lenM: number, fire?: number }): import('../draw/wrecks.js').Wreck | null,
 *   vents(t: number): { p: number[], d: number[], w: number }[], across(t: number): import('./types.js').Across | null }} Ctx
 * `sea`＝推互動海面，沒收下回 false（`join`＝那裡已經開著才推，不為它另外開一塊）；`tower`、`shell`、`toss`＝水柱柱身、震波、丟一塊碎片；`ground`＝那裡的地面或水面多高；`wreck`＝一架在空中散成 5 塊或 7 塊，同一架已經散過就回 null；`vents`＝打中的那艘附近張開的口、`across`＝另一舷在哪（不是打在船上就沒有）
 */
/** @typedef {{ run: 'once' | 'flow' | 'hold', rate?: number, trail?: boolean, make(c: Ctx, part: Part, t: number, age: number, i: number): void }} Kind */
/** @type {Readonly<Record<string, Kind>>} */
export const PARTS = {
  ...FIRE, ...GRAND, ...SMOKES, ...LIGHTS, ...WATER, ...SOLID, ...AIR, ...HIT, // 一類一個檔；下面只剩叫別的效果的、撐著的
  // ── 接著叫別的效果：一群一起爆、待發彈藥劈啪、傳到下一座
  volley: { run: 'once', make(c, a, t) {
    const n = count(c, a.n ?? 8, 3), { p } = c.src(t), w = a.wide ?? 100; for (let i = 0; i < n; i++) { const d = any3(c.rnd), r = w * (0.3 + 0.7 * c.rnd()); c.child(a.kind ?? 'blast.flak', [p[0] + d[0] * r, max(c.floor, p[1] + d[1] * r * 0.35), p[2] + d[2] * r], t + (a.dur ?? 1) * c.rnd(), a.kind === 'fire.flash' ? { sizeM: 3 } : { chargeKg: c.q.chargeKg }); }
  } },
  again: { run: 'once', make(c, a, t) {
    const n = c.near ? a.n ?? 4 : round((a.n ?? 4) / 2), { p, v } = c.src(t); for (let i = 0; i < n; i++) { const g = c.rnd() * TAU, r = (a.wide ?? 5) * sqrt(c.rnd()), at = t + (a.dur ?? 2) * (i + c.rnd()) / n; c.child(a.kind ?? 'blast.small', [p[0] + v[0] * (at - t) + cos(g) * r, p[1] + c.rnd() * r * 0.2, p[2] + v[2] * (at - t) + sin(g) * r], at, { chargeKg: c.z.kg * (a.size ?? 0.02), how: 'again' }); }
  } },
  run: { run: 'flow', make(c, a, t, age) {
    const { p } = c.src(t), k = min(1, age / (a.dur ?? 0.8)) * (a.wide ?? 25), x = p[0] + c.dir[0] * k, z = p[2] + c.dir[2] * k, y = c.floor + (p[1] - c.floor) * 0.5;
    const d = cone(c.rnd, [0, 1, 0], 0.8), s = 4 + 10 * c.rnd(); c.add(birth({ kind: KIND.spark, t, life: 0.5 + 0.5 * c.rnd(), x, y, z, vx: d[0] * s, vy: d[1] * s, vz: d[2] * s, k: 0.8, g: G, s0: 0.09, s1: 0.04, ...rgb(LIGHT.fire), a: 1, in: 0, heat: 5, cool: 1, len: 0.05, floor: c.floor }));
    if (c.rnd() < 0.35) puff(c, { t, life: 2 + 2 * c.rnd(), x, y: c.floor + 0.3, z, s0: 0.4, s1: 2.2, rise: 1.5, q: 0.6, ...rgb(smoke('mat', c.q.mat)), a: 0.6, in: 0.05, fade: 1.3 });
  } },
  // 「要爆了」：砲塔圈的縫噴直立的火舌，一陣一陣、越來越密，最後連成一片、轉白；最後一秒先暗，再沿甲板幾次小閃。取消就照原路退回去。爆不爆由模擬決定
  gusts: { run: 'flow', rate: 40, make(c, a, t, _age, i) {
    const left = c.until - t, w = min(13, c.q.sizeM ?? c.z.ballM * 2), { p, v } = c.src(t), hot = c.hot; if (left > 15 && hot >= 1 || hot <= 0) return;
    const spot = (/** @type {number} */ g, /** @type {number} */ r) => [p[0] + cos(g) * w * r, p[1], p[2] + sin(g) * w * r];
    if (left <= 1 && hot >= 1) { // 每次都小：全螢幕的亮度變化低於一成
      if (left <= 0.45 && left > 0 && i % 2 === 0) { const g = c.rnd() * TAU, q = spot(g, 0.5 + 1.3 * c.rnd()); c.add(glow(c, t, q, w * 0.55, 0.07, LIGHT.white, 3.2 * c.calm), 'own'); c.add(glow(c, t, q, w * 0.16, 0.09, LIGHT.white, 9 * c.calm), 'own'); } return;
    }
    // 八條縫：哪幾條在噴、多高，看還剩幾秒；被滅掉時一條一條收
    const near = min(1, max(0, (15 - left) / 14)) * hot, slot = i % 8, beat = sin(t * (1.8 + 0.23 * slot) + slot * 2.4), on = near > 0.72 || beat > 0.8 - near * 1.7; if (!on) return;
    const g = (slot + 0.3 * c.rnd()) / 8 * TAU, at = spot(g, 0.62), tall = w * (0.9 + 2.6 * near) * (0.7 + 0.5 * c.rnd()), life = 0.32 + 0.22 * c.rnd(), sp = tall / life * 0.75, d = cone(c.rnd, [cos(g) * 0.12, 1, sin(g) * 0.12], 0.06), wide = w * (0.09 + 0.09 * near);
    c.add(birth({ kind: KIND.flame, t, life, x: at[0], y: at[1], z: at[2], vx: v[0] + d[0] * sp, vy: v[1] + d[1] * sp, vz: v[2] + d[2] * sp, wx: v[0], wy: v[1] + d[1] * sp * 0.5, wz: v[2], k: 1.6, s0: wide * c.fat, s1: wide * 1.3 * c.fat, r: 1, gr: 1, b: 1, a: 0.95, in: 0.08, fade: 0.8, heat: 1.15 + 0.75 * near * near, cool: 1.2, len: tall * 0.3 / max(sp, 1), seed: c.rnd() }));
    if (i % 3 === 0) puff(c, { t, life: 0.5 + 0.4 * c.rnd(), x: at[0], y: at[1], z: at[2], vx: v[0] + d[0] * sp * 0.8, vy: v[1] + d[1] * sp * 0.8, vz: v[2] + d[2] * sp * 0.8, k: 1.8, s0: wide * 0.8, s1: wide * 3.2, ...rgb(smoke('yellow', 'steel'), 0.45), a: 0.8, in: 0.03, fade: 1.2, heat: 1.2 + 0.5 * near, cool: 0.3 });
    // 最後五秒：甲板邊緣透光
    if (left < 5 && i % 5 === 0) c.add(glow(c, t, spot(c.rnd() * TAU, 0.9), w * 0.4, 0.16, LIGHT.flash, 1.1 * near * c.calm), 'own');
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
