// 飛機斷開以後的斷面共用的零件：撕開翹起的蒙皮、由裡往外燒黑的內壁、拗斷的管線。樣板（breaks.mjs）和 F/A-18E（../fa18e-tears.mjs）共用這一份。
// 收面的 P 只要會 tri(材質名, a, b, c, 三個貼圖座標)、quad(材質名, 四點)、tube(材質名, 一串點, 半徑, { seg })。
// 用到的材質名：skin 塗裝、bare 裸鋁、zinc 防鏽底漆、scorch 燻黃、char 焦褐、soot 煙燻黑。座標：公尺，機頭 −Z、右翼 +X。
import { add, cross, dot, mix as lerp, range, sub, unit } from './kit.mjs';

const Z = [0, 0, 1]; const Y = [0, 1, 0]; const mix = (a, b, t) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * t) : lerp(a, b, t));
/** 固定的亂數。和 kit.mjs 的那一個不同：換掉的話已經做好的斷面會全部變樣 */
export const dice = (seed) => { let s = seed; for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** 離斷口幾公尺以內是哪一種顏色：煙燻黑 → 焦褐 → 燻黃 → 防鏽底漆 */
const BURN = [[0.05, 'soot'], [0.13, 'char'], [0.24, 'scorch'], [9, 'zinc']];
export const tint = (d) => BURN.find(([to]) => d < to)[1]; const STEPS = [0, 0.03, 0.06, 0.1, 0.15, 0.2, 0.27]; const FEW = [0, 0.1, 0.24];
// 燒痕的邊不是一條直線：第 j 格往裡燒得深一點或淺一點
export const lick = (j) => 1 + 0.42 * Math.sin(j * 0.47 + 1) + 0.3 * Math.sin(j * 1.31) + 0.16 * Math.sin(j * 2.9);
// 薄板兩面都看得到：兩面切同一條對角線，才不會有一面從另一面透出來
export const leaf = (P, m, back, [a, b, c, e], [ua, ub, uc, ue] = []) => P.tri(m, a, b, c, ua, ub, uc).tri(m, a, c, e, ua, uc, ue).tri(back, a, c, b).tri(back, a, e, c);
/** 一條往外伸的板子，照離斷口多遠換顏色。line 是 [截面的一圈點](d)，d＝往裡幾公尺（負的在斷口外面） */
export function burnt(P, line, to, { from = 0, flip = false, twoSided = false, lite = false } = {}) {
  const ds = [from, ...(lite ? FEW : STEPS).filter((d) => d > from + 0.005 && d < to - 0.02), to]; for (let i = 0; i + 1 < ds.length; i++) { const [A, B] = [line(ds[i]), line(ds[i + 1])]; for (let j = 0; j + 1 < A.length; j++) { const m = tint(((ds[i] + ds[i + 1]) / 2) * lick(j)); const q = flip ? [A[j], A[j + 1], B[j + 1], B[j]] : [A[j], B[j], B[j + 1], A[j + 1]]; if (twoSided) leaf(P, m, m, q); else P.quad(m, ...q); } }
}
// 沿著邊慢慢變的亂數：每 step 公尺換一個值，中間平滑
const wave = (d, all, step) => { const v = range(0, 1, Math.ceil(all / step) + 1).map(() => d()); return (s) => { const x = s / step; const i = Math.floor(x); const t = x - i; return mix(v[i], v[i + 1] ?? v[i], t * t * (3 - 2 * t)); }; };
/**
 * 撕開的蒙皮：一整片連著的鐵皮，長短慢慢變、邊緣再碎一層，每隔一段裂開到底。
 * edge＝斷口上的一圈 { p 位置, n 朝外, at(d) 往外延伸 d 公尺的貼圖座標 }，out＝往外的方向，long＝最長幾公尺。
 * 外面是原來的塗裝，往尖端燒焦；裡面是裸鋁。長的地方往外翹，少數往裡凹。
 */
export function torn(P, edge, out, d, { long = 0.32, curl = 0.6, lite = false } = {}) {
  const S = [0]; for (let i = 1; i < edge.length; i++) S.push(S[i - 1] + Math.hypot(...sub(edge[i].p, edge[i - 1].p))); const all = S.at(-1);
  const big = wave(d, all, 0.34); const mid = wave(d, all, 0.11); const bend = wave(d, all, 0.42); const lean = wave(d, all, 0.5); const pts = []; let i = 0; let rip = 0.1 + 0.3 * d();
  for (let s = 0; s < all; s += (lite ? 3.2 : 1) * (0.018 + 0.03 * d())) { while (i + 2 < S.length && s > S[i + 1]) i++; const t = (s - S[i]) / (S[i + 1] - S[i] || 1); const [a, b] = [edge[i], edge[i + 1]]; let h = long * (0.75 * big(s) ** 2.4 + 0.25 * mid(s) ** 1.5) * (0.62 + 0.38 * d()) + 0.012 * d(); if (s > rip) { h = 0.004; rip = s + 0.12 + 0.4 * d(); } pts.push({ p: mix(a.p, b.p, t), n: unit(mix(a.n, b.n, t)), at: (q) => mix(a.at(q), b.at(q), t), along: unit(sub(b.p, a.p)), h, c: curl * (1.35 * bend(s) - 0.35), l: 0.5 * (lean(s) - 0.5) }); }
  if (Math.hypot(...sub(edge[0].p, edge.at(-1).p)) < 0.05) pts.push({ ...pts[0] }); const T = lite ? [0, 0.55, 1] : [0, 0.45, 0.8, 1]; const spot = (q, t) => { const h = q.h * t; const k = q.h / long; return add(add(add(q.p, out, h * (1 - 0.3 * Math.abs(q.c) * t)), q.n, q.c * k * h * t * 1.6), q.along, q.l * h * t); };
  for (let k = 0; k + 1 < pts.length; k++) { const [a, b] = [pts[k], pts[k + 1]]; if (Math.hypot(...sub(a.p, b.p)) > (lite ? 0.4 : 0.12)) continue; const flip = dot(cross(sub(b.p, a.p), out), add(a.n, b.n)) < 0;
    for (let r = 0; r + 1 < T.length; r++) { const [p, q, v, w] = [spot(a, T[r]), spot(b, T[r]), spot(b, T[r + 1]), spot(a, T[r + 1])]; const U = [a.at(a.h * T[r]), b.at(b.h * T[r]), b.at(b.h * T[r + 1]), a.at(a.h * T[r + 1])]; const [m, back] = [['skin', 'bare'], ['scorch', 'bare'], ['char', 'soot']][lite ? r * 2 : r]; if (flip) leaf(P, m, back, [w, v, q, p], [U[3], U[2], U[1], U[0]]); else leaf(P, m, back, [p, q, v, w], U); } }
}
/** 拗斷的管線：從艙裡拉出來，過了斷口就垂下去 */
export function cable(P, from, dir, len, r, d, m) { const drop = 0.03 + 0.1 * d(); const s = (d() - 0.5) * 0.08; const side = Math.abs(dir[0]) > 0.5 ? Z : [1, 0, 0]; const pts = [0, 0.5, 0.8, 1].map((t) => add(add(add(from, dir, len * t), Y, -drop * Math.max(0, t - 0.45) ** 2 * 3.3), side, s * t * t)); P.tube(m, pts, r, { seg: 6 }); }
