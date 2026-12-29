// 零戰的外形參數與算式。數字從公有領域的四視圖量的（TAIC Manual No. 1，1945，第 102D-4 頁「ZEKE 52」），記在 refs.json。
// 座標：公尺，Y 朝上，機頭朝 −Z，右翼 +X；推力線是 y＝0，槳轂尖在 z＝−3.60，尾燈在 z＝5.52（全長 9.12）。
// 二一型（a6m2）要改的都在 PLAN 這一份：翼尖（span、tipFrom）、機首罩（cowl、scoop）、排氣管（stubs）、槳（prop）。
import { clamp, curve, ease, mix, table } from './kit.mjs';

export const PLAN = {
  id: 'a6m5', nose: -3.6, tail: 5.521, cuts: { nose: -2.025, tail: 2.2, wing: 1.2 },
  // 側影：由前往後 [z, 上緣 y]、[z, 下緣 y]。座艙罩與垂尾另外寫
  top: [[-1.96, 0.675], [-1.66, 0.688], [-1.45, 0.703], [-1.32, 0.714], [-1.0, 0.71], [1.07, 0.662], [1.17, 0.649], [1.28, 0.636], [1.48, 0.623], [1.69, 0.601], [2.0, 0.584], [2.21, 0.571], [2.41, 0.549], [2.63, 0.53], [2.83, 0.51], [3.04, 0.487], [3.25, 0.467], [3.35, 0.455], [4.571, 0.39], [5.292, 0.39], [5.33, 0.235], [5.4, 0.067], [5.521, -0.026]],
  bottom: [[-1.96, -0.597], [-1.66, -0.598], [-1.32, -0.606], [-0.8, -0.605], [-0.28, -0.6], [0.1, -0.586], [0.55, -0.571], [0.96, -0.555], [1.07, -0.546], [1.28, -0.538], [1.48, -0.522], [1.69, -0.51], [1.9, -0.495], [2.1, -0.48], [2.3, -0.464], [2.52, -0.448], [2.73, -0.428], [2.94, -0.408], [3.14, -0.387], [3.35, -0.364], [3.56, -0.34], [3.76, -0.318], [3.97, -0.293], [4.17, -0.266], [4.38, -0.243], [4.59, -0.221], [4.8, -0.197], [5.0, -0.172], [5.2, -0.147], [5.41, -0.121], [5.48, -0.1], [5.521, -0.05]],
  // 半寬，與最寬的地方多高
  half: [[-1.96, 0.588], [-1.45, 0.572], [-0.9, 0.55], [0, 0.515], [1.05, 0.473], [1.47, 0.442], [1.89, 0.406], [2.31, 0.379], [2.72, 0.35], [3.14, 0.322], [3.6, 0.278], [4.1, 0.224], [4.5, 0.176], [4.82, 0.139], [5.02, 0.101], [5.23, 0.069], [5.44, 0.044], [5.521, 0.012]],
  wide: [[-1.96, 0], [1, 0], [3, 0.05], [4.2, 0.1], [5.0, 0.02], [5.521, -0.04]],
  // 座艙罩：[z, 頂 y]；底框 [z, 半寬]、[z, 底 y]。front 風擋前緣、arch 風擋後框、slide 會滑的那一段到哪裡、end 尾端
  canopy: { front: -1.235, arch: -0.8, slide: -0.075, end: 1.07, top: [[-1.235, 0.728], [-1.218, 0.742], [-1.114, 0.831], [-1.01, 0.896], [-0.906, 0.961], [-0.8, 0.998], [-0.698, 1.008], [-0.594, 1.013], [-0.283, 1.013], [-0.179, 1.004], [-0.075, 0.996], [0.03, 0.964], [0.134, 0.948], [0.237, 0.924], [0.341, 0.909], [0.445, 0.876], [0.55, 0.858], [0.65, 0.843], [0.73, 0.822], [0.81, 0.79], [0.89, 0.748], [0.97, 0.706], [1.07, 0.664]], half: [[-1.235, 0.12], [-1.12, 0.215], [-1.0, 0.285], [-0.88, 0.33], [-0.8, 0.345], [-0.075, 0.342], [0.4, 0.31], [0.75, 0.25], [0.95, 0.16], [1.07, 0.05]], sill: [[-1.235, 0.7], [-1.12, 0.645], [-1.0, 0.59], [-0.88, 0.55], [-0.8, 0.533], [0.3, 0.533], [0.75, 0.58], [1.07, 0.64]] },
  // 遠距層各幾個三角形；piece＝LOD1 的切塊減到原來的幾成
  far: { lods: [12000, 4500, 2400], piece: 0.2 },
  cockpit: { z0: -0.86, z1: 0.98, sill: 0.533, back: 0.36, floor: -0.33 },
  cowl: { z0: -3.015, z1: -2.03, rows: [[-3.015, 0.438, 0.425], [-3.0, 0.456, 0.434], [-2.98, 0.472, 0.447], [-2.94, 0.498, 0.472], [-2.88, 0.522, 0.496], [-2.78, 0.558, 0.533], [-2.67, 0.587, 0.559], [-2.57, 0.62, 0.571], [-2.46, 0.636, 0.578], [-2.36, 0.648, 0.584], [-2.26, 0.65, 0.586], [-2.15, 0.661, 0.59], [-2.03, 0.662, 0.592]], inlet: 0.41 },
  scoop: { z0: -2.17, z1: -1.62, y: -0.714, half: 0.2 },
  spinner: [[-3.6, 0], [-3.585, 0.036], [-3.55, 0.075], [-3.503, 0.111], [-3.45, 0.14], [-3.399, 0.162], [-3.34, 0.184], [-3.295, 0.201], [-3.24, 0.215], [-3.18, 0.226], [-3.12, 0.236], [-3.07, 0.24]],
  prop: { at: [0, 0, -3.21], r: 1.525, blades: 3 },
  stubs: [[0.42, 1], [0.12, 1], [-0.22, 1], [-0.62, 1], [-0.95, 0.9]], // 排氣管：[從水平往上幾弧度, 大小]，每邊一列。位置照照片估
  // 主翼：梯形的直線前後緣，翼尖用曲線收圓。算出來面積 21.3 平方公尺，和資料相同
  wing: { from: 0.8, span: 5.5, le: [-1.921, 0.0824], te: [0.792, -0.1786], tipFrom: 4.55, tipMid: -0.86, tipPow: 2.2, y0: -0.378, dihedral: 0.0993, thick: [0.14, 0.09], camber: 0.02, twist: [2, -0.5], ext: [0.06, 0.18], flap: [0.52, 2.45], ail: [2.49, 5.18], cut: 1.2 },
  stab: { from: 0.12, span: 2.35, le: [3.03, 0.356], te: [4.64, -0.118], tipFrom: 1.95, tipMid: 4.02, tipPow: 2.5, y: 0.16, thick: [0.085, 0.07], hinge: 4.19, elev: [0.19, 2.16] },
  // 垂尾：[y, 前緣 z]、[y, 後緣 z]
  fin: { le: [[0.36, 3.36], [0.465, 3.42], [0.493, 3.456], [0.61, 3.56], [0.753, 3.664], [0.896, 3.767], [1.039, 3.87], [1.182, 3.974], [1.311, 4.078], [1.454, 4.18], [1.597, 4.284], [1.688, 4.39], [1.74, 4.494], [1.759, 4.597], [1.766, 4.7]], te: [[0.39, 5.292], [0.641, 5.246], [0.909, 5.181], [1.233, 5.116], [1.467, 5.038], [1.6, 4.97], [1.662, 4.922], [1.7, 4.885], [1.753, 4.8], [1.766, 4.7]], hinge: 4.571, horn: [1.43, 4.455], foot: 0.391, top: 1.766, thick: [0.075, 0.05] },
  mast: { foot: [0, 0.73, 0.76], tip: [0, 1.48, 0.6] },
  gear: { x: 1.755, y: -0.21, z: -1.47, axle: [1.755, -1.41, -1.65], well: [0.56, -1.5], lay: [0.1, 0.1, -0.014], /* 收起時輪子怎麼躺：順著上反、順著前緣上翹（弧度）、離翼中面多高 */ tyre: 0.3, tyreW: 0.152 },
  tailWheel: { at: [0, -0.13, 4.74], axle: [0, -0.42, 5.02], r: 0.076 },
  slots: [[0.042, 4.78, 5.2, 0.16], [0.03, 3.6, 4.47, 0.055]], // 尾輪與尾鉤收進去的槽：[半寬, 前, 後, 深]
  hook: { at: [0, -0.335, 3.66], len: 0.75 },
  guns: { wing: { x: 2.3, y: -0.15, z: -2.15 }, nose: { x: 0.12, y: 0.53, z: -3.03 } },
};

// 機身：某個 z 的上緣、下緣、半寬、最寬處、上下的方圓程度
export function fuselage(P) {
  const [T, B, H, W] = [P.top, P.bottom, P.half, P.wide].map(curve); const S = (z) => ({ top: T(z), bot: B(z), w: H(z), yc: W(z), nu: mix(2.05, 1.35, ease((z - 3.2) / 1.6)), nl: mix(2.25, 2.0, ease((z - 1) / 3)) });
  // 角度 a：−90° 底、0 最寬、90° 頂；回傳右半邊的 [x, y]
  const ring = (z, a) => { const s = S(z); const [c, q] = [Math.max(0, Math.cos(a)), Math.sin(a)]; const n = q >= 0 ? s.nu : s.nl; return [s.w * c ** (2 / n), q >= 0 ? s.yc + (s.top - s.yc) * q ** (2 / n) : s.yc - (s.yc - s.bot) * (-q) ** (2 / n)]; };
  const halfAt = (z, y) => { const s = S(z); const up = y >= s.yc; const h = up ? s.top - s.yc : s.yc - s.bot; const n = up ? s.nu : s.nl; const t = Math.abs(y - s.yc) / (h || 1); return t >= 1 ? 0 : s.w * (1 - t ** n) ** (1 / n); };
  const bottomAt = (z, x) => { const s = S(z); const t = Math.abs(x) / s.w; return t >= 1 ? Infinity : s.yc - (s.yc - s.bot) * (1 - t ** s.nl) ** (1 / s.nl); };
  const angleAt = (z, y) => { const s = S(z); const up = y >= s.yc; const h = up ? s.top - s.yc : s.yc - s.bot; const n = up ? s.nu : s.nl; return (up ? 1 : -1) * Math.asin(clamp((Math.abs(y - s.yc) / (h || 1)) ** (n / 2))); };
  // 從最寬處量的周長（往上為正），畫塗裝用
  const memo = new Map(); const arcs = (z) => { const k = Math.round(z * 500); if (memo.has(k)) return memo.get(k); const out = []; for (const sg of [-1, 1]) { let p = ring(z, 0); let L = 0; const l = [[0, p[1]]]; for (let i = 1; i <= 48; i++) { const q = ring(z, (sg * i * Math.PI) / 96); L += Math.hypot(q[0] - p[0], q[1] - p[1]); l.push([L * sg, q[1]]); p = q; } out.push(l); } const r = [...out[0].reverse(), ...out[1].slice(1)]; memo.set(k, r); return r; };
  const arcOf = (z, y) => { const r = arcs(z); for (let i = 1; i < r.length; i++) if (y <= r[i][1]) { const [a, b] = [r[i - 1], r[i]]; return mix(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1] || 1))); } return r.at(-1)[0]; };
  return { S, ring, halfAt, bottomAt, angleAt, arcOf, arcs };
}
// 翼剖面：弦長 1、厚 t、彎 m（最大在三成處）。回傳上、下兩條的高度；後緣收成一線
const yt = (c, t) => 5 * t * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
const yc = (c, m, p = 0.25) => (m ? (c < p ? (m / (p * p)) * (2 * p * c - c * c) : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * c - c * c)) : 0);
// 一片翼：station(s) 給前後緣、厚度、扭轉；point(s, c, up) 給展向 s、弦向 c（0 前緣、1 後緣）的點；dev 是沿表面攤平以後的 z
export function lifting({ le, te, t, m = 0, tw = () => 0, lift = () => 0, to }) {
  const at = (s, c, up) => { const [a, b] = [le(s), te(s)]; const L = b - a; const h = (yc(c, m) + (up ? 1 : -1) * yt(c, t(s))) * L; const w = tw(s); const z = c * L; return [a + z * Math.cos(w) + h * Math.sin(w), lift(s) + h * Math.cos(w) - z * Math.sin(w)]; };
  const memo = new Map(); const N = 60; const len = (s, up) => { const k = `${Math.round(s * 1000)}|${up}`; if (memo.has(k)) return memo.get(k); let p = at(s, 0, up); const l = [0]; for (let i = 1; i <= N; i++) { const q = at(s, (i / N) ** 2, up); l.push(l.at(-1) + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; } memo.set(k, l); return l; };
  const dev = (s, c, up) => { const l = len(s, up); const x = Math.sqrt(clamp(c)) * N; const i = Math.min(N - 1, Math.floor(x)); const [a, b] = [le(s), te(s)]; return a + (mix(l[i], l[i + 1], x - i) / (l[N] || 1)) * (b - a); };
  return { le, te, at, dev, point: (s, c, up) => to(s, ...at(s, c, up)), frac: (s, z) => clamp((z - le(s)) / (te(s) - le(s))) };
}
const planform = (q) => { const edge = (k) => (s) => { const z = k[0] + k[1] * Math.min(s, q.span); if (s <= q.tipFrom) return z; const x = clamp((s - q.tipFrom) / (q.span - q.tipFrom)); return q.tipMid + (z - q.tipMid) * Math.sqrt(Math.max(0, 1 - x ** q.tipPow)); }; return [edge(q.le), edge(q.te)]; };
export function wing(P) {
  const q = P.wing; const [L, T] = planform(q); const k = (s) => clamp((q.from - s) / 0.3, 0, 1.2) ** 2; const deg = Math.PI / 180; const tip = (s) => (s > q.tipFrom ? Math.sqrt(Math.max(0.02, 1 - ((s - q.tipFrom) / (q.span - q.tipFrom)) ** 3)) : 1); void tip;
  return lifting({ le: (s) => L(s) - q.ext[0] * k(s), te: (s) => T(s) + q.ext[1] * k(s), t: (s) => mix(...q.thick, clamp(s / q.span)), m: q.camber, tw: (s) => mix(...q.twist, clamp(s / q.span)) * deg, lift: (s) => q.y0 + q.dihedral * s + 0.02, to: (s, z, y) => [s, y, z] });
}
export function stab(P) { const q = P.stab; const [le, te] = planform(q); return lifting({ le, te, t: (s) => mix(...q.thick, clamp(s / q.span)), lift: () => q.y, to: (s, z, y) => [s, y, z] }); }
// 垂尾沿 y 走，up＝右面
export function fin(P) { const q = P.fin; const [le, te] = [curve(q.le), curve(q.te)]; return lifting({ le, te: (y) => (y < q.te[0][0] ? q.te[0][1] : te(y)), t: (y) => mix(...q.thick, clamp((y - 0.4) / 1.3)), to: (y, z, x) => [x, y, z] }); }

// 整張塗裝貼圖怎麼分：每格是一塊攤平的表皮，單位公尺。a 沿機身（z），b 沿展向或周長
export const PX = [4096, 2048]; const S = 212;
const W = 2.75; const wy = 4.12;
export const ATLAS = {
  fusL: { at: [0, 0], a0: -3.06, b0: -1.0, size: [8.62, 2.0], up: true }, fusR: { at: [0, 2.04], a0: -3.06, b0: -1.0, size: [8.62, 2.0], up: true },
  stabUL: { at: [8.7, 0], a0: 3.0, b0: 0, size: [1.68, 2.4] }, stabUR: { at: [10.42, 0], a0: 3.0, b0: 0, size: [1.68, 2.4] }, stabLL: { at: [12.14, 0], a0: 3.0, b0: 0, size: [1.68, 2.4] }, stabLR: { at: [13.86, 0], a0: 3.0, b0: 0, size: [1.68, 2.4] },
  finL: { at: [15.6, 0], a0: 3.3, b0: 0.3, size: [2.05, 1.5], up: true }, finR: { at: [15.6, 1.54], a0: 3.3, b0: 0.3, size: [2.05, 1.5], up: true },
  wingUL: { at: [0, wy], a0: -2.02, b0: 0, size: [W, 5.52] }, wingUR: { at: [W + 0.03, wy], a0: -2.02, b0: 0, size: [W, 5.52] }, wingLL: { at: [2 * W + 0.06, wy], a0: -2.02, b0: 0, size: [W, 5.52] }, wingLR: { at: [3 * W + 0.09, wy], a0: -2.02, b0: 0, size: [W, 5.52] },
  tank: { at: [11.25, 4.2], a0: 0, b0: 0, size: [2.4, 1.0] }, blade: { at: [11.25, 5.3], a0: 0, b0: -0.18, size: [1.6, 0.36] }, bladeB: { at: [11.25, 5.7], a0: 0, b0: -0.18, size: [1.6, 0.36] },
  dials: { at: [13.8, 4.2], a0: 0, b0: 0, size: [2.4151, 2.4151] }, radio: { at: [16.4, 4.2], a0: 0, b0: 0, size: [2.4151, 1.2076] },
};
export const SCALE = S;
// 攤平座標 → 貼圖座標
export function uv(name, a, b) { const r = ATLAS[name]; const x = r.at[0] + a - r.a0; const y = r.at[1] + (r.up ? r.size[1] - (b - r.b0) : b - r.b0); return [(x * S) / PX[0], (y * S) / PX[1]]; }
export const other = (from, to) => { const [p, q] = [ATLAS[from].at, ATLAS[to].at]; const d = [((q[0] - p[0]) * S) / PX[0], ((q[1] - p[1]) * S) / PX[1]]; return (u, v) => [u + d[0], v + d[1]]; };
