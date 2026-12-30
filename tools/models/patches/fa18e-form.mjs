// F/A-18E 的外形數字與曲面。位置照波音標註尺寸圖（前後、左右）與側視圖（上下輪廓），出處寫在模型的 refs.json。
// 座標：公尺，機頭尖 z＝−9.19、平尾尖 z＝+9.19，地面 y＝−2.1。
import { Wing, add, clamp, mix, table, unit } from './fa18e-kit.mjs';

// ---------- 機身 ----------
const T = { // 每一列 [前後位置, 值]
  top: [[-9.19, -0.4], [-9.1, -0.315], [-8.95, -0.225], [-8.33, -0.02], [-7.76, 0.135], [-7.43, 0.215], [-6.77, 0.385], [-6.45, 0.47], [-6.03, 0.56], [-5.94, 0.585], [-5.5, 0.692], [-5.1, 0.786], [-4.68, 0.887], [-4.2, 1.01], [-3.54, 1.115], [-3, 1.06], [-2.7, 1], [-2.41, 0.975], [-0.49, 0.915], [0.54, 0.86], [0.92, 0.825], [3.6, 0.615], [5, 0.47], [6, 0.31], [7.3, 0.12]],
  bottom: [[-9.19, -0.4], [-9.1, -0.455], [-9.02, -0.5], [-8.48, -0.625], [-7.81, -0.69], [-5.5, -0.7], [-1.6, -0.68], [1, -0.74], [3, -0.86], [5, -0.8], [7.3, -0.55]],
  mid: [[-9.19, -0.4], [-8.95, -0.38], [-8.3, -0.31], [-7.5, -0.24], [-6.5, -0.12], [-5.8, -0.1], [7.3, -0.1]],
  wide: [[-9.19, 0.004], [-9.1, 0.065], [-8.95, 0.125], [-8.7, 0.21], [-8.33, 0.305], [-7.8, 0.41], [-7.2, 0.485], [-6.5, 0.535], [-5.8, 0.557], [-5, 0.562], [-2.4, 0.572], [0, 0.6], [3, 0.6], [5, 0.48], [7.3, 0.2]],
  spine: [[-2.6, 0.5], [-0.5, 0.45], [1, 0.36], [3.6, 0.225], [5.5, 0.12], [7.3, 0.06]],
  deck: [[-1.3, 0.45], [-0.6, 0.86], [0.3, 1.16], [1.5, 1.24], [3, 1.24], [4.5, 1.14], [5.5, 1.0], [6.5, 0.8], [7.3, 0.5]], deckY: [[-1.3, 0.12], [3, 0.12], [5, 0.06], [6.5, -0.02], [7.3, -0.1]],
  nx: [[-0.95, 0.985], [0.55, 0.945], [1.5, 0.9], [3, 0.8], [4.5, 0.67], [6, 0.575], [7.3, 0.53]], ny: [[-0.95, -0.42], [0.55, -0.45], [3, -0.44], [4.5, -0.35], [6, -0.295], [7.3, -0.215]],
  nrx: [[-0.95, 0.345], [0.55, 0.38], [1.5, 0.43], [3, 0.52], [4.5, 0.55], [6, 0.535], [7.3, 0.53]], nry: [[-0.95, 0.6], [0.55, 0.64], [3, 0.72], [4.5, 0.69], [6, 0.645], [7.3, 0.545]],
  nn: [[-0.95, 5.5], [1, 4.8], [3, 3.6], [4.5, 2.8], [6, 2.25], [7.3, 2]], shear: [[-0.95, 0.2], [1, 0.14], [3, 0]],
  sill: [[-5.94, 0.02], [-5.86, 0.12], [-5.75, 0.19], [-5.5, 0.285], [-5.1, 0.37], [-4.68, 0.42], [-4.2, 0.44], [-3.6, 0.43], [-3.1, 0.355], [-2.8, 0.26], [-2.55, 0.13], [-2.41, 0.02]],
  glass: [[-5.94, 0.585], [-5.77, 0.625], [-5.46, 0.76], [-5.2, 0.868], [-5.04, 0.93], [-4.74, 1.05], [-4.44, 1.145], [-4.1, 1.183], [-3.62, 1.18], [-3.25, 1.13], [-2.81, 1.05], [-2.41, 0.985]],
};
export const C = Object.fromEntries(Object.entries(T).map(([k, v]) => [k, table(v)]));
export const END = 7.3; export const DUCT = 3; // 機身蒙皮到噴口環為止；進氣道外殼接到機身的地方
export const TUB = { z0: -5.52, z1: -2.99, floor: -0.34 }; // 座艙開口
export const BOW = -4.68; // 風擋與座艙罩的分界
const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h); };
const blob = (x, y, cx, cy, rx, up, dn, n, shear = 0) => { const v = y - cy; const ry = v > 0 ? up : dn; const u = (x - cx - shear * v) / rx; return ((Math.abs(u) ** n + Math.abs(v / ry) ** n) ** (1 / n) - 1) * Math.min(rx, up, dn); };
export const nacelle = (z) => ({ x: C.nx(z), y: C.ny(z), rx: C.nrx(z), ry: C.nry(z), n: C.nn(z), shear: C.shear(z) });
function field(z) {
  const [top, bot, mid, wide] = [C.top(z), C.bottom(z), C.mid(z), C.wide(z)]; const back = clamp((z + 2.4) / 3.2); const own = mix(top, z > 3 ? mix(0.34, 0.05, clamp((z - 3) / 3)) : 0.34, back * back * (3 - 2 * back)); const n = 2.2; const N = nacelle(z);
  return (x, y) => {
    x = Math.abs(x); let d = blob(x, y, 0, mid, wide, own - mid, mid - bot, n);
    if (z > -2.6) d = smin(d, blob(x, y, 0, 0.12, C.spine(z), Math.max(top - 0.12, 0.05), 0.4, 2.4), 0.13 * clamp((z + 2.6) / 1.5));
    if (z > -1.3) d = smin(d, blob(x, y, 0, C.deckY(z), C.deck(z), 0.19, 0.19, 4.5), 0.16 * clamp((z + 1.3) / 1));
    if (z >= DUCT) d = smin(d, blob(x, y, N.x, N.y, N.rx, N.ry, N.ry, N.n, N.shear), 0.1); return d;
  };
}
// 剖面：從上面正中央繞右側到下面正中央，每 1.5 度一點（射線往外找最外面那一層）
const memo = new Map();
export function half(z) {
  const key = z.toFixed(4); if (memo.has(key)) return memo.get(key); const f = field(z); const c = C.mid(z); const far = Math.max(C.wide(z), C.top(z) - c, c - C.bottom(z), z > -1.3 ? 1.6 : 0) * 1.25 + 0.01; const out = [];
  for (let i = 0; i <= 120; i++) { const a = (Math.PI * i) / 120; const [s, k] = [Math.sin(a), Math.cos(a)]; let r = far; const step = far / 90; while (r > 0 && f(s * r, c + k * r) > 0) r -= step; let [lo, hi] = [Math.max(r, 0), r + step]; for (let q = 0; q < 18; q++) { const m = (lo + hi) / 2; if (f(s * m, c + k * m) > 0) hi = m; else lo = m; } out.push([i === 0 || i === 120 ? 0 : s * lo, c + k * lo]); }
  memo.set(key, out); return out;
}
const arcOf = (P) => { const a = [0]; for (let i = 1; i < P.length; i++) a.push(a[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return a; };
const pick = (P, A, s) => { let i = 0; while (i + 2 < A.length && s > A[i + 1]) i++; return mix(P[i], P[i + 1], clamp((s - A[i]) / (A[i + 1] - A[i] || 1))); };
export const J = 12; export const M = 44; // 上面正中央到座艙邊 12 格，到下面正中央共 44 格
// 一圈的右半：{ p: [x, y], s: 從上面正中央沿表面量幾公尺 }
export function ring(z) {
  const P = half(z); const A = arcOf(P); const all = A.at(-1); const w = z < -5.94 || z > -2.41 ? Math.min(0.42, C.wide(z) * 0.72) : 0.42; let i = 1; const want = z > TUB.z0 - 0.3 && z < TUB.z1 + 0.3 ? C.sill(clamp(z, TUB.z0, TUB.z1)) : w; while (i < P.length - 1 && P[i][0] < want) i++;
  const t = clamp((want - P[i - 1][0]) / (P[i][0] - P[i - 1][0] || 1)); const at = A[i - 1] + (A[i] - A[i - 1]) * t; return Array.from({ length: M + 1 }, (_, j) => { const s = j <= J ? (at * j) / J : at + ((all - at) * (j - J)) / (M - J); return { p: pick(P, A, s), s }; });
}
// 表面上 x＝某值時的高度（從上面數第一個）；某高度時的 x（右側最外面）；沿表面的長度
export const roof = (z, x) => { const P = half(z); for (let i = 1; i < P.length; i++) if (P[i][0] >= x) return mix(P[i - 1][1], P[i][1], (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0] || 1)); return P.reduce((m, p) => Math.max(m, p[0] > x * 0.98 ? p[1] : -9), -9); };
export const flank = (z, y) => { const P = half(z); const A = arcOf(P); for (let i = 1; i < P.length; i++) if (P[i - 1][1] >= y && P[i][1] < y) { const t = (P[i - 1][1] - y) / (P[i - 1][1] - P[i][1]); return { x: mix(P[i - 1][0], P[i][0], t), s: mix(A[i - 1], A[i], t) }; } return { x: 0, s: y > 0 ? 0 : A.at(-1) }; };
export const belly = (z, x) => { const P = half(z); for (let i = P.length - 1; i > 0; i--) if (P[i][0] <= x && P[i - 1][0] >= x) return mix(P[i][1], P[i - 1][1], (x - P[i][0]) / (P[i - 1][0] - P[i][0] || 1)); return P.at(-1)[1]; };
export const girth = (z) => arcOf(half(z)).at(-1);
export const sillY = (z) => roof(z, Math.max(C.sill(z), 0.001));
// 座艙罩外皮：a 從右邊（0）到左邊（π）
export function bubble(z, a, off = 0) { const w = C.sill(z) + off; const y = sillY(z); const h = Math.max(C.glass(z) - y, 0.004) + off; const e = 0.9; const [c, s] = [Math.cos(a), Math.sin(a)]; return [w * Math.sign(c) * Math.abs(c) ** e, y + h * Math.abs(s) ** e, z]; }
// 進氣道：t 繞一圈（0 在上面正中央，往外側），z 前後
export const lipZ = (y) => mix(-0.95, 0.55, clamp((0.18 - y) / 1.2)); // 上緣在前、下緣在後
export function pod(z, a, off = 0) { const N = nacelle(z); const [c, s] = [Math.sin(a), Math.cos(a)]; const e = 2 / N.n; const v = Math.sign(s) * Math.abs(s) ** e * (N.ry + off); return [N.x + N.shear * v + Math.sign(c) * Math.abs(c) ** e * (N.rx + off), N.y + v]; }

// ---------- 翼面（右側；左側鏡射） ----------
const wingY = (x) => 0.285 - (x - 1.2) * 0.051; export const FOLD = 4.56;
const lead = table([[1.2, -0.1], [1.93, 0.165], [2.6, 0.55], [3.6, 1.125], [4.56, 1.677]]); const trail = (x) => 4.66 - (x - 1.2) * 0.0625;
const span = (xs, le, te, y, t) => { const [a, b] = [xs[0], xs.at(-1)]; return xs.map((x) => ({ s: (x - a) / (b - a), le: [x, y(x), le(x)], te: [x, y(x), te(x)], t: t(x) })); };
const UP = unit([0.051, 1, 0]);
export const INNER = { x0: 1.2, x1: FOLD - 0.008, w: null }; INNER.w = new Wing(span([1.2, 1.93, 2.6, 3.6, INNER.x1], lead, trail, wingY, (x) => 0.2 - (x - 1.2) * 0.026), UP);
export const OUTER = { x0: FOLD + 0.008, x1: 6.2, w: null }; OUTER.w = new Wing(span([OUTER.x0, 6.2], (x) => 1.374 + (x - FOLD) * 0.578, trail, wingY, (x) => 0.112 - (x - FOLD) * 0.026), UP);
export const hingeF = (x) => 3.05 + (x - 1.55) * 0.117; export const hingeA = (x) => 3.41 + (x - FOLD) * 0.13; export const hingeI = (x) => 0.78 + (x - 1.93) * 0.52; export const hingeO = (x) => 1.92 + (x - FOLD) * 0.5;
export const fracOf = (W, hinge) => (s) => { const x = mix(W.x0, W.x1, s); const q = W.w.at(s); return (hinge(x) - q.le[2]) / (q.te[2] - q.le[2]); };
export const sAt = (W, x) => (x - W.x0) / (W.x1 - W.x0);
export const lex = table([[-4.86, 0.5], [-4.4, 0.66], [-3.82, 0.93], [-2.98, 1.36], [-1.85, 1.72], [-0.72, 1.91], [0.2, 1.95], [0.85, 1.95]]); export const lexY = table([[-4.86, 0.29], [-3.5, 0.32], [-1, 0.31], [0.85, 0.27]]);
// 垂直尾翼：s 0 在機背、1 在頂
const FA = [1.0, 0.33]; const FB = [1.875, 2.78]; export const FINN = unit([FB[1] - FA[1], -(FB[0] - FA[0]), 0]); // 朝外側
const finAt = (s) => [mix(FA[0], FB[0], s), mix(FA[1], FB[1], s)];
export const FIN = new Wing([[-0.1, 3.06, 6.46, 0.17], [0, 3.3, 6.5, 0.165], [0.78, 5.19, 6.92, 0.09], [0.8, 5.238, 7, 0.088], [1, 5.72, 7.01, 0.06]].map(([s, a, b, t]) => ({ s, le: [...finAt(s), a], te: [...finAt(s), b], t })), FINN); export const finZ = (s) => mix(5.64, 6.45, s / 0.78); // 方向舵轉軸
export const finFrac = (s) => { const q = FIN.at(s); return (finZ(s) - q.le[2]) / (q.te[2] - q.le[2]); }; export const finPoint = finAt;
// 全動平尾；內側前面那一段照機身側面斜切，轉的時候不刮到蒙皮
const stabY = (x) => -0.12 - (x - 1.08) * 0.03;
export const STAB = new Wing([1.08, 1.2, 1.6, 2.3, 2.95, 3.3, 3.56].map((x) => ({ s: (x - 1.08) / 2.48, le: [x, stabY(x), x < 1.2 ? 6.2 : 5.19 + (x - 1.2) * 1.17], te: [x, stabY(x), x <= 2.95 ? 8.13 + (x - 1.08) * 0.561 : 9.18 - (x - 2.95) * 0.6], t: 0.14 - (x - 1.08) * 0.042 })), [0.03, 1, 0]);
export const NOZ = { x: 0.53, y: -0.22, z0: 7.3, z1: 8.3 };
// ---------- 會動的零件：轉軸在哪、繞哪個方向（右側；左側鏡射）。patch.json 的 joint 要和這裡一樣，不一樣就停 ----------
const line = (W, x0, x1, hinge) => { const p = (x) => { const s = sAt(W, x); return W.w.mid(s, fracOf(W, hinge)(s)); }; const [a, b] = [p(x0), p(x1)]; return [a, unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]])]; };
const both = (k, [at, axis], L = (a) => [a[0], -a[1], -a[2]]) => ({ [`${k}R`]: [at, axis], [`${k}L`]: [[-at[0], at[1], at[2]], L(axis)] });
const X = [1, 0, 0]; const Z = [0, 0, 1]; const finA = FIN.mid(0.036, finFrac(0.036)); const finB = FIN.mid(0.778, finFrac(0.778));
export const JOINT = Object.fromEntries(Object.entries({
  ...both('lefI', line(INNER, 1.97, INNER.x1, hingeI)), ...both('flap', line(INNER, 1.57, INNER.x1, hingeF)), ...both('lefO', line(OUTER, OUTER.x0, 6.19, hingeO)), ...both('ail', line(OUTER, OUTER.x0, 6.1, hingeA)),
  ...both('rud', [finA, unit([finB[0] - finA[0], finB[1] - finA[1], finB[2] - finA[2]])], (a) => [-a[0], a[1], a[2]]), ...both('stab', [[1.08, -0.12, 7.25], unit([1, -0.03, 0])]), ...both('lexSp', [[1.21, 0.35, -0.42], [-1, 0, 0]], () => X),
  gearN: [[0, -0.6, -3.7], X], ...both('gearM', [[1.12, -0.78, 2.12], unit([0.869, 0.462, 0.176])], (a) => [-a[0], a[1], a[2]]), ...both('doorN', [[0.27, -0.6, -4.72], Z], () => Z), ...both('doorM', [[1.28, -0.86, 3.18], Z], () => Z),
  hook: [[0, -0.93, 4.2], X], canopy: [[0, 0.94, -2.5], X], ...both('nozPet', [[NOZ.x, NOZ.y, 7.44], Z], () => Z),
}).map(([k, v]) => [k, v.map((p) => p.map((x) => Math.round(x * 1e5) / 1e5 + 0))]));
export const PIVOT = Object.fromEntries(Object.entries(JOINT).map(([k, [at]]) => [k, at]));
export const WHEEL = { nose: { z: -3.7, r: 0.28 }, main: { x: 1.575, z: 2.39, r: 0.38 } }; export const GROUND = -2.1;

// ---------- 貼圖配置：4096×2048 ----------
export const ATLAS = { w: 4096, h: 2048 };
export const CHART = { // at 左上角的像素；a0、b0 那個角代表的公尺；k 每公尺幾個像素（kb＝b 方向另外一個）。a 往右、b 往下
  bodyR: { at: [8, 8], a0: -9.22, b0: 0, k: 180, kb: 144, size: [2984, 604] }, bodyL: { at: [8, 620], a0: -9.22, b0: 0, k: 180, kb: 144, size: [2984, 604] },
  lex: { at: [3010, 8], a0: -4.88, b0: 0.42, k: 180, size: [1040, 280] }, finIn: { at: [3010, 296], a0: 3.04, b0: -0.3, k: 160, size: [640, 484] },
  tank: { at: [3010, 788], a0: -3.1, b0: 0, k: 180, size: [1040, 222] }, pylon: { at: [3010, 1018], a0: 0, b0: 0, k: 180, size: [620, 200] }, plain: { at: [3640, 1018], a0: 0, b0: 0, k: 180, size: [440, 200] }, plate: { at: [3660, 296], a0: 0, b0: 0, k: 180, size: [420, 484] },
  wingR: { at: [8, 1234], a0: 1.18, b0: -0.1, k: 172, kb: 168, size: [872, 806] }, wingL: { at: [888, 1234], a0: 1.18, b0: -0.1, k: 172, kb: 168, size: [872, 806] }, wingD: { at: [1768, 1234], a0: 1.18, b0: -0.1, k: 172, kb: 168, size: [872, 806] },
  stab: { at: [2648, 1234], a0: 1.04, b0: 5.1, k: 172, size: [452, 760] }, finR: { at: [3108, 1234], a0: -0.3, b0: 3.04, k: 160, size: [484, 640] }, finL: { at: [3600, 1234], a0: -0.3, b0: 3.04, k: 160, size: [484, 640] },
};
export const px = (c, a, b) => { const q = CHART[c]; return [q.at[0] + (a - q.a0) * q.k, q.at[1] + (b - q.b0) * (q.kb || q.k)]; };
export const uv = (c, a, b) => { const q = CHART[c]; const [x, y] = px(c, a, b); return [clamp(x, q.at[0] - 3, q.at[0] + q.size[0] + 3) / ATLAS.w, clamp(y, q.at[1] - 3, q.at[1] + q.size[1] + 3) / ATLAS.h]; };
export const finSpan = (p) => (p[1] - FA[1]) / FINN[0]; // 沿垂尾往上幾公尺
export { add };
