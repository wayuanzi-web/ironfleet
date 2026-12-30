// 每一種彈的數字與外形。單位公尺；s 從彈頭算起。長、徑、翼展有出處（refs.json 的 dims），翼與接縫的前後位置是推估。
// 每一型：L 長、R 半徑、cell 貼圖那一格的長與周長、make(q, C) 回傳 { paint, metal, glass }，C.body／C.fin／C.canard 是貼圖座標。
import { arc, body, fin, fins, hub, lug, nozzle, rack, rail, shoe, strip } from './shape.mjs';
import { box, smooth, tube } from '../plane/kit.mjs';

const X4 = [45, 135, 225, 315]; const N = [12, 6, 3];
const near = (q, f) => (q === 0 ? f() : []); const upto = (q, k, f) => (q <= k ? f() : []);

// ---------- 飛彈 ----------
const aim9x = { L: 3.02, R: 0.0635, kg: 84, fins: { canard: [0.24, 0.14], tail: [0.34, 0.2] }, make(q, C) {
  const { L, R } = this; const rows = [[0.052, 0.046], [0.06, 0.049], ...arc(0.075, 0.05, 0.34, R, N[q], 0.8), [L - 0.09, R], [L - 0.082, R * 0.95], [L - 0.012, R * 0.93], [L, R * 0.86]];
  const canard = { plan: [[R * 0.8, 0.63, 0.82], [0.17, 0.745, 0.82]], thick: [0.009, 0.004] }; const tail = { plan: [[R * 0.8, 2.68, 2.92], [0.225, 2.82, 2.93]], thick: [0.011, 0.005] };
  return { paint: [...body(rows, C.body, q, { caps: [true, false] }), ...fins(canard, X4, C.at('canard', 0.61, R * 0.8), q), ...fins(tail, X4, C.at('tail', 2.66, R * 0.8), q), ...near(q, () => X4.flatMap((d) => [...hub(0.75, R, 0.02, d, C.plain('grey')), ...hub(2.82, R, 0.024, d, C.plain('grey'))])), ...upto(q, 1, () => [90, 270].flatMap((d) => strip({ s0: 0.86, s1: 2.62, r: R, deg: d, wide: 0.026, high: 0.008 }, C.body, q))), ...nozzle(L, R * 0.86, 0.07, 0.028, C.plain('dark'), q)],
    metal: [...near(q, () => [...[1.02, 1.62, 2.3].flatMap((s) => shoe(s, R, 0.06, 0.044)), ...X4.flatMap((d) => fin({ plan: [[0.02, L - 0.05, L + 0.012], [0.044, L - 0.05, L + 0.008]], thick: [0.006, 0.004], deg: d }, C.plain('dark'), 1)), ...smooth(tube([[0, 0, 0.052], [0, 0, 0.03]], 0.03, 14), 40)])],
    glass: [...body([[0.001, 0.0045], [0.006, 0.0185], [0.016, 0.031], [0.032, 0.0415], [0.053, 0.0465]].filter((_, i) => !q || i % 2 === 0), C.plain('lens'), q, { caps: [true, false] })] };
}, hang: [1.02, 1.62, 2.3] };

const aim120c = { L: 3.66, R: 0.089, kg: 161, fins: { wing: [0.4, 0.17], tail: [0.32, 0.17] }, make(q, C) {
  const { L, R } = this; const rows = [[0, 0.003], [0.02, 0.009], ...arc(0.05, 0.016, 0.62, R, N[q] + 2, 0.86), [L - 0.16, R], [L - 0.03, R * 0.9], [L, R * 0.86]];
  const wing = { plan: [[R * 0.8, 1.74, 2.12], [0.24, 2.0, 2.12]], thick: [0.012, 0.005] }; const tail = { plan: [[R * 0.8, 3.24, 3.53], [0.215, 3.4, 3.545], [0.24, 3.44, 3.545]], thick: [0.014, 0.005] };
  return { paint: [...body(rows, C.body, q, { caps: [true, false] }), ...fins(wing, X4, C.at('wing', 1.72, R * 0.8), q), ...fins(tail, X4, C.at('tail', 3.23, R * 0.8), q), ...near(q, () => X4.flatMap((d) => hub(3.42, R, 0.03, d, C.plain('grey')))), ...upto(q, 1, () => strip({ s0: 0.98, s1: 3.2, r: R, deg: 180, wide: 0.04, high: 0.011 }, C.body, q)), ...near(q, () => [90, 270].flatMap((d) => strip({ s0: 0.74, s1: 0.9, r: R, deg: d, wide: 0.05, high: 0.006, ramp: 0.02 }, C.body, q))), ...nozzle(L, R * 0.86, 0.11, 0.03, C.plain('dark'), q)],
    metal: [...near(q, () => [1.3, 1.62, 2.55].flatMap((s) => shoe(s, R, 0.07, 0.052)))] };
}, hang: [1.3, 1.62, 2.55] };

const agm65 = { L: 2.49, R: 0.1525, kg: 304, fins: { wing: [1.36, 0.24], tail: [0.24, 0.24] }, make(q, C) {
  const { L, R } = this; const rows = [[0.1, 0.112], [0.112, 0.119], ...arc(0.13, 0.12, 0.42, R, N[q], 0.8), [L - 0.1, R], [L - 0.085, R * 0.94], [L, R * 0.9]];
  const wing = { plan: [[R * 0.85, 0.94, 2.24], [0.26, 1.7, 2.24], [0.355, 2.09, 2.24]], thick: [0.02, 0.007] }; const tail = { plan: [[R * 0.9, 2.275, 2.46], [0.345, 2.29, 2.46]], thick: [0.018, 0.009] };
  return { paint: [...body(rows, C.body, q, { caps: [false, false] }), ...fins(wing, X4, C.at('wing', 0.92, R * 0.85), q), ...fins(tail, X4, C.at('tail', 2.25, R * 0.85), q), ...near(q, () => [...X4.flatMap((d) => hub(2.36, R, 0.036, d, C.plain('grey'))), ...strip({ s0: 0.62, s1: 0.98, r: R, deg: 0, wide: 0.1, high: 0.012, ramp: 0.03 }, C.body, q)]), ...nozzle(L, R * 0.9, 0.12, 0.055, C.plain('dark'), q)],
    metal: [...near(q, () => [...[0.8, 1.32, 1.72].flatMap((s) => shoe(s, R + (s < 1 ? 0.01 : 0), 0.09, 0.07)), ...body([[0.1, 0.104], [0.13, 0.1], [0.13, 0.002]], C.plain('dark'), 1, { caps: [false, false] }), ...body([[0.055, 0.012], [0.062, 0.05], [0.085, 0.066], [0.13, 0.066]], C.plain('dark'), 1), ...smooth(tube([[-0.085, 0, 0.12], [0.085, 0, 0.12]], 0.02, 8), 40)])],
    glass: [...body([[0.002, 0.012], [0.01, 0.036], [0.026, 0.062], [0.05, 0.086], [0.078, 0.104], [0.108, 0.115]].filter((_, i) => !q || i % 2 === 1 || !i), C.plain('lens'), q, { caps: [true, false] })] };
}, hang: [0.8, 1.32, 1.72] };

const agm84 = { L: 3.85, R: 0.1715, kg: 540, fins: { wing: [0.86, 0.32], tail: [0.4, 0.22] }, make(q, C) {
  const { L, R } = this; const rows = [[0, 0.006], [0.012, 0.022], ...arc(0.03, 0.035, 0.56, R, N[q] + 2, 0.86), [L - 0.42, R], [L - 0.2, R * 0.93], [L, R * 0.72]];
  const wing = { plan: [[R * 0.85, 1.76, 2.58], [0.457, 2.2, 2.58]], thick: [0.022, 0.009] }; const tail = { plan: [[R * 0.8, 3.27, 3.62], [0.35, 3.45, 3.64]], thick: [0.02, 0.008] };
  const scoop = () => { const y = -R - 0.012; return [...smooth(box([0, y - 0.006, 2.4], [0.2, 0.05, 0.34], { bevel: 0.016 }), 24), ...smooth(box([0, y - 0.004, 2.62], [0.15, 0.036, 0.2], { bevel: 0.014 }), 24)].map((t) => t.map((p) => { const [u, v] = C.body(p[2], 0.5 + p[0] * 0.9); return [p[0], p[1], p[2], u, v, ...p.slice(5)]; })); };
  return { paint: [...body(rows, C.body, q, { caps: [true, false] }), ...fins(wing, X4, C.at('wing', 1.74, R * 0.85), q), ...fins(tail, X4, C.at('tail', 3.25, R * 0.8), q), ...upto(q, 1, scoop), ...near(q, () => [...X4.flatMap((d) => hub(3.47, R * 0.99, 0.036, d, C.plain('grey'))), ...[1, -1].flatMap((k) => strip({ s0: 1.1, s1: 1.7, r: R, deg: 180 + k * 24, wide: 0.05, high: 0.007 }, C.body, q)), ...strip({ s0: 1.5, s1: 1.78, r: R, deg: 0, wide: 0.09, high: 0.012, ramp: 0.02 }, C.body, q)]), ...nozzle(L, R * 0.72, 0.16, 0.07, C.plain('dark'), q)],
    metal: [...near(q, () => [...lug(1.52, R, { size: 0.03 }), ...lug(2.282, R, { size: 0.03 }), ...smooth(box([0, -R - 0.02, 2.226], [0.16, 0.032, 0.01]), 20)])] };
}, hang: [1.52, 2.282] };

// ---------- 炸彈 ----------
// 低阻炸彈的彈體，照全長與徑縮放：nose 引信、最粗的一段、往後收
const iron = (len, R, q, tail) => [[0, R * 0.09], [len * 0.012, R * 0.17], [len * 0.034, R * 0.2], ...arc(len * 0.036, R * 0.25, len * 0.42, R, N[q] + 2, 0.74), [len * 0.62, R], [len * 0.74, R * 0.965], [len * 0.88, R * 0.86], [len, tail]];
const bomb = { L: 3.0, R: 0.178, kg: 447, fins: { tail: [0.86, 0.26] }, make(q, C) {
  const { L, R } = this; const B = 1.86; const plan = [[0.06, 2.02, 2.96], [0.1, 2.12, 2.965], [0.245, 2.58, 2.985]];
  return { paint: [...body([...iron(B, R, q, R * 0.74), [B + 0.004, R * 0.8], [B + 0.05, R * 0.8], [2.4, R * 0.55], [L, R * 0.3]], C.body, q), ...fins({ plan, thick: [0.012, 0.005] }, X4, C.at('tail', 2.0, 0.06), q)], metal: near(q, () => [...lug(0.86, R), ...lug(1.216, R), ...X4.flatMap((d) => hub(1.89, R * 0.8, 0.012, d + 45, C.plain('dark'), 0.004)), ...smooth(tube([[0, 0, 0.004], [0, 0, -0.012]], 0.012, 8), 40)]) };
}, hang: [0.86, 1.216] };
// 衛星導引炸彈：同一種彈體加彈身條翼與導引尾段。band 是條翼 [起, 止, 高]
const jdam = ({ L, R, kg, B, span, band, lugs, fin: F }) => ({ L, R, kg, fins: { tail: [F[1] - F[0] + 0.04, span / 2 - R * 0.2] }, hang: lugs, make(q, C) {
  const plan = [[R * 0.3, F[0], F[1]], [R * 0.62, F[0] + 0.02, F[1]], [span / 2, F[0] + (F[1] - F[0]) * 0.42, F[1] - 0.012]]; const [b0, b1, bh] = band; const mid = b0 > B * 0.25; const at = (s) => { const rows = iron(B, R, 0, R * 0.8); let i = 1; while (i < rows.length - 1 && rows[i][0] < s) i++; const [a, b] = [rows[i - 1], rows[i]]; return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]); };
  const strake = { plan: [[Math.min(at(b0 + 0.05), at(b1)) - 0.012, b0, b1], [Math.max(at(b0 + 0.05), at((b0 + b1) / 2)) + bh, b0 + bh * (mid ? 1.6 : 2.2), b1 - bh * 0.5]], thick: [0.012, 0.008] };
  const belts = (mid ? [b0 + 0.09, b1 - 0.09] : [b0 + 0.05, b1 - 0.03]).flatMap((s) => body([[s - 0.022, at(s - 0.022) + 0.001], [s - 0.02, at(s - 0.02) + 0.006], [s + 0.02, at(s + 0.02) + 0.006], [s + 0.022, at(s + 0.022) + 0.001]], C.body, q, { caps: [false, false] }));
  return { paint: [...body([...iron(B, R, q, R * 0.82), [B + 0.004, R * 0.9], [B + 0.09, R * 0.9], [L - (L - B) * 0.45, R * 0.72], [L - 0.05, R * 0.58], [L, R * 0.52]], C.body, q), ...fins({ plan, thick: [0.02, 0.008] }, X4, C.at('tail', F[0] - 0.02, R * 0.3), q), ...fins(strake, X4, C.plain('grey'), q), ...upto(q, 1, () => belts), ...near(q, () => [...X4.flatMap((d) => hub((F[0] + F[1]) / 2 + 0.03, R * 0.66, R * 0.16, d, C.plain('grey'))), ...strip({ s0: B - 0.2, s1: B + 0.16, r: R * 0.9, deg: 0, wide: 0.07, high: 0.026, ramp: 0.04 }, C.body, q), ...body([[L - 0.002, R * 0.4], [L + 0.004, R * 0.38]], C.plain('dark'), 1)])],
    metal: near(q, () => [...lugs.flatMap((s) => lug(s, R)), ...smooth(tube([[0, R * 0.9 + 0.03, B + 0.02], [0, R * 0.9 + 0.055, B - 0.03]], 0.014, 8), 40)]) };
} });
const gbu32 = jdam({ L: 3.035, R: 0.178, kg: 460, B: 1.86, span: 0.498, band: [0.62, 1.5, 0.045], lugs: [0.86, 1.216], fin: [2.5, 2.96] });
const gbu31 = jdam({ L: 3.88, R: 0.2285, kg: 925, B: 2.5, span: 0.635, band: [0.86, 2.02, 0.05], lugs: [1.06, 1.822], fin: [3.26, 3.79] });
const gbu38 = jdam({ L: 2.353, R: 0.1365, kg: 268, B: 1.52, span: 0.432, band: [0.14, 0.52, 0.045], lugs: [0.64, 0.996], fin: [1.9, 2.29] });

// ---------- 滑翔武器：方形彈體，翼平常疊在背上，射出去才張開 ----------
const glide = (open) => ({ L: 4.1, R: 0.17, kg: 483, share: open ? 'agm154' : null, fins: { wing: [1.24, 0.24], tail: [0.34, 0.3] }, hang: [1.5, 2.262], make(q, C) {
  const { L } = this; const w = 0.165; const rows = [[0, 0.03, 0.012, 0.05, 3], [0.03, 0.055, 0.035, 0.075, 3.4], [0.22, 0.105, 0.085, 0.12, 4], [0.5, 0.146, 0.135, 0.158, 5], [0.86, w, 0.165, 0.175, 6], [3.1, w, 0.165, 0.175, 6], [3.55, 0.15, 0.15, 0.135, 5], [3.95, 0.12, 0.12, 0.1, 4], [L, 0.1, 0.1, 0.085, 4]].filter((_, i) => q < 2 || ![1, 3, 6].includes(i));
  const X = { plan: [[0.08, 3.68, 3.98], [0.36, 3.84, 4.0]], thick: [0.02, 0.008] }; const cell = C.at('wing', 0, 0); const wing = (k) => { const long = 1.2; const y = 0.183 + (open ? 0.006 : 0); const pts = (t, r) => { const c = 0.19 - 0.045 * t; return [[-0.5, 0], [-0.18, 0.5], [0.25, 0.4], [0.5, 0], [0.25, -0.3], [-0.18, -0.35]].map(([a, h]) => { const e = a * c; const d = t * long; const p = open ? [k * (0.1 + d), y + h * r, 1.86 + e + d * 0.1] : [k * (0.092 - 0.004 * t) + e * 0.82 * k, y + h * r, 1.8 + d]; return [...p, ...cell(d + 0.02, a * c + 0.12), 0, 0, 0]; }); }; const R = [0, 0.5, 1].map((t) => pts(t, 0.022 - 0.008 * t)); const tris = []; for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) { const [a, b, c, d] = [R[i][j], R[i][(j + 1) % 6], R[i + 1][(j + 1) % 6], R[i + 1][j]]; tris.push([a, b, c], [a, c, d]); } for (const [r, m] of [[R[0], 1], [R[2], -1]]) for (let j = 1; j < 5; j++) tris.push(m > 0 ? [r[0], r[j + 1], r[j]] : [r[0], r[j], r[j + 1]]); return tris; };
  const wings = [1, -1].flatMap((k) => { const t = wing(k); const v = t.reduce((n, [a, b, c]) => n + (a[0] - k * 0.6) * ((b[1] - 0.18) * (c[2] - 2.2) - (b[2] - 2.2) * (c[1] - 0.18)) + (a[1] - 0.18) * ((b[2] - 2.2) * (c[0] - k * 0.6) - (b[0] - k * 0.6) * (c[2] - 2.2)) + (a[2] - 2.2) * ((b[0] - k * 0.6) * (c[1] - 0.18) - (b[1] - 0.18) * (c[0] - k * 0.6)), 0); return smooth(v > 0 ? t : t.map(([a, b, c]) => [a, c, b]), 30); });
  return { paint: [...body(rows, C.body, q, { sides: [40, 20, 12][q], crease: 26 }), ...wings, ...fins(X, [38, 142, 218, 322], C.at('tail', 3.66, 0.06), q), ...fins({ ...X, plan: [[0.08, 3.62, 3.86], [0.34, 3.74, 3.88]] }, [90, 270], C.at('tail', 3.6, 0.06), q), ...upto(q, 1, () => smooth(box([0, 0.178, 1.86], [0.24, 0.03, 0.2], { bevel: 0.008 }), 24).map((t) => t.map((p) => [...p.slice(0, 3), ...C.plain('grey')(p[2], 0.5), ...p.slice(5)]))), ...near(q, () => body([[L - 0.002, 0.05], [L + 0.004, 0.046]], C.plain('dark'), 1))],
    metal: near(q, () => [...lug(1.5, 0.166, { size: 0.03 }), ...lug(2.262, 0.166, { size: 0.03 })]) };
} });

export const WEAPONS = { aim9x, aim120c, agm65, agm84, bomb, gbu32, gbu31, gbu38, agm154: glide(false), 'agm154-open': glide(true) };
// ---------- 掛架：座標以掛點為原點（不是彈頭），spots 就是每一枚要擺的位置 ----------
const side = (x, y) => [[-x, y], [x, y]];
export const RACKS = {
  'rail-aim9': { fit: 'aim9x', spots: [[0, 0]], make: (q, C) => rail({ r: 0.0635, long: 2.5, at: 0.15 }, C.plain('rack'), q) },
  'rail-aim120': { fit: 'aim120c', spots: [[0, 0]], make: (q, C) => rail({ r: 0.089, long: 2.5, at: 0.05 }, C.plain('rack'), q) },
  'rail-agm65': { fit: 'agm65', spots: [[0, 0]], make: (q, C) => rail({ r: 0.1525, long: 1.9, at: 0.05, half: 0.06 }, C.plain('rack'), q) },
  'rack-agm84-2': { fit: 'agm84', spots: side(0.34, -0.1), r: 0.1715 }, 'rack-agm65-2': { fit: 'agm65', spots: side(0.28, -0.1), r: 0.1525 }, 'rack-agm65-3': { fit: 'agm65', spots: [...side(0.28, -0.1), [0, -0.65]], r: 0.1525 }, 'rack-bomb-2': { fit: 'bomb gbu32 gbu38', spots: side(0.23, -0.1), r: 0.178 }, 'rack-bomb-4': { fit: 'bomb gbu32', spots: [...side(0.23, -0.1), ...side(0.23, -0.6)], r: 0.178 },
};
for (const x of Object.values(RACKS)) x.make ||= (q, C) => rack(x, C.plain('rack'), q);
