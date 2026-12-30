// 飛機斷開的那幾塊長什麼樣：有厚度的空殼，斷口撕成鋸齒，裡面看得到隔框與翼樑斷頭。翼的橫向用半翼展當 1，其他都用機身長當 1，畫的時候才放大。純計算。
import { KINDS, PIVOT } from './wrecks.js';
import { hash, stream } from '../rand.js';
const { PI, cos, max, min, sin, sqrt } = Math, TAU = PI * 2;
/** 表面是什麼：漆、裸鐵、玻璃 */
const PAINT = 0, METAL = 1, GLASS = 2;
/** @returns {{ pos: number[], nor: number[], look: number[], piece: number[], idx: number[] }} `look`＝離斷口多近 0–1、表面、上下漆的分界往哪偏 */
export function shapes() {
  const out = { pos: /** @type {number[]} */ ([]), nor: /** @type {number[]} */ ([]), look: /** @type {number[]} */ ([]), piece: /** @type {number[]} */ ([]), idx: /** @type {number[]} */ ([]) };
  KINDS.forEach((kind, piece) => {
    const rnd = stream(hash(kind)), c = PIVOT[kind], from = out.pos.length / 3;
    const dot = (/** @type {number[]} */ p, /** @type {number} */ tear, /** @type {number} */ mat) => { out.pos.push(p[0] - c[0], p[1] - c[1], p[2] - c[2]); out.nor.push(0, 0, 0); out.look.push(tear, mat, rnd()); out.piece.push(piece); return out.pos.length / 3 - 1; };
    /** 一圈一圈接成殼 @param {number[][][]} rings @param {number[]} tears @param {number} mat @param {boolean} [shut] 最後一圈收口 */
const skin = (rings, tears, mat, shut = false) => {
      const ids = rings.map((r, i) => r.map(p => dot(p, tears[i], mat))), n = rings[0].length, tri = /** @type {number[][]} */ ([]), mid = (/** @type {number[][]} */ r) => [0, 1, 2].map(q => r.reduce((s, p) => s + p[q], 0) / n);
      for (let i = 0; i + 1 < ids.length; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; tri.push([ids[i][j], ids[i + 1][j], ids[i][k]], [ids[i][k], ids[i + 1][j], ids[i + 1][k]]); }
      if (shut) { const last = ids[ids.length - 1], m = dot(mid(rings[rings.length - 1]), tears[tears.length - 1], mat); for (let j = 0; j < n; j++) tri.push([last[j], m, last[(j + 1) % n]]); }
      // 外面要朝外：和「離這一圈中心」的方向比，反的整片翻過來
      let way = 0; for (let i = 0; i + 1 < ids.length; i++) { const o = mid(rings[i]); for (let j = 0; j < n; j++) { const a = rings[i][j], b = rings[i + 1][j], d = rings[i][(j + 1) % n], u = b.map((v, q) => v - a[q]), v = d.map((w, q) => w - a[q]); way += (u[1] * v[2] - u[2] * v[1]) * (a[0] - o[0]) + (u[2] * v[0] - u[0] * v[2]) * (a[1] - o[1]) + (u[0] * v[1] - u[1] * v[0]) * (a[2] - o[2]); } }
      for (const [a, b, d] of tri) out.idx.push(a, ...(way < 0 ? [d, b] : [b, d]));
    };
    /** 機身的一圈；`jag` 斷口往前後亂幾成 @param {number} z @param {number} rx @param {number} ry @param {number} [y] @param {number} [jag] */
    const ring = (z, rx, ry, y = 0, jag = 0) => Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [cos(a) * rx, y + sin(a) * ry, z + jag * (rnd() - 0.5) * 2]; });
    const box = (/** @type {number[]} */ lo, /** @type {number[]} */ hi, /** @type {number} */ tear) => { const r = (/** @type {number} */ x) => [[x, lo[1], lo[2]], [x, hi[1], lo[2]], [x, hi[1], hi[2]], [x, lo[1], hi[2]]]; skin([r(lo[0]), r(hi[0])], [tear, tear], METAL, true); };
    /** 翼面：從斷口（或根部）往翼尖。`x0`→`x1` 半翼展的幾成 @param {number} s 左 −1 右 1 @param {number} x0 @param {number} x1 @param {boolean} [tip] */
    const wing = (s, x0, x1, tip = true) => {
      const chord = (/** @type {number} */ x) => 0.26 - 0.13 * x, lead = (/** @type {number} */ x) => -0.21 + 0.05 * x, y = (/** @type {number} */ x) => -0.03 + 0.045 * x, N = 7, xs = [x0, x0 + 0.02, x0 + 0.07, ...Array.from({ length: N }, (_, i) => x0 + 0.07 + (x1 - x0 - 0.07) * (i + 1) / N)], P = 14;
      const rings = xs.map((x, i) => { const last = tip && i === xs.length - 1, f = tip ? sqrt(max(0.02, 1 - max(0, (x - 0.86) / 0.145) ** 2)) : 1, w = chord(x) * f, thick = w * (0.15 - 0.05 * x) * (last ? 0.3 : 1), torn = i === 0 || !tip && i === xs.length - 1; return Array.from({ length: P }, (_, j) => { const a = j / P * TAU, u = (1 - cos(a)) / 2, fat = 5 * (0.2969 * sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1015 * u ** 4); return [s * (x + (torn ? 0.1 * (rnd() - 0.5) : 0)), y(x) + (sin(a) >= 0 ? 1 : -0.7) * fat * thick, lead(x) + (chord(x) - w) * 0.4 + u * w]; }); });
      skin(rings, xs.map((_, i) => i < 3 ? [1, 0.8, 0.3][i] : !tip && i >= xs.length - 2 ? [0.5, 1][i - xs.length + 2] : 0), PAINT, tip);
      for (const u of [0.24, 0.62]) { const z = lead(x0) + u * chord(x0), long = 0.05 + 0.05 * rnd(); box([min(s * (x0 - long), s * (x0 + 0.3)), y(x0) - 0.012, z - 0.004], [max(s * (x0 - long), s * (x0 + 0.3)), y(x0) + 0.012, z + 0.004], 0.9); }
    };
    if (kind === 'body') {
      skin([ring(-0.29, 0.066, 0.078, 0, 0.022), ring(-0.262, 0.067, 0.08), ring(-0.21, 0.068, 0.083), ring(-0.1, 0.067, 0.085), ring(0.02, 0.062, 0.078, 0.003), ring(0.11, 0.054, 0.068, 0.006), ring(0.15, 0.05, 0.062, 0.008), ring(0.175, 0.048, 0.058, 0.009, 0.026)], [1, 0.75, 0.15, 0.1, 0.05, 0.1, 0.7, 1], PAINT);
      skin([-0.16, -0.14, -0.1, -0.04, 0.02, 0.06].map((z, i) => Array.from({ length: 8 }, (_, j) => { const a = j / 7 * PI, k = [0.05, 0.6, 1, 0.95, 0.6, 0.05][i]; return [cos(a) * 0.036 * (0.4 + 0.6 * k), 0.068 + sin(a) * 0.056 * k, z]; })), [0, 0, 0, 0, 0, 0], GLASS);
      for (const s of [-1, 1]) for (const z of [-0.15, -0.06]) box([min(s * 0.05, s * 0.2), -0.036, z - 0.005], [max(s * 0.05, s * 0.2), -0.012, z + 0.005], 0.85);
      for (const z of [-0.27, -0.19, 0.05, 0.14]) skin([ring(z, 0.058, 0.068), ring(z + 0.002, 0.04, 0.048)], [0.9, 0.9], METAL);
    } else if (kind === 'tail') {
      skin([ring(0.165, 0.048, 0.058, 0.009, 0.026), ring(0.19, 0.047, 0.056, 0.01), ring(0.24, 0.041, 0.049, 0.012), ring(0.34, 0.028, 0.035, 0.018), ring(0.44, 0.014, 0.02, 0.024), ring(0.5, 0.004, 0.006, 0.028)], [1, 0.75, 0.15, 0, 0, 0], PAINT, true); for (const z of [0.18, 0.23]) skin([ring(z, 0.043, 0.05, 0.01), ring(z + 0.002, 0.03, 0.036, 0.01)], [0.9, 0.9], METAL);
      /** 尾翼：左右各一片、上面一片。橫向也用機身長量 @param {(s: number, h: number, z: number) => number[]} at */
      const fin = at => { const prof = (/** @type {number} */ k, /** @type {number} */ w, /** @type {number} */ z0) => Array.from({ length: 8 }, (_, j) => { const a = j / 8 * TAU; return at(k, sin(a) * 0.007 * (1 - 0.6 * k), z0 + (1 - cos(a)) / 2 * w); }); skin([prof(0, 0.12, 0.37), prof(0.5, 0.1, 0.385), prof(0.85, 0.075, 0.4), prof(1, 0.04, 0.42)], [0, 0, 0, 0.1], PAINT, true); };
      fin((k, h, z) => [0.02 + 0.3 * k, 0.03 + h, z]); fin((k, h, z) => [-0.02 - 0.3 * k, 0.03 + h, z]); fin((k, h, z) => [h, 0.03 + 0.15 * k, z + 0.01]);
    } else if (kind === 'nose') { // 螺旋槳機的機首：整流罩、發動機、槳
      skin([ring(-0.275, 0.066, 0.078, 0, 0.022), ring(-0.3, 0.067, 0.079), ring(-0.36, 0.072, 0.083), ring(-0.44, 0.073, 0.083), ring(-0.475, 0.066, 0.076), ring(-0.482, 0.056, 0.064), ring(-0.45, 0.05, 0.058)], [1, 0.75, 0.15, 0, 0, 0, 0.6], PAINT);
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = cos(a) * 0.036, y = sin(a) * 0.042; box([x - 0.011, y - 0.012, -0.455], [x + 0.011, y + 0.012, -0.4], 0.35); } skin([ring(-0.4, 0.06, 0.07), ring(-0.401, 0.004, 0.004)], [0.9, 0.9], METAL, true);
      skin([ring(-0.45, 0.022, 0.026), ring(-0.49, 0.018, 0.022), ring(-0.52, 0.004, 0.005)], [0, 0, 0], METAL, true); for (let i = 0; i < 3; i++) { const a = 0.4 + i / 3 * TAU, bend = 0.07 * rnd(); skin([0.02, 0.07, 0.13, 0.165].map((r, j) => [[-0.012, 0], [0, 0.004], [0.012, 0], [0, -0.004]].map(([u, h]) => [(cos(a) * r - sin(a) * u) * 0.95, sin(a) * r * 1.15 + cos(a) * u, -0.495 + h + bend * j * j / 9])), [0, 0, 0, 0], METAL, true); }
    } else if (kind === 'noseJet') skin([ring(-0.27, 0.066, 0.074, 0, 0.022), ring(-0.295, 0.064, 0.071), ring(-0.34, 0.056, 0.062, -0.002), ring(-0.41, 0.04, 0.043, -0.006), ring(-0.47, 0.019, 0.02, -0.01), ring(-0.505, 0.002, 0.002, -0.012)], [1, 0.75, 0.15, 0, 0, 0], PAINT, true);
    else { const s = kind.endsWith('L') ? -1 : 1; if (kind.startsWith('wing')) wing(s, 0.12, 1); else if (kind.startsWith('outer')) wing(s, 0.47, 1); else { wing(s, 0.12, 0.47, false); // 內翼帶著一具發動機
      skin([-0.36, -0.355, -0.3, -0.2, -0.05, 0.05].map((z, i) => ring(z, 0, 0).map((_, j) => { const a = j / 16 * TAU, k = [0.03, 0.045, 0.05, 0.05, 0.036, 0.006][i]; return [s * 0.3 + cos(a) * k * 1.5, -0.03 + sin(a) * k, z]; })), [0.4, 0, 0, 0, 0.1, 0.1], PAINT, true); } }
    // 法線：把共用同一點的三角形加起來
    for (let i = 0; i < out.idx.length; i += 3) { const [a, b, d] = [out.idx[i], out.idx[i + 1], out.idx[i + 2]]; if (a < from) continue; const P = out.pos, u = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map(k => P[d * 3 + k] - P[a * 3 + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, d]) for (let k = 0; k < 3; k++) out.nor[q * 3 + k] += n[k]; }
  });
  for (let i = 0; i < out.nor.length; i += 3) { const l = Math.hypot(out.nor[i], out.nor[i + 1], out.nor[i + 2]) || 1; for (let k = 0; k < 3; k++) out.nor[i + k] /= l; }
  return out;
}
