// 每種武器的固定情境：經典版（classic/measure.mjs）和新的模組（baseline.test.mjs）用同一批，每種 1,000 次。
// 座標照引擎：［東、上、南］公尺，角度弧度。亂數用引擎自己的，同一個編號永遠是同一個情境。
import { next, normal, stream } from '../../engine/core/rng.js';
import { quat, turn } from '../../engine/core/geom.js';
export const N = 1000, DT = 1 / 60, G = 9.81;
/** 炸彈瞄的那一點，被當成半徑這麼大的圓靶，公尺 */
export const RING = 15;
/** 機砲的靶：經典版飛機的命中半徑平方是 90 */
export const BALL = Math.sqrt(90);
export const KINDS = /** @type {const} */ (['gun', 'bomb', 'ir', 'radar', 'ground', 'antiship']);
const between = (r, a, b) => a + (b - a) * next(r);

/** 目標在 t 秒後的位置與速度：等速，或在水平面上等速轉彎 @param {{ pos: number[], vel: number[], w: number }} f @param {number} t */
export function foeAt(f, t) {
  const c = Math.cos(f.w * t), s = Math.sin(f.w * t), [x, y, z] = f.vel, vel = [x * c - z * s, y, x * s + z * c];
  if (!f.w) return { pos: f.pos.map((p, i) => p + f.vel[i] * t), vel };
  return { pos: [f.pos[0] + (x * s + z * (c - 1)) / f.w, f.pos[1] + y * t, f.pos[2] + (x * (1 - c) + z * s) / f.w], vel };
}
/** 從 a 往航向 h、仰角 e 走 d 公尺 */
const out = (a, h, e, d) => [a[0] + Math.sin(h) * Math.cos(e) * d, a[1] + Math.sin(e) * d, a[2] - Math.cos(h) * Math.cos(e) * d];
const go = (h, e, v) => out([0, 0, 0], h, e, v);
/** @param {string} kind @param {number} i */
export function scene(kind, i) {
  const r = stream(i + 1, `case.${kind}`), hdg = between(r, -Math.PI, Math.PI);
  let alt = 0, pitch = 0, v = 0, foe = /** @type {any} */ (null), aim = [0, 0, 0];
  if (kind === 'gun') {                                                         // 咬在後面，機頭對著提前點，手有一點抖
    alt = between(r, 1000, 6000); v = between(r, 180, 300); const at = out([0, alt, 0], hdg, between(r, -0.3, 0.3), between(r, 250, 1100)), fv = between(r, 100, 250);
    foe = { pos: at, vel: go(hdg + between(r, -0.8, 0.8), 0, fv), w: between(r, -3, 3) * G / fv };
    const mine = [0, 0, 0]; let lead = at; for (let k = 0; k < 4; k++) { const d = Math.hypot(lead[0], lead[1] - alt, lead[2]), t = d / (1030 + v * 0.9), f = foeAt(foe, t).pos; lead = [f[0] - mine[0] * t, f[1] - mine[1] * t + G * t * t / 2, f[2] - mine[2] * t]; const l = Math.hypot(lead[0], lead[1] - alt, lead[2]); for (let j = 0; j < 3; j++) mine[j] = (lead[j] - (j === 1 ? alt : 0)) / l * v; }
    const h = Math.atan2(lead[0], -lead[2]) + normal(r) * 0.006; pitch = Math.atan2(lead[1] - alt, Math.hypot(lead[0], lead[2])) + normal(r) * 0.006; return done(h, pitch);
  }
  if (kind === 'bomb') { alt = between(r, 200, 5000); v = between(r, 130, 290); pitch = -between(r, 0, 1.05); const m = between(r, 0, 25), a = between(r, 0, 2 * Math.PI); aim = [Math.cos(a) * m, 0, Math.sin(a) * m]; return done(hdg, pitch); }
  if (kind === 'ir' || kind === 'radar') {
    const [lo, hi, cone] = kind === 'ir' ? [400, 9000, 0.8] : [1500, 22000, 0.55]; alt = between(r, 1000, 8000); v = between(r, 180, 330);
    const fv = between(r, 130, 300); foe = { pos: out([0, alt, 0], hdg + between(r, -1, 1) * cone * 0.7, between(r, -0.08, 0.08), between(r, lo, hi)), vel: go(between(r, -Math.PI, Math.PI), 0, fv), w: between(r, -1, 1) * 5 * G / fv };
  } else if (kind === 'ground') { alt = between(r, 300, 4000); v = between(r, 150, 280); const d = between(r, 500, 12000), h = hdg + between(r, -0.25, 0.25), flat = Math.sqrt(Math.max(1, d * d - alt * alt)); foe = { pos: [Math.sin(h) * flat, 0, -Math.cos(h) * flat], vel: go(between(r, -Math.PI, Math.PI), 0, between(r, 0, 12)), w: 0 }; pitch = Math.max(-0.7, -Math.atan2(alt, flat) * 0.8); }
  else { alt = between(r, 60, 3000); v = between(r, 180, 290); const d = between(r, 1200, 30000), h = hdg + between(r, -0.4, 0.4), fv = between(r, 0, 14), flat = Math.sqrt(Math.max(1, d * d - alt * alt)); foe = { pos: [Math.sin(h) * flat, 0, -Math.cos(h) * flat], vel: go(between(r, -Math.PI, Math.PI), 0, fv), w: between(r, -1, 1) * 0.01 }; }
  return done(hdg, pitch);
  function done(/** @type {number} */ h, /** @type {number} */ p) { return { pos: [0, alt, 0], vel: go(h, p, v), rot: quat(h, p, 0, [0, 0, 0, 1]), nose: turn(quat(h, p, 0, [0, 0, 0, 1]), 0, 0, -1, [0, 0, 0]), hdg: h, pitch: p, foe, aim, dice: stream(i + 1, `dice.${kind}`) }; }
}
/** 1,000 筆結果收成幾個數。命中率、命中的平均飛行秒數、命中的發射距離（中位與第 95 百分位） @param {{ hit: boolean, sec: number, m: number }[]} l */
export function sum(l) {
  const h = l.filter((x) => x.hit), d = h.map((x) => x.m).sort((a, b) => a - b), at = (k) => d[Math.min(d.length - 1, Math.floor(d.length * k))] ?? 0, r = (x, k) => Math.round(x * k) / k;
  return { n: l.length, hit: r(h.length / l.length, 1000), sec: r(h.reduce((a, x) => a + x.sec, 0) / (h.length || 1), 1000), midM: r(at(0.5), 1), farM: r(at(0.95), 1) };
}
