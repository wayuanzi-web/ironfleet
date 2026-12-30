// 照亮周圍的：光斑、撐著的亮點、熱浪。
import { LIGHT } from '../director/colors.js';
import { blaze } from '../director/size.js';
import { MARK, mark } from '../draw/decals.js';
import { TAU, glow, max, min, rgb, sin, slope } from './kit.js';
/** @typedef {import('../director/parts.js').Kind} Kind */

/** @type {Readonly<Record<string, Kind>>} */
export const LIGHTS = {
  // 海面、地面被照亮的一塊，跟著火忽明忽暗；海上另外拉出一條往鏡頭來的倒影
  lit: { run: 'hold', make(c, a, t, age) {
    const { p } = c.src(t), f = c.q.fire ?? 1; if (c.q.fire !== undefined && f < 0.2) return; const dur = a.dur ?? 0, k = dur ? max(0, 1 - age / dur) : c.calm < 1 ? 0.8 : 0.78 + 0.22 * sin(t * 11 + c.z.S * 9) * sin(t * 17.3), R = max(c.z.ballM * 7, 1) * (a.size ?? 1), high = p[1] - c.floor; if (high > R) return;
    c.quickMark(mark({ kind: MARK.light, t, dur: 1, x: p[0], y: c.floor, z: p[2], ...slope(c), r0: R, r1: R, inner: max(high, 0) + c.z.ballM * (dur ? 0.6 : 1), ...rgb(LIGHT.fire), a: (a.power ?? 0.5) * 1.5 * k * (dur ? c.calm : 1) * (c.q.fire === undefined ? 1 : min(1, f * 1.4)), wet: c.wet ? 1 : 0, seed: 0 }));
  } },
  // 彈尾的亮點、曳光、照明彈本體
  head: { run: 'hold', make(c, a, t, age) {
    const { p } = c.src(t), y = p[1] - (a.speed ?? 0) * age, size = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), color = LIGHT[a.color ?? 'fire'] ?? LIGHT.fire, blink = a.every ? (sin(t * TAU / a.every + 7 * c.z.S) > 0.2 || c.calm < 1 ? 1 : 0.15) : 1;
    c.quick(glow(c, t, [p[0], y, p[2]], size, 1, color, (a.power ?? 4) * blink)); if (a.wide) c.lamp({ p: [p[0], y, p[2]], color, power: a.wide * blink, radiusM: size * 60, sizeM: size });
    if (a.kind === 'pool') c.quickMark(mark({ kind: MARK.light, t, dur: 1, x: p[0], y: c.floor, z: p[2], r0: size * 45, r1: size * 45, inner: max(y - c.floor, 1), ...rgb(color), a: 0.3, wet: c.wet ? 1 : 0, seed: 0 }));
  } },
  // 熱浪：火場與噴口上方的空氣把背景推歪。只有近圈有
  heat: { run: 'hold', make(c, a, t, age) {
    if (!c.near) return; const { p } = c.src(t), f = c.q.fire ?? 1, w = (c.q.sizeM ?? c.z.ballM * 2) * (a.size ?? 1), tall = c.q.fire === undefined ? w * (a.up ?? 2.5) : w * (1.5 + blaze(f)[0] * 1.6), dur = a.dur ?? 0;
    c.haze({ x: p[0], y: p[1], z: p[2], wide: w * 1.1, tall, power: (a.power ?? 1) * min(1, f * 1.5) * (dur ? max(0, 1 - age / dur) : 1), seed: c.z.S % 1 });
  } },
};
