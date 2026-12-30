// 引擎罩、星型引擎、螺旋槳、排氣管、槍管、天線、起落架（收放的、固定加整流罩的）、尾輪、尾鉤、炸彈擺架、副油箱、座艙罩。
import { add, box, circle, clamp, cross, curve, ease, face, grid, lathe, mix, plate, range, smooth, sub, thick, tube, unit } from './kit.mjs';
const PI = Math.PI;
const M1 = (...l) => { const m = new Map(); for (const [k, t] of l) m.set(k, [...(m.get(k) || []), ...t]); return m; };
// 環：沿軸車一圈的扁環、齒、螺帽都用它
const disc = (at, ax, r, t, n = 14) => { const rows = [[0, 0.0001], [0, r], [t, r], [t, 0.0001]]; return smooth(lathe(at, ax, rows, n), 30); };

export function cowl(P, M, A) {
  const { uv } = P; const q = P.cowl; const g = P.guns.nose; const [top, bot] = [curve(q.rows.map((r) => [r[0], r[1]])), curve(q.rows.map((r) => [r[0], r[2]]))]; const zF = q.flapFrom; const rg = 0.034;
  // 一圈的位置：上半用 x 排，槍溝才有細格；下半用角度排
  const xs = g ? [0, 0.045, ...[0.1, 0.15].filter((x) => x < g.x - rg - 0.02), g.x - rg - 0.003, g.x - rg * 0.96, g.x - rg * 0.7, g.x, g.x + rg * 0.7, g.x + rg * 0.96, g.x + rg + 0.003, ...[0.2, 0.26, 0.32, 0.38].filter((x) => x > g.x + rg + 0.02)] : range(0, 0.38, 9); const hot = (x) => g && Math.abs(x - g.x) < rg; const angs = range(0.86, -PI / 2, 22);
  const point = (z, k, groove, r = null) => { const w = r ?? bot(z); const t = r ?? top(z); if (k < xs.length) { const x = xs[k]; let y = t * Math.sqrt(1 - (x / Math.max(w, 0.39)) ** 2); if (groove && hot(x)) y = Math.min(y, g.y - Math.sqrt(rg * rg - (x - g.x) ** 2)); return [x, y, z]; } const x0 = Math.acos(clamp(xs.at(-1) / Math.max(w, 0.39))); const a = mix(x0, -PI / 2, (k - xs.length + 1) / angs.length); return [w * Math.cos(a), (a > 0 ? t : w) * Math.sin(a), z]; };
  const K = xs.length + angs.length; const KS = Array.from({ length: K }, (_, i) => i); const arc = (z) => { const l = KS.map((k) => point(z, k, false)); const s = [0]; for (let k = 1; k < K; k++) s.push(s[k - 1] + Math.hypot(...sub(l[k], l[k - 1]))); const w = l.findIndex((p) => p[1] <= 0); return s.map((x) => s[Math.max(0, w)] - x); };
  const zs = [...q.at, zF]; const rows = zs.map((z) => { const s = arc(z); return KS.map((k) => [...point(z, k, z < q.grooveTo), ...uv('fusR', z, s[k])]); }); const skin = grid(rows, { flip: true }); A.pair(M.skin, smooth(skin, 42), 'nose');
  // 唇口往裡捲，內襯一路到後面
  const inner = q.inner.map(([z, r]) => KS.map((k) => { const p = point(z, k, false, r); if (k < xs.length) p[1] = Math.min(p[1], g && Math.abs(p[0] - g.x) < rg + 0.004 ? g.y - rg - 0.012 : 9); return p; }));
  const lip = q.lip.map(([z, r]) => KS.map((k) => { const p = point(z, k, false, r); const o = rows[0][k]; return [p[0], Math.min(p[1], Math.max(o[1], 0) || p[1]), z]; })); A.pair(M.black, smooth(grid([rows[0].map((p) => p.slice(0, 3)), ...lip, inner[0]]), 60), 'nose'); A.pair(M.lining, smooth(grid(inner), 60), 'nose');
  // 冷卻風門：一片一片，中間留縫；上下兩段是固定的
  const at = (z, a, r = 0) => { const w = bot(z) + r; const t = top(z) + r; return [w * Math.cos(a), (a > 0 ? t : w) * Math.sin(a), z]; }; const s0 = arc(zF); const edge = [PI / 2, ...q.flaps, -PI / 2]; const back = q.z1 + 0.012;
  // grooveBack：槍溝一路通到罩子後緣，上面那一片固定的也要照 x 排細格
  const topFlap = (b) => { const last = at(zF, b)[0]; const ks = KS.slice(0, xs.length).filter((k) => xs[k] < last - 0.012); return smooth(grid([zF, q.flapMid, back].map((z) => { const l = arc(z); return [...ks.map((k) => [...point(z, k, true), ...uv('fusR', z, l[k])]), [...at(z, b), ...uv('fusR', z, b * 0.6)]]; }), { flip: true }), 40); };
  edge.slice(0, -1).forEach((a, i) => { const b = edge[i + 1]; const fixed = i === 0 || i === edge.length - 2; const e = fixed ? 0 : 0.006; const n = fixed ? 5 : 3; const aa = range(a - (i === 0 ? 0 : 0.006), b + (i === edge.length - 2 ? 0 : 0.006), n); const V = (z, x, r) => { const p = at(z, x, r); const l = Math.atan2(p[1] / (p[1] > 0 ? top(z) : bot(z)), p[0] / bot(z)) * 0.6; void s0; return [...p, ...uv('fusR', z, l)]; }; const t = i === 0 && q.grooveBack ? topFlap(b) : smooth(grid([[zF, 0], [q.flapMid, e * 0.4], [back, e]].map(([z, r]) => aa.map((x) => V(z, x, r))), { flip: true }), 40); const k = thick(t, 0.007); A.pair(M.skin, t, 'nose'); A.pair(M.black, [...k.back, ...k.rim], 'nose'); });
  A.pair(M.black, smooth(grid([inner.at(-1), inner.at(-1).map((p) => [p[0] * 0.9, p[1] * 0.9, p[2] + 0.055])]), 60), 'nose');
  // 風門底下的襯圈，朝外：片縫看進去是黑的，遠距層把小片減掉以後也不會破一圈
  A.pair(M.black, smooth(grid(inner.slice(-3), { flip: true }), 60), 'nose');
  // 機槍管：罩上的兩道溝裡露出來
  if (g) A.pair(M.gun, smooth(lathe([g.x, g.y, g.z + 0.02], [0, 0, 1], [[0.006, 0.0045], [0, 0.008], [0, 0.013], [0.05, 0.013], [0.055, 0.017], [g.long ?? 0.44, 0.017]], 10), 40), 'nose'); if (g) A.pair(M.black, smooth(lathe([g.x, g.y, g.z + 0.02], [0, 0, 1], [[0.05, 0.0001], [0.006, 0.0045]], 8), 40), 'nose');
  // 化油器進氣口在唇口內上方，滑油散熱器的進氣口在下面
  if (q.intake) { const { y, z, half, high } = q.intake; const oval = (w, k) => circle([0, y, w], [1, 0, 0], [0, 1, 0], 1, 20).map((p) => [p[0] * half * k, y + (p[1] - y) * high * k, w]); A.air(M.black, smooth(grid([oval(z + 0.385, 0.8), oval(z, 0.86), oval(z - 0.007, 0.94), oval(z + 0.01, 1.0), oval(z + 0.385, 1)], { wrap: true }), 50), 'nose'); A.air(M.black, face(oval(z + 0.185, 0.84), [0, 0, -1]), 'nose'); }
  const c = P.scoop; if (!c) return; const drop = (z) => (z < c.fade ? 1 : 1 - ease((z - c.fade) / (c.z1 - c.fade))); const base = (z) => (z < q.z1 ? -bot(z) : curve(P.bottom)(z)) + 0.03; const U = (z, k, n = 14) => range(-1, 1, n).map((t) => { const x = Math.sin((t * PI) / 2) * c.half * k * mix(0.75, 1, drop(z)); const u = Math.abs(x) / (c.half * k * mix(0.75, 1, drop(z)) || 1); const h = (1 - u ** 3.2) ** (1 / 2.2); const d = (base(z) - c.y - (1 - k) * 0.12) * drop(z); return [x, base(z) - d * h - (1 - drop(z)) * 0.02 * h, z]; });
  const body = grid([[c.z0 + 0.004, 0.985], [c.z0 + 0.012, 1], ...c.at.map((z) => [z, 1]), [c.z1, 1]].map(([z, k]) => U(z, k).map((p) => [...p, ...uv('fusR', p[2], P.under + Math.abs(p[0]) * 0.4)]))); A.air(M.skin, smooth(body, 45), 'body'); const mouth = [[c.z0 + 0.004, 0.985], [c.z0, 0.95], [c.z0 + 0.01, 0.9], [c.z0 + 0.15, 0.9]].map(([z, k]) => U(z, k)); A.air(M.black, smooth(grid(mouth, { flip: true }), 60), 'body'); A.air(M.engine, smooth(face(U(c.z0 + 0.14, 0.92), [0, 0, -1]), 10), 'body');
  for (const x of range(-c.half * 0.6, c.half * 0.6, 6)) A.air(M.bare, box([x, c.y + 0.094, c.z0 + 0.12], [0.004, 0.16, 0.04]).map((t) => t.map((p) => [...p.slice(0, 5), 0, 0, -1])), 'body');
}

// 星型引擎。數字照雙排十四缸、直徑 1.15 公尺寫；別的引擎整具照 k 放大縮小，汽缸數與排數另外寫
export function engine(P, M, A) {
  const g = P.engine; const B = { air: (mat, tris, piece) => A.air(mat, g.k === 1 && g.z === -3.06 ? tris : tris.map((t) => t.map((p) => [p[0] * g.k, p[1] * g.k, g.z + (p[2] + 3.06) * g.k, ...p.slice(3)])), piece) }; const n1 = g.cyl; const rows = [[-2.72, PI / 2, 9, 12], [-2.49, PI / 2 + PI / n1, 5, 9]].slice(0, g.rows); const thin = Math.min(1, 7 / n1) ** 0.8; // 單排九缸的汽缸要窄一點才排得下
  const add1 = (mat, t, cr = 35) => B.air(mat, smooth(t, cr), 'nose');
  add1(M.engine, lathe([0, 0, -3.06], [0, 0, 1], [[0, 0.05], [0.0, 0.1], [0.03, 0.135], [0.1, 0.165], [0.15, 0.17], [0.155, 0.2], [0.19, 0.2], [0.24, 0.245], [0.3, 0.255], [0.66, 0.255], [0.7, 0.33], [0.82, 0.36], [0.9, 0.36], [0.95, 0.25], [1.045, 0.25]], 20)); add1(M.bare, lathe([0, 0, -3.1], [0, 0, 1], [[0, 0.055], [0.1, 0.055]], 12)); for (const a of range(0, 2 * PI, 14).slice(0, -1)) add1(M.bare, disc([Math.cos(a) * 0.186, Math.sin(a) * 0.186, -2.905], [0, 0, -1], 0.008, 0.012, 6));
  rows.forEach(([z, a0, fins, n], row) => { for (let i = 0; i < n1; i++) {
    const a = a0 + (i * 2 * PI) / n1; const d = [Math.cos(a), Math.sin(a), 0]; const s = [-Math.sin(a), Math.cos(a), 0]; const at = (r, w = 0, f = 0) => add(add([0, 0, z + f], d, r), s, w); const prof = [[0.24, 0.072]]; for (let k = 0; k < fins; k++) { const r = mix(0.262, 0.455, k / (fins - 1)); prof.push([r, 0.066], [r + 0.0045, k > fins * 0.6 ? 0.094 : 0.088], [r + 0.009, 0.066]); } prof.push([0.478, 0.07], [0.482, 0.04], [0.486, 0.0001]);
    B.air(M.engine, smooth(lathe([0, 0, z], d, thin < 1 ? prof.map(([r, w]) => [r, w * thin]) : prof, n), 25), 'nose'); if (row) continue;
    for (const w of [-1, 1]) { add1(M.engine, box(at(0.485, w * 0.058, -0.015), [0.05, 0.05, 0.11], { ax: [s, d, [0, 0, 1]], bevel: 0.012 })); add1(M.bare, tube([at(0.235, w * 0.035, -0.09), at(0.475, w * 0.06, -0.066)], 0.009, 6)); } add1(M.bare, tube([at(0.43, 0, -0.1), at(0.42, 0, -0.06)], 0.009, 6)); add1(M.black, tube([at(0.42, 0, -0.098), at(0.33, 0.05, -0.12), at(0.27, 0.06, -0.1)], 0.005, 5)); } });
  { const o = circle([0, 0, -2.585], [1, 0, 0], [0, 1, 0], 0.553, 32); const i = circle([0, 0, -2.585], [1, 0, 0], [0, 1, 0], 0.485, 32); for (const w of [1, -1]) B.air(M.lining, face(o.map((p) => [p[0], p[1], p[2] + w * 0.002]), [0, 0, w], [i.map((p) => [p[0], p[1], p[2] + w * 0.002])]), 'nose'); } // 導風板
  for (let i = 0; i < 8; i++) { const a = PI / 8 + (i * PI) / 4; const b = a + (i % 2 ? -0.18 : 0.18); add1(M.gun, tube([[Math.cos(a) * 0.34, Math.sin(a) * 0.34, -2.25], [Math.cos(b) * 0.44, Math.sin(b) * 0.44, -2.02]], 0.014, 7)); } // 引擎架
  const ring = range(0, 2 * PI, 28).map((a) => [Math.cos(a) * 0.272, Math.sin(a) * 0.272, -2.815]); add1(M.bare, tube(ring, 0.011, 6, { caps: false }), 50);
}

// 槳葉自己一個節點：轉快了只有它讓開，槳帽照畫
export function prop(P, M, A) {
  const { uv } = P; const [, , zc] = P.prop.at; const R = P.prop.r; const parts = []; const blades = []; const add1 = (at, rows, n, c) => smooth(lathe(at, [0, 0, 1], rows, n), c);
  if (P.spinner) { const [zb, rb] = P.spinner.at(-1); parts.push([M.spin, add1([0, 0, 0], P.spinner.map(([z, r]) => [z, Math.max(r, 0.0002)]), 32, 42)], [M.bare, face(circle([0, 0, zb], [1, 0, 0], [0, 1, 0], rb, 32), [0, 0, 1])], [M.bare, add1([0, 0, zb], [[0, 0.07], [0.04, 0.07], [0.04, 0.0001]], 14, 30)]); } else parts.push([M.bare, add1([0, 0, zc], [[-0.2, 0.0002], [-0.198, 0.04], [-0.17, 0.052], [-0.1, 0.06], [-0.075, 0.095], [0.06, 0.1], [0.1, 0.075], [0.2, 0.07], [0.2, 0.0001]], 18, 35)]); // 沒有槳帽的露出槳轂
  // 三葉恆速槳：[離軸心幾公尺, 弦長, 厚度比, 對旋轉面的角度]
  const T = P.prop.blade; const cs = [0, 0.02, 0.08, 0.2, 0.4, 0.65, 0.88, 1]; const yt = (c, t) => (t > 0.8 ? 0.5 * t * Math.sqrt(Math.max(0, 1 - (2 * c - 1) ** 2)) : 5 * t * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1015 * c ** 4));
  for (let b = 0; b < P.prop.blades; b++) { const a = PI / 2 + (b * 2 * PI) / P.prop.blades; const d = [Math.cos(a), Math.sin(a), 0]; const go = [Math.sin(a), -Math.cos(a), 0]; // go＝轉動方向（從後面看順時針）
    const V = ([r, ch, t, deg], c, up) => { const w = (deg * PI) / 180; const f = [go[0] * Math.cos(w), go[1] * Math.cos(w), -Math.sin(w)]; const n = cross(d, f); const s = n[2] < 0 ? 1 : -1; const x = (0.36 - c) * ch; const h = (up ? 1 : -0.45) * yt(c, t) * ch * s; const k = t > 0.8 ? (up ? 1 : -1) * yt(c, t) * ch * s : h; const p = add(add(add([0, 0, zc], d, r), f, t > 0.8 ? (0.5 - c) * ch : x), n, k); return [...p, ...uv(up ? 'blade' : 'bladeB', r, x)]; };
    const sheet = (up) => { let g = grid(T.map((q) => cs.map((c) => V(q, c, up)))); const t0 = g[Math.floor(g.length / 2)]; const nn = cross(sub(t0[1], t0[0]), sub(t0[2], t0[0])); if ((nn[2] < 0) !== up) g = g.map(([p, q, r]) => [p, r, q]); return g; }; blades.push([M.blade, smooth([...sheet(true), ...sheet(false), ...face(cs.map((c) => V(T.at(-1), c, true)).concat(cs.slice(1, -1).reverse().map((c) => V(T.at(-1), c, false))), d)], 42)]);
    blades.push([M.bare, smooth(lathe(add([0, 0, zc], d, 0.12), d, [...(P.spinner ? [] : [[-0.035, 0.062]]), [0, 0.062], [0.075, 0.062], [0.085, 0.056], [0.12, 0.052]], 14), 30)]); }
  A.joint('prop', { mid: { at: P.prop.at, axis: [0, 0, -1], min: -1000000, max: 1000000, rate: 120 }, parts: M1(...parts) });
  for (const [m, t] of blades) A.node('propBlade_m', {}, 'prop').put(m, t);
  for (const t of blurDisc(P)) A.node('propDisc_m', { blur: { ...SPIN, hide: 'propBlade_m' } }).put(M.disc, t);
  for (const [ink, t] of blurTips(P)) A.node('propDisc_m').put(M.tips[ink], t);
}
/** 每秒幾弧度開始換、換完（規則在 docs/howto/models/format.md「轉快了換成轉盤」）。三片約 63 以上就看不出方向，葉片越多越早 */
const SPIN = { of: 'prop', from: 20, full: 60 };
// 轉盤：半透明的薄片疊起來，根部葉片寬所以疊得多、看起來濃，葉尖淡。每一片前後都有面，略帶錐度，正側面看還有一點厚度
// far＝第幾個遠距層（0＝平常版）：越遠邊數越少；最遠一層整根軸都讓開，所以槳帽也畫在這裡，疊幾層蓋住後面
export function blurDisc(P, far = 0) {
  const [, , zc] = P.prop.at; const R = P.prop.r; const n = [40, 28, 20, 14][far]; const r0 = P.spinner ? P.spinner.at(-1)[1] * 0.96 : 0.09; const out = [];
  for (const [r1, z0, z1] of [[1, -0.055, -0.012], [1, 0.055, 0.012], [0.94, 0.02, 0.004], [0.84, -0.035, -0.01], [0.7, 0.04, 0.01], [0.54, -0.02, -0.004], [0.38, 0.03, 0.01]].slice(0, far === 3 ? 4 : 7)) { const t = lathe([0, 0, zc], [0, 0, 1], [[z0, r0], [z1, R * r1]], n); out.push(smooth(t, 60), smooth(t.map(([a, b, c]) => [a, c, b]), 60)); }
  if (far === 3) { const cap = P.spinner ? lathe([0, 0, 0], [0, 0, 1], [0, 0.4, 1].map((q) => P.spinner[Math.round(q * (P.spinner.length - 1))]).map(([z, r]) => [z, Math.max(r, 0.0002)]), 6) : lathe([0, 0, zc], [0, 0, 1], [[-0.2, 0.0002], [-0.19, 0.06], [0.1, 0.09]], 6); for (let i = 0; i < 12; i++) out.push(smooth(cap, 60)); }
  return out;
}
/** 葉尖色帶轉起來是一圈淡色。色帶寫法同 paint.mjs：[離葉尖多遠開始, 到哪裡, 顏色]；最遠一層細到看不見，不畫 */
export const TIPS = [[0.145, 0.195, 'yellow']];
export function blurTips(P, far = 0) {
  const [, , zc] = P.prop.at; const R = P.prop.r; const n = [40, 28, 20][far]; const out = []; if (!n) return out;
  for (const [a, b, ink] of P.prop.tips || TIPS) for (const s of [-1, 1]) { const z = (r) => s * (0.016 + 0.043 * (1 - r / R)); const t = lathe([0, 0, zc], [0, 0, 1], [[z(R - b), R - b], [z(R - a), R - a]], n); out.push([ink, smooth(t, 60)], [ink, smooth(t.map(([p, q, r]) => [p, r, q]), 60)]); }
  return out;
}

export function stubs(P, M, A, F) {
  for (const [a, k] of P.stubs) { const on = (z, off) => { const s = F.ring(Math.max(z, P.front + 0.015), a); const e = 0.02; const p = F.ring(Math.max(z, P.front + 0.015), a - e); const q = F.ring(Math.max(z, P.front + 0.015), a + e); const n = unit([q[1] - p[1], -(q[0] - p[0]), 0]); return [s[0] + n[0] * off, s[1] + n[1] * off, z]; }; const z0 = P.stubZ; const path = [on(z0, -0.09), on(z0 + 0.08, -0.03), on(z0 + 0.15, 0.02), on(z0 + 0.24, 0.034), on(z0 + 0.33, 0.04)]; const r = 0.034 * k; A.pair(M.burnt, smooth(tube(path, [r, r, r, r, r * 0.95], 10, { caps: false }), 50), 'body'); const ax = unit(sub(path[4], path[3])); A.pair(M.black, smooth(lathe(path[4], ax.map((x) => -x), [[0, r * 0.95], [0.001, r * 0.8], [0.09, r * 0.78], [0.09, 0.0001]], 10), 40), 'body'); }
}

export function trim(P, M, A, W) {
  // 二十公厘機砲：套筒接在前緣，砲管伸出去
  for (const g of [P.guns.wing || []].flat()) { const z0 = W.le(g.x); const y = g.y; A.pair(M.skinPlain, smooth(lathe([g.x, y, z0 - 0.07], [0, 0, 1], [[0, 0.021], [0, 0.03], [0.02, 0.036], [0.2, 0.042]], 12), 40)); A.pair(M.gun, smooth(lathe([g.x, y, g.z], [0, 0, 1], [[0.05, 0.011], [0.0, 0.0115], [0, 0.021], [0.045, 0.021], [0.05, 0.0165], [z0 - g.z + 0.1, 0.0185]], 12), 40)); A.pair(M.black, smooth(lathe([g.x, y, g.z + 0.05], [0, 0, -1], [[0, 0.0001], [0, 0.011]], 10), 20)); }
  // 空速管在左翼
  const px = -P.pitot; const pc = W.point(P.pitot, 0.005, true); A.air(M.bare, smooth(tube([[px, pc[1] - 0.01, pc[2] + 0.06], [px, pc[1] - 0.01, pc[2] - 0.3], [px, pc[1] - 0.01, pc[2] - 0.31], [px, pc[1] - 0.01, pc[2] - 0.47]], [0.014, 0.012, 0.009, 0.008], 10), 40), 'wingL');
  // 航行燈
  const lamp = P.lights; const tip = W.point(lamp.tip, 0.3, true); A.air(M.red, smooth(lathe([-tip[0], tip[1] - 0.012, tip[2]], [0, 0.95, 0], [[0, 0.03], [0.018, 0.026], [0.03, 0.013], [0.034, 0.0001]], 10), 60), 'wingL'); A.air(M.green, smooth(lathe([tip[0], tip[1] - 0.012, tip[2]], [0, 0.95, 0], [[0, 0.03], [0.018, 0.026], [0.03, 0.013], [0.034, 0.0001]], 10), 60), 'wingR'); A.air(M.white, smooth(lathe(lamp.tail, [0, 0, 1], [[0, 0.03], [0.02, 0.026], [0.031, 0.0001]], 10), 60), 'tail');
  // 天線柱與天線
  if (!P.mast) return; const [f, t] = [P.mast.foot, P.mast.tip]; const sec = (p, c, w) => [[0, -0.5], [0.8, -0.2], [1, 0.05], [0.6, 0.3], [0, 0.5], [-0.6, 0.3], [-1, 0.05], [-0.8, -0.2]].map(([x, z]) => [p[0] + x * w, p[1], p[2] + z * c]); A.air(M.skinPlain, smooth([...grid([sec(add(f, sub(f, t), 0.08), 0.1, 0.017), sec(f, 0.095, 0.016), sec(t, 0.045, 0.009)], { wrap: true, flip: true }), ...face(sec(t, 0.045, 0.009), [0, 1, 0])], 50));
  const fin1 = P.mast.wire; const wire = range(0, 1, 6).map((k) => { const p = [0, 1, 2].map((i) => mix([0, t[1] - 0.03, t[2] + 0.015][i], fin1[i], k)); p[1] -= 0.05 * 4 * k * (1 - k); return p; }); A.air(M.gun, smooth(tube(wire, 0.0028, 4), 90)); A.air(M.bare, smooth(tube([add(fin1, [0, -0.05, 0]), add(fin1, [0, 0.008, 0])], 0.006, 6), 50), 'tail');
}

// 主輪：輪胎有胎紋溝，輪轂有減重孔。C 中心、out 朝外、R 半徑、w 半寬
function wheel(M, p, C, out, R, w) {
  const prof = [[-w * 0.55, R * 0.62], [-w * 0.9, R * 0.7], [-w, R * 0.82], [-w * 0.86, R * 0.94], [-w * 0.5, R * 0.992], [-w * 0.27, R], [-w * 0.25, R * 0.975], [-w * 0.19, R * 0.975], [-w * 0.17, R], [w * 0.17, R], [w * 0.19, R * 0.975], [w * 0.25, R * 0.975], [w * 0.27, R], [w * 0.5, R * 0.992], [w * 0.86, R * 0.94], [w, R * 0.82], [w * 0.9, R * 0.7], [w * 0.55, R * 0.62]]; p(M.rubber, lathe(C, out, prof, 36), 35);
  for (const s of [-1, 1]) { const o = out.map((x) => x * s); const u = [0, 1, 0]; const v = cross(o, u); const face0 = add(C, o, w * 0.5); p(M.hub, lathe(C, o, [[w * 0.55, R * 0.62], [w * 0.75, R * 0.6], [w * 0.5, R * 0.56]], 28), 25); const holes = range(0, 2 * PI, 8).slice(0, -1).map((a) => circle(add(add(face0, u, Math.cos(a) * R * 0.38), v, Math.sin(a) * R * 0.38), u, v, R * 0.075, 8)); p(M.hub, plate(circle(face0, u, v, R * 0.56, 28), o, 0.012, holes), 25); p(M.black, face(circle(add(C, o, w * 0.12), u, v, R * 0.56, 20), o), 10); p(M.hub, lathe(add(face0, o, -0.005), o, [[0, R * 0.2], [0.022, R * 0.17], [0.03, R * 0.08], [0.03, 0.0001]], 16), 30); }
}

export function gear(P, M, A, W, G) {
  const g = P.gear; if (g.kind === 'fixed') { spats(P, M, A, W); return; } const J = g.sleeve; const ax = g.axle; const top = [g.x, g.y, g.z]; const dir = unit(sub(ax, top)); const out = [1, 0, 0]; const L = Math.hypot(...sub(ax, top)); const at = (s, x = 0, f = 0) => add(add(add(top, dir, s), out, x), unit(cross(out, dir)), f); const parts = []; const p = (m, t, c = 38) => parts.push([m, smooth(t, c)]);
  // 緩衝支柱：上筒、鍍鉻的內筒、繞過輪胎外側的叉、輪軸、防扭臂
  const off = 0.09; const squash = (t) => t.map((q) => q.map((v) => { const o = v[0] - g.x; const m = o > 0.05 ? off : 0; return [g.x + m + (o - m) * (o > 0.05 ? 0.65 : 1), ...v.slice(1)]; })); const bend = L - g.tyre - 0.085; p(M.leg, lathe(at(-0.04, 0), dir, [[0, 0.0001], [0, 0.034], [0.06, 0.037], [J - 0.05, 0.037], [J - 0.04, 0.043], [J - 0.005, 0.043], [J, 0.03]], 14)); p(M.chrome, lathe(at(J - 0.07, 0), dir, [[0, 0.029], [bend - J + 0.05, 0.029]], 12)); p(M.leg, squash(tube([at(bend - 0.05, 0), at(bend, 0.008), at(bend + 0.07, off * 0.72), at(bend + 0.14, off), at(L - 0.03, off), at(L + 0.035, off)], [0.035, 0.035, 0.032, 0.028, 0.027, 0.022], 10))); p(M.leg, tube([at(L, -0.02), at(L, off + 0.008)], 0.024, 10));
  p(M.leg, tube([at(0, -0.055), at(0, 0.055)], 0.034, 12)); p(M.leg, tube([at(J - 0.19, -0.02), at(0.05, -0.06)], 0.016, 8)); p(M.bare, tube([at(0.05, -0.07), at(0.05, -0.045)], 0.02, 8)); for (const [a, b] of [[[J - 0.05, 0.045], [J + 0.07, 0.11]], [[J + 0.07, 0.11], [bend + 0.01, 0.04]]]) p(M.leg, plate([at(a[0], 0.045, a[1]), at(a[0], -0.005, a[1]), at(b[0], 0.005, b[1]), at(b[0], 0.035, b[1])], unit(cross(sub(at(b[0], 0, b[1]), at(a[0], 0, a[1])), out)), 0.012)); p(M.black, tube([at(0.05, 0.02, -0.04), at(J - 0.05, 0.02, -0.048), at(bend + 0.08, off * 0.8, -0.036), at(L - 0.06, off, -0.03)], 0.006, 6));
  wheel(M, p, at(L, 0), out, g.tyre, g.tyreW / 2);
  // 蓋板跟著支柱走，用三根短桿接住
  for (const [m, t] of G.legDoor) parts.push([m, t]); const lining = G.legDoor.get(M.well); const near = (s, f) => { const q = at(s, 0.02, f); let best = null; for (const t of lining) for (const v of t) { const d = Math.hypot(v[1] - q[1], v[2] - q[2]); if (!best || d < best[0]) best = [d, v]; } return best[1].slice(0, 3); };
  for (const s of [0.12, J - 0.13, bend - 0.12]) for (const f of [-0.07, 0.07]) p(M.leg, tube([at(s, 0.01), add(near(s, f), sub(at(s, 0.01), near(s, f)), 0.12)], 0.008, 6)); 
  const r = G.ang < 0 ? { min: G.ang, max: 0 } : { min: 0, max: G.ang }; A.joint('gearM', { right: { at: G.at, axis: G.axis, ...r, rate: 0.6 }, parts: M1(...parts) });
}

// 固定起落架：流線的腿罩、水滴形的輪罩，輪子露出下緣
function spats(P, M, A, W) {
  const g = P.gear; const c = g.axle; const [t0, t1] = g.leg.chord; const p = (m, t, k = 40) => A.pair(m, smooth(t, k)); const low = W.point(g.x, W.frac(g.x, g.z), false)[1] + 0.05; const foil = [[0, 0], [0.06, 0.55], [0.2, 0.95], [0.4, 1], [0.7, 0.6], [1, 0.02]]; const prof = [...foil, ...foil.slice(1, -1).reverse().map(([a, b]) => [a, -b])];
  const legs = range(0, 1, 5).map((k) => { const y = mix(low, c[1] + g.tyre * 0.5, k); const L = mix(t0, t1, ease(k)); const z = mix(g.z, c[2], k); return prof.map(([a, b]) => [mix(g.x, c[0], k) + b * L * g.leg.thick, y, z + (a - 0.35) * L]); }); p(M.under, grid(legs, { wrap: true }));
  const q = g.pant; const rows = [0, 0.02, 0.07, 0.16, 0.3, 0.45, 0.6, 0.75, 0.88, 0.96, 1].map((t) => { const k = Math.max(0.004, t < 0.35 ? Math.sin((t / 0.35) * PI * 0.5) ** 0.6 : 1 - ease((t - 0.35) / 0.65) ** 1.3); const mid = c[1] + mix(0.02, q.tail, t); return circle([0, 0, 0], [1, 0, 0], [0, 1, 0], 1, 20).map(([x, y]) => [c[0] + x * q.half * k, Math.max(mid + y * q.high * k, c[1] - g.tyre * 0.62), c[2] - q.fore + t * q.long]); }); p(M.under, grid(rows, { wrap: true }), 50); for (const [r, w] of [[rows[0], -1], [rows.at(-1), 1]]) p(M.under, face(r, [0, 0, w]));
  p(M.under, tube([add(c, [1, 0, 0], -q.half * 0.94), add(c, [1, 0, 0], q.half * 0.94)], 0.03, 10)); wheel(M, (m, t, k) => p(m, t, k), c, [1, 0, 0], g.tyre, g.tyreW / 2);
}

export function rearGear(P, M, A) {
  const g = P.tailWheel; const a = g.at; const c = g.axle; const d = unit(sub(c, a)); const L = Math.hypot(...sub(c, a)); const side = [1, 0, 0]; const parts = []; const p = (m, t, k = 38) => parts.push([m, smooth(t, k)]); const at = (s, x = 0) => add(add(a, d, s), side, x);
  p(M.leg, tube([at(-0.03), at(L - 0.13)], [0.022, 0.026], 10)); p(M.leg, tube([at(0, -0.045), at(0, 0.045)], 0.018, 10)); p(M.chrome, tube([at(L - 0.15), at(L - 0.1)], 0.017, 10)); p(M.leg, box(at(L - 0.1), [0.082, 0.03, 0.05], { ax: [side, d, cross(side, d)], bevel: 0.01 })); for (const s of [-1, 1]) p(M.leg, plate([at(L - 0.11, s * 0.036), add(at(L - 0.11, s * 0.036), cross(side, d), 0.022), add(at(L + 0.012, s * 0.036), cross(side, d), 0.014), add(at(L + 0.012, s * 0.036), cross(side, d), -0.014), add(at(L - 0.11, s * 0.036), cross(side, d), -0.022)], [s, 0, 0], 0.007)); p(M.leg, tube([at(L, -0.04), at(L, 0.04)], 0.009, 8));
  p(M.rubber, lathe(c, side, [[-0.024, g.r * 0.55], [-0.03, g.r * 0.8], [-0.02, g.r * 0.97], [0, g.r], [0.02, g.r * 0.97], [0.03, g.r * 0.8], [0.024, g.r * 0.55]], 20), 45); p(M.hub, lathe(c, side, [[-0.024, 0.0001], [-0.024, g.r * 0.55], [0.024, g.r * 0.55], [0.024, 0.0001]], 16), 30); if (g.fixed) for (const [m, t] of parts) A.air(m, t, 'tail'); else A.joint('gearT', { mid: { at: a, axis: [1, 0, 0], min: -0.98, max: 0, rate: 0.6 }, parts: M1(...parts) });
  const h = P.hook; if (!h) return; const z = (d) => Math.round((h.at[2] + d) * 1000) / 1000; const y = (z) => curve(P.bottom)(z); const q = [h.at, [0, y(z(0.34)), z(0.34)], [0, y(z(0.64)) - 0.005, z(0.64)], [0, y(z(0.7)) - 0.012, z(0.7)]]; const k = [[M.gun, smooth(tube(q, [0.016, 0.016, 0.016, 0.016], 8), 45)], [M.gun, smooth(tube([q[3], [0, q[3][1] - 0.012, z(0.75)], [0, q[3][1] + 0.012, z(0.79)], [0, q[3][1] + 0.045, z(0.775)]], [0.02, 0.019, 0.014, 0.006], 8), 45)], [M.gun, smooth(tube([[-0.04, h.at[1], h.at[2]], [0.04, h.at[1], h.at[2]]], 0.014, 8), 40)]]; A.joint('hook', { mid: { at: h.at, axis: [1, 0, 0], min: 0, max: 0.66, rate: 1.3 }, parts: M1(...k) });
}

// 俯衝轟炸機的炸彈擺架：兩根臂從機腹往前下方甩出去，把炸彈送出螺旋槳圈外
export function bombArm(P, M, A) {
  const b = P.bombArm; if (!b) return; const [, y, z] = b.at; const parts = []; for (const s of [-1, 1]) parts.push([M.leg, smooth(tube([[s * b.half, y, z], [s * b.half * 0.9, y - 0.03, z + b.long]], 0.016, 8), 40)]); parts.push([M.leg, smooth(tube([[-b.half, y, z], [b.half, y, z]], 0.02, 8), 40)], [M.leg, smooth(tube([[-b.half * 0.9, y - 0.03, z + b.long], [b.half * 0.9, y - 0.03, z + b.long]], 0.014, 8), 40)]); A.joint('bombArm', { mid: { at: b.at, axis: [1, 0, 0], min: 0, max: b.max, rate: 2 }, parts: M1(...parts) });
}

// 副油箱：原點是掛點，往下掛
export function tank(P, M) {
  const { uv } = P; const { long: L, r: R } = P.tank; const kz = L / 2.05; const c = [0, -0.065 - R, 0]; const rows = range(0, 1, 22).map((t) => { const s = t < 0.36 ? 0.5 * PI * (t / 0.36) : 0.5 * PI + 0.5 * PI * ((t - 0.36) / 0.64); return [t * L - L * 0.42, Math.max(0.0002, R * (t < 0.36 ? Math.sin(s) ** 0.62 : Math.sin(s) ** 0.85))]; }); const out = [[M.skin, smooth(lathe(c, [0, 0, 1], rows, 28, { uv: (u, s) => uv('tank', s + L * 0.42 + 0.02, 0.02 + u * 0.96) }), 60)]]; const p = (m, t, k = 38) => out.push([m, smooth(t, k)]);
  for (const s of [-1, 1]) p(M.skinPlain, plate([[s * 0.17, c[1] + 0.07, 0.75 * kz], [s * 0.42, c[1] + 0.07, 0.98 * kz], [s * 0.42, c[1] + 0.07, 1.13 * kz], [s * 0.05, c[1] + 0.07, 1.13 * kz]], [0, 1, 0], 0.008)); const col = (y, h) => [[0, -0.16], [1, -0.05], [0.9, 0.06], [0, 0.16], [-0.9, 0.06], [-1, -0.05]].map(([x, z]) => [x * 0.045 * h, y, z * h]); p(M.skinPlain, grid([col(-0.12, 1), col(0.02, 1.15)], { wrap: true }), 60); for (const z of [-0.42, 0.42]) p(M.gun, tube([[0, c[1] + R * 0.85, z], [0, 0.02, z * 0.96]], 0.012, 6)); for (const s of [-1, 1]) for (const z of [-0.36, 0.36]) p(M.gun, tube([[s * 0.1, c[1] + R * 0.85, z], [s * 0.13, 0.02, z]], 0.009, 6));
  p(M.gun, lathe([0, c[1] + R * 0.96, -0.28], [0, 1, 0], [[0, 0.035], [0.02, 0.035], [0.025, 0.0001]], 10)); return M1(...out);
}

// 座艙罩：風擋固定、中段往後滑、後段固定。框條貼著同一張曲面走
export function canopy(P, M, A) {
  const c = P.canopy; const soft = (l) => l.map((r, i) => (i > 1 && i < l.length - 1 ? [r[0], (l[i - 1][1] + 2 * r[1] + l[i + 1][1]) / 4] : r)); const [T, H, S] = [soft(c.top), c.half, c.sill].map(curve); const n = (z) => mix(2.5, 2.1, ease((z - c.front - 0.035) / 0.5));
  const P0 = (z, a, k = 0) => { const h = H(z) + k; const s = S(z); const t = T(z) + k; const e = 2 / n(z); return [h * Math.cos(a) ** e, s + (t - s) * Math.sin(a) ** e, z]; }; const nrm = (z, a) => { const e = 0.02; const u = sub(P0(z, Math.min(PI / 2, a + e)), P0(z, Math.max(0.001, a - e))); const v = sub(P0(z + e, a), P0(z - e, a)); const r = unit(cross(v, u)); return r[0] * Math.cos(a) + r[1] * Math.sin(a) < 0 ? r.map((x) => -x) : r; };
  const at = (z, a, lift, k) => add(P0(z, a, k), nrm(z, a), lift); const A9 = range(0.02, PI / 2, 9); const w = 0.024;
  const glassOf = (zs, k) => { const s = smooth(grid(zs.map((z) => A9.map((a) => at(z, a, 0, k)))), 60); return [...s, ...s.map(([a, b, d]) => [a, d, b].map((p) => [-p[0], p[1], p[2], 0, 0, -p[5], p[6], p[7]]))]; };
  // 框：path 是 [z, a] 的一串；沿路放一條方形的條
  const bar = (path, width, k) => { const q = path.map(([z, a]) => ({ p: at(z, a, 0, k), n: nrm(z, a) })); const rows = q.map((o, i) => { const d = unit(sub(q[Math.min(i + 1, q.length - 1)].p, q[Math.max(0, i - 1)].p)); const s = unit(cross(d, o.n)); return [[-1, 0.006], [1, 0.006], [1, -0.012], [-1, -0.012]].map(([x, h]) => add(add(o.p, s, (x * width) / 2), o.n, h)); }); const g = [...grid(rows, { wrap: true }), ...face(rows[0], sub(q[0].p, q[1].p)), ...face(rows.at(-1), sub(q.at(-1).p, q.at(-2).p))]; const s = smooth(g, 40); return [...s, ...s.map(([a, b, d]) => [a, d, b].map((p) => [-p[0], p[1], p[2], 0, 0, -p[5], p[6], p[7]]))]; };
  const hoop = (z, k, wd = w) => bar(range(0.0, PI / 2, 10).map((a) => [z, a]), wd, k); const rail = (z0, z1, a, k, wd = w, m = 6) => bar(range(z0, z1, m).map((z) => [z, a]), wd, k);
  const Z1 = [c.front + 0.012, ...c.screen, c.arch];
  A.air(M.glass, glassOf(Z1, 0), 'body'); for (const q of c.aft) A.air(M.glass, glassOf(q.at, 0), 'body'); A.air(M.frame, [...hoop(c.arch - 0.012, 0, 0.034), ...hoop(c.front + 0.02, 0, 0.03), ...rail(c.front + 0.015, c.arch, 0.02, 0, 0.034), ...bar(range(0, 1, 6).map((t) => [mix(c.front + 0.035, c.arch, t), mix(0.62, 0.98, t)]), 0.02, 0)], 'body'); for (const q of c.aft) { const [z0, z1] = [q.at[0], q.at.at(-1)]; A.air(M.frame, [...hoop(z0 + 0.012, 0, 0.034), ...q.hoops.flatMap((z) => hoop(z, 0)), ...rail(z0, z1, 0.02, 0, 0.034, 9), ...rail(z0, z1, 0.62, 0, 0.02, 9), ...rail(z0, z1, 1.1, 0, 0.02, 9)], 'body'); }
  // 尾端的金屬收口
  const cone = [...c.cone, c.end].map((z) => range(0, PI / 2, 9).map((a) => { const p = at(z, a, 0.003, 0); return p; })); const cs = smooth(grid(cone), 60); A.air(M.skinPlain, [...cs, ...cs.map(([a, b, d]) => [a, d, b].map((p) => [-p[0], p[1], p[2], 0, 0, -p[5], p[6], p[7]]))], 'body');
  const k = 0.019; const Zs = [c.arch + 0.012, ...c.hood.at, c.slide + 0.02]; const hood = [[M.glass, glassOf(Zs, k)], [M.frame, [...hoop(Zs[0] + 0.012, k, 0.03), ...c.hood.hoops.flatMap((z) => hoop(z, k)), ...hoop(Zs.at(-1) - 0.012, k, 0.03), ...rail(Zs[0], Zs.at(-1), 0.02, k, 0.034), ...rail(Zs[0], Zs.at(-1), 0.62, k, 0.02), ...rail(Zs[0], Zs.at(-1), 1.1, k, 0.02)]]];
  for (const s of [-1, 1]) hood[1][1].push(...smooth(box([s * (H(c.arch) - 0.035), S(c.arch) + 0.087, c.arch + 0.06], [0.05, 0.02, 0.03], { bevel: 0.005 }), 30));
  const back = Zs.at(-1); const a0 = [0, S(back), back]; A.joint('canopy', { mid: { at: a0, axis: unit([0, 0.05, 1]), min: 0, max: c.travel, rate: 0.6, slide: true }, parts: M1(...hood) });
}
