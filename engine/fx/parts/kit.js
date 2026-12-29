// 每一類零件共用的小函式：幾片、往哪飛、一片煙、一點光、一片水。
import { FLOOR, KIND, birth } from '../draw/pool.js';
import { SMOKE } from '../director/colors.js';
/** @typedef {import('../director/parts.js').Ctx} Ctx */
export const { PI, cos, max, min, round, sin, sqrt } = Math, TAU = 2 * PI, G = 9.8;

export const count = (/** @type {Ctx} */ c, /** @type {number | undefined} */ n, few = 1) => max(few, round((n ?? 8) * c.many));
/** 球面上隨便一個方向 @param {() => number} r */
export const any3 = r => { const y = r() * 2 - 1, a = r() * TAU, h = sqrt(1 - y * y); return [cos(a) * h, y, sin(a) * h]; };
/** 沿著 `d` 的一個圓錐裡隨便一個方向；`wide` 0 很窄、1 半球 @param {() => number} r @param {readonly number[]} d @param {number} wide */
export function cone(r, d, wide) { const v = any3(r), x = d[0] + v[0] * wide, y = d[1] + v[1] * wide, z = d[2] + v[2] * wide, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
/** 一片煙（或塵、汽、火球）：跟風走，貼著海面地面的地方淡掉 @param {Ctx} c @param {any} o @param {import('../draw/pool.js').Room} [room] */
export function puff(c, o, room) { const w = c.wind, grip = o.grip ?? 1; c.add(birth({ kind: KIND.puff, floor: c.floor, stick: FLOOR.soft, wx: w[0] * grip, wy: w[1] * grip, wz: w[2] * grip, k: 1.2, rot: c.rnd() * TAU, spin: (c.rnd() - 0.5) * 0.4, seed: c.rnd(), ...o, s0: o.s0 * c.fat, s1: o.s1 * c.fat }), room); }
export const rgb = (/** @type {readonly number[]} */ v, j = 1) => ({ r: v[0] * j, gr: v[1] * j, b: v[2] * j });
/** 一點光暈 @param {Ctx} c @param {number} t @param {readonly number[]} p @param {number} size @param {number} life @param {readonly number[]} color @param {number} power */
export const glow = (c, t, p, size, life, color, power, fade = 1) => birth({ kind: KIND.glow, t, life, x: p[0], y: p[1], z: p[2], s0: size, s1: size * 0.8, ...rgb(color), a: 1, in: 0, fade, heat: power, cool: 1e6, seed: c.rnd() });
/** 水：白的，吃太陽 @param {Ctx} c @param {any} o */
export const water = (c, o) => c.add(birth({ kind: KIND.water, k: 0.15, g: G, rot: c.rnd() * TAU, seed: c.rnd(), ...rgb(c.q.mat === 'mud' ? SMOKE.mud : SMOKE.water), wx: c.wind[0] * 0.3, wz: c.wind[2] * 0.3, floor: c.floor - 1, ...o, s0: o.s0 * c.fat, s1: o.s1 * c.fat }), 'water');
export const slope = (/** @type {Ctx} */ c) => ({ nx: c.slope[0], ny: c.slope[1], nz: c.slope[2] });
/** 要噴到 `h` 公尺高，出口要多快；`k` 是空氣阻力 @param {number} h @param {number} [k] */
export function launch(h, k = 0) { let v = sqrt(2 * G * h); if (k > 1e-3) for (let i = 0; i < 6; i++) { const top = v / k - G / (k * k) * Math.log(1 + k * v / G), slope = 1 / k - 1 / (k * (1 + k * v / G)); v += (h - top) / max(slope, 1e-3); } return v; }
