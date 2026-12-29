// F/A-18E 的起落架、艙門與輪艙、尾鉤、掛架、副油箱。艙門就是從蒙皮上割下來的那一塊，關起來剛好接上。
import { Part, add, cross, len, mix, range, spinAbout, sub, unit } from './fa18e-kit.mjs';
import { INNER, PIVOT, WHEEL, belly, pod, sAt, uv } from './fa18e-form.mjs';

// ---------- 割蒙皮：方塊裡、朝外那一側的面割下來（貼圖座標照內插），回傳割下來的 ----------
export function carve(P, mat, lo, hi) {
  const src = P.of(mat); const out = new Part(); const keep = { p: [], uv: [] }; const push = (s, poly) => { for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) { s.p.push(...v.slice(0, 3)); s.uv.push(...v.slice(3)); } };
  const planes = [0, 1, 2].flatMap((k) => [[k, 1, lo[k]], [k, -1, hi[k]]]);
  for (let i = 0; i < src.p.length / 9; i++) {
    let poly = [0, 1, 2].map((k) => [...src.p.slice(i * 9 + k * 3, i * 9 + k * 3 + 3), ...src.uv.slice(i * 6 + k * 2, i * 6 + k * 2 + 2)]);
    if (planes.some(([k, s, v]) => poly.every((q) => (q[k] - v) * s <= 1e-6))) { push(keep, poly); continue; }
    for (const [k, s, v] of planes) {
      const inn = []; const ex = []; poly.forEach((a, j) => { const b = poly[(j + 1) % poly.length]; const da = (a[k] - v) * s; const db = (b[k] - v) * s; (da >= -1e-7 ? inn : ex).push(a); if (da >= -1e-7 !== db >= -1e-7) { const m = mix(a, b, da / (da - db)); inn.push(m); ex.push(m); } });
      if (ex.length > 2) push(keep, ex); poly = inn; if (poly.length < 3) break;
    } if (poly.length > 2) { const s = out.of(mat); push(s, poly); }
  }
  src.p = keep.p; src.uv = keep.uv; return out;
}
// 割下來的蒙皮 → 有厚度的艙門：裡面一層往內縮、四周封邊、加強肋。inn 是裡面的方向（大概）
export function door(cut, mat, thick, c0) {
  const D = new Part(); D.take(cut); const s = cut.of(mat); const key = (p) => p.map((x) => Math.round(x * 5000)).join(); const N = new Map(); const T = [];
  for (let i = 0; i < s.p.length / 9; i++) { const v = [0, 1, 2].map((k) => s.p.slice(i * 9 + k * 3, i * 9 + k * 3 + 3)); const n = cross(sub(v[1], v[0]), sub(v[2], v[0])); if (len(n) < 1e-9) continue; T.push(v); for (const p of v) N.set(key(p), add(N.get(key(p)) || [0, 0, 0], n)); }
  const inn = (p) => add(p, unit(N.get(key(p))), -thick); const E = new Map(); for (const v of T) { D.tri('white', inn(v[0]), inn(v[2]), inn(v[1])); v.forEach((a, i) => { const b = v[(i + 1) % 3]; const k = `${key(b)}|${key(a)}`; if (E.has(k)) E.delete(k); else E.set(`${key(a)}|${key(b)}`, [a, b]); }); }
  for (const [a, b] of E.values()) D.quad('white', a, inn(a), inn(b), b); void c0; return D;
}
// ---------- 割開與艙門 ----------
export const NOSEBAY = { front: { lo: [0, -1.2, -5.42], hi: [0.27, -0.4, -4.02] }, aft: { lo: [-0.2, -1.2, -4.0], hi: [0.2, -0.4, -3.46] } };
export const MAINBAY = { aft: { lo: [0.7, -1.5, 2.76], hi: [1.6, -0.86, 3.6] }, fore: { lo: [0.92, -1.5, 1.98], hi: [1.6, -1, 2.74] } };
export const MAIN = { at: PIVOT.gearMR, wheel: [WHEEL.main.x, -2.1 + WHEEL.main.r, WHEEL.main.z] };
export const swing = (Q, at, axis, a) => new Part().take(Q, (p) => spinAbout(p, at, axis, a));
export function bays(skins, joints) { // skins：會被割到的零件；joints：{ gearN, gearMR, gearML } 的 [軸, 收起角度]
  const out = {}; const cut = (b) => { const A = new Part(); for (const s of skins) A.take(carve(s, 'skin', b.lo, b.hi)); return A; }; const flip = (b) => ({ lo: [-b.hi[0], b.lo[1], b.lo[2]], hi: [-b.lo[0], b.hi[1], b.hi[2]] });
  for (const [k, sd] of [['R', 1], ['L', -1]]) {
    const f = (b) => (sd > 0 ? b : flip(b)); const at = (p) => [p[0] * sd, p[1], p[2]];
    const n = door(cut(f(NOSEBAY.front)), 'skin', 0.022); for (const z of [-5.1, -4.72, -4.34]) n.box('white', [sd * 0.13, belly(z, 0.13) + 0.032, z], [0.18, 0.03, 0.03], [0, 0, sd * 0.13]); n.box('steel', [sd * 0.262, -0.6, -4.9], [0.03, 0.03, 0.08]).box('steel', [sd * 0.262, -0.6, -4.4], [0.03, 0.03, 0.08]); out[`doorN${k}`] = swing(n, at(PIVOT.doorNR), [0, 0, 1], sd * 1.5);
    const m = door(cut(f(MAINBAY.aft)), 'skin', 0.028); for (const z of [2.95, 3.2, 3.45]) for (const x of [0.8, 0.92, 1.04]) m.box('white', [sd * x, belly(Math.max(z, 3.001), x) + 0.05, z], [0.13, 0.035, 0.035]); out[`doorM${k}`] = swing(m, at(PIVOT.doorMR), [0, 0, 1], sd * 1.45);
    const g = door(cut(f(MAINBAY.fore)), 'skin', 0.025); const [ax, a] = joints[`gearM${k}`]; out[`gearM${k}`] = swing(g, at(MAIN.at), ax, -a); // 裝在支柱上的小門：收起來剛好蓋住前半
  }
  const g = door(cut(NOSEBAY.aft), 'skin', 0.022); out.gearN = swing(g, PIVOT.gearN, joints.gearN[0], -joints.gearN[1]); return out;
}
// 輪艙裡面：牆、隔框、管線、收放筒。開口朝下的盒子，面朝裡
const skinY = (x, z) => belly(z > -3 ? Math.max(z, 3.001) : z, Math.abs(x)) + 0.04;
function bay(P, lo, hi, ribs) {
  const [a, , c] = lo; const [d, e, f] = hi; const q = (...v) => P.quad('white', ...v); const n = 6; const zs = range(c, f, n); const xs = range(a, d, 4);
  q([a, e, c], [d, e, c], [d, e, f], [a, e, f]); for (let i = 0; i < n; i++) { const [z, w] = [zs[i], zs[i + 1]]; q([a, skinY(a, z), z], [a, e, z], [a, e, w], [a, skinY(a, w), w]); q([d, skinY(d, w), w], [d, e, w], [d, e, z], [d, skinY(d, z), z]); }
  for (let i = 0; i < 4; i++) { const [x, y] = [xs[i], xs[i + 1]]; q([y, skinY(y, c), c], [y, e, c], [x, e, c], [x, skinY(x, c), c]); q([x, skinY(x, f), f], [x, e, f], [y, e, f], [y, skinY(y, f), f]); }
  for (const z of ribs) { P.box('white', [(a + d) / 2, e - 0.02, z], [d - a, 0.05, 0.03]); for (const x of [a + 0.015, d - 0.015]) { const y = skinY(x, z); P.box('white', [x, (y + e) / 2, z], [0.035, e - y, 0.03]); } }
  P.tube('steel', [[a + 0.05, e - 0.05, c + 0.03], [a + 0.05, e - 0.05, f - 0.03]], 0.012, { seg: 6 }).tube('dark', [[d - 0.06, e - 0.045, c + 0.03], [d - 0.06, e - 0.045, f - 0.03]], 0.016, { seg: 6 }).tube('red', [[a + 0.09, e - 0.05, c + 0.03], [a + 0.09, e - 0.05, f - 0.03]], 0.007, { seg: 5 });
}
export function wells() { const P = new Part(); bay(P, [-0.272, 0, -5.43], [0.272, -0.09, -4.52], [-5.2, -4.95, -4.7]); bay(P, [-0.24, 0, -4.52], [0.24, -0.38, -3.44], [-4.4, -4.15, -3.85]); for (const s of [1, -1]) { const Q = new Part(); bay(Q, [0.68, 0, 1.96], [1.24, -0.8, 2.75], [2.2, 2.5]); bay(Q, [0.6, 0, 2.75], [1.26, -0.3, 3.63], [2.98, 3.2, 3.42]); if (s > 0) P.take(Q); else P.mirror(Q); } return P; }

// ---------- 輪子 ----------
function wheel(P, c, axle, r, w) {
  const h = w / 2; const t = [[-h * 0.72, r * 0.6], [-h * 0.95, r * 0.7], [-h, r * 0.84], [-h * 0.86, r * 0.95], [-h * 0.6, r * 0.99]]; for (const x of [-0.42, -0.14, 0.14, 0.42]) t.push([h * (x - 0.045), r], [h * (x - 0.035), r * 0.972], [h * (x + 0.035), r * 0.972], [h * (x + 0.045), r]); t.push([h * 0.6, r * 0.99], [h * 0.86, r * 0.95], [h, r * 0.84], [h * 0.95, r * 0.7], [h * 0.72, r * 0.6]);
  P.spin('tire', c, axle, t, { seg: 40 }); P.spin('white', c, axle, [[-h * 0.75, 0.001], [-h * 0.75, r * 0.16], [-h * 0.4, r * 0.2], [-h * 0.45, r * 0.5], [-h * 0.8, r * 0.57], [-h * 0.72, r * 0.61]], { seg: 28 }); P.spin('white', c, axle, [[h * 0.72, r * 0.61], [h * 0.8, r * 0.57], [h * 0.45, r * 0.5], [h * 0.4, r * 0.2], [h * 0.75, r * 0.16], [h * 0.75, 0.001]], { seg: 28 });
  const d = unit(axle); const u = unit(cross([0, 0, 1], d)); const v = cross(d, u); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; const o = add(add(c, u, Math.cos(a) * r * 0.35), v, Math.sin(a) * r * 0.35); for (const s of [1, -1]) P.rod('dark', add(o, d, s * h * 0.36), add(o, d, s * h * 0.445), r * 0.075, 8); }
}
// ---------- 前起落架 ----------
export function noseGear() {
  const P = new Part(); const z = WHEEL.nose.z; const r = WHEEL.nose.r; const y = -2.1 + r;
  P.rod('strut', [-0.2, -0.6, z], [0.2, -0.6, z], 0.05, 12); P.tube('strut', [[0, -0.54, z], [0, -0.66, z], [0, -1.28, z], [0, -1.32, z]], [0.07, 0.082, 0.078, 0.07], { seg: 18 }); P.rod('chrome', [0, -1.3, z], [0, -1.72, z], 0.05, 16); P.tube('strut', [[0, -1.68, z], [0, y - 0.05, z]], 0.066, { seg: 14 }); P.rod('steel', [-0.245, y, z], [0.245, y, z], 0.032, 12);
  for (const s of [1, -1]) wheel(P, [s * 0.158, y, z], [1, 0, 0], r, 0.165);
  P.box('strut', [0, -1.36, z + 0.095], [0.1, 0.05, 0.08]); P.box('strut', [0, -1.66, z + 0.095], [0.1, 0.05, 0.08]); P.box('strut', [0, -1.44, z + 0.16], [0.075, 0.2, 0.03], [-0.55, 0, 0]).box('strut', [0, -1.59, z + 0.16], [0.075, 0.2, 0.03], [0.55, 0, 0]).rod('steel', [-0.055, -1.515, z + 0.205], [0.055, -1.515, z + 0.205], 0.016, 8); // 剪刀臂
  P.box('strut', [0, y + 0.13, z - 0.075], [0.15, 0.11, 0.09]); P.rod('steel', [-0.09, y + 0.13, z - 0.11], [0.09, y + 0.13, z - 0.11], 0.028, 10); // 彈射桿：收著，從輪軸前面往前上方翹起來，頭是 T 形
  { const Y = y + 0.13; P.tube('strut', [[0, Y, z - 0.11], [0, Y + 0.12, z - 0.17], [0, Y + 0.42, z - 0.28], [0, Y + 0.56, z - 0.33]], [0.034, 0.042, 0.036, 0.03], { seg: 10 }); for (const q of [1, -1]) P.rod('strut', [q * 0.07, Y, z - 0.11], [q * 0.012, Y + 0.3, z - 0.24], 0.02, 8); P.rod('steel', [-0.12, Y + 0.56, z - 0.33], [0.12, Y + 0.56, z - 0.33], 0.026, 10); P.box('strut', [0, Y + 0.565, z - 0.335], [0.1, 0.08, 0.07], [0.4, 0, 0]); P.rod('chrome', [0, Y + 0.33, z - 0.245], [0, Y + 0.5, z - 0.07], 0.016, 8); }
  P.tube('strut', [[0, -1.02, z - 0.05], [0, -0.64, z - 0.27]], 0.028, { seg: 8 }); P.box('strut', [0, -1.03, z - 0.05], [0.1, 0.07, 0.08]); P.rod('steel', [-0.15, -0.635, z - 0.27], [0.15, -0.635, z - 0.27], 0.02, 8); for (const s of [1, -1]) { P.rod('strut', [s * 0.15, -0.6, z], [s * 0.03, -1.05, z], 0.022, 8); P.rod('strut', [s * 0.09, -1.16, z - 0.03], [s * 0.09, -1.36, z - 0.03], 0.03, 10); P.box('strut', [s * 0.07, -1.25, z - 0.01], [0.05, 0.1, 0.07]); } // 轉向作動筒
  P.box('dark', [0.0, -0.9, z - 0.1], [0.075, 0.17, 0.06]); for (const [k, m] of [['navR', 0.05], ['navW', 0], ['navG', -0.05]]) P.rod(k, [0.0, -0.9 + m, z - 0.128], [0.0, -0.9 + m, z - 0.137], 0.018, 10); P.spin('dark', [0.115, -1.0, z - 0.08], [0, 0, -1], [[0, 0.02], [0.03, 0.055], [0.06, 0.062], [0.062, 0.055]], { seg: 16 }); P.rod('lens', [0.115, -1.0, z - 0.135], [0.115, -1.0, z - 0.141], 0.055, 16); P.box('strut', [0.085, -1.0, z - 0.065], [0.07, 0.03, 0.04]); // 進場燈、滑行燈
  P.tube('dark', [[0.075, -0.75, z + 0.05], [0.09, -1.1, z + 0.075], [0.08, -1.32, z + 0.06], [0.06, -1.66, z + 0.055]], 0.009, { seg: 6 }).tube('steel', [[-0.07, -0.75, z + 0.055], [-0.082, -1.27, z + 0.05]], 0.007, { seg: 6 }); for (const h of [-0.85, -1.1, -1.24]) P.tube('steel', range(0, 2 * Math.PI, 14).map((a) => [Math.sin(a) * 0.083, h, z + Math.cos(a) * 0.083]), 0.007, { seg: 5, cap: false }); return P;
}
// ---------- 主起落架：支柱往下、拖曳臂往後、避震器在後面 ----------
export function mainGear() {
  const P = new Part(); const A = MAIN.at; const W = MAIN.wheel; const E = [1.375, -1.6, 2.13]; const X = [1.4, W[1], W[2]]; const M = mix(A, E, 0.52);
  P.rod('strut', add(A, [-0.18, 0.03, 0]), add(A, [0.1, -0.01, 0]), 0.075, 14); P.tube('strut', [add(A, [0, 0.03, 0]), mix(A, E, 0.12), mix(A, E, 0.55), mix(A, E, 0.95), E], [0.07, 0.085, 0.075, 0.07, 0.06], { seg: 16 }); P.rod('strut', add(E, [-0.075, 0, 0]), add(E, [0.075, 0, 0]), 0.072, 14); P.tube('strut', [E, mix(E, X, 0.5), X], [0.06, 0.056, 0.066], { seg: 14 }); P.rod('steel', add(X, [-0.06, 0, 0]), add(X, [0.3, 0, 0]), 0.042, 14); wheel(P, W, [1, 0, 0], WHEEL.main.r, 0.27);
  P.rod('dark', [1.425, W[1], W[2]], [1.47, W[1], W[2]], 0.17, 26); P.rod('steel', [1.42, W[1], W[2]], [1.445, W[1], W[2]], 0.12, 20); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; P.rod('steel', [1.395, W[1] + Math.cos(a) * 0.11, W[2] + Math.sin(a) * 0.11], [1.43, W[1] + Math.cos(a) * 0.11, W[2] + Math.sin(a) * 0.11], 0.022, 8); }
  const S0 = add(M, [0, 0, 0.12]); const S1 = [1.4, -1.67, 2.37]; P.box('strut', add(M, [0, 0, 0.08]), [0.07, 0.1, 0.1]); P.rod('strut', S0, mix(S0, S1, 0.58), 0.05, 14); P.rod('chrome', mix(S0, S1, 0.55), S1, 0.032, 12); P.rod('steel', add(S0, [-0.05, 0, 0]), add(S0, [0.05, 0, 0]), 0.025, 8); // 避震器
  P.rod('strut', mix(A, E, 0.42), [0.97, -0.84, 2.13], 0.032, 10); P.box('strut', add(mix(A, E, 0.42), [-0.05, 0.02, 0]), [0.1, 0.09, 0.07]); P.rod('steel', [0.97, -0.84, 2.07], [0.97, -0.84, 2.19], 0.028, 8); P.rod('strut', mix(A, E, 0.3), [1.28, -0.88, 2.4], 0.022, 8);
  P.tube('dark', [add(A, [0.05, -0.08, 0.07]), add(M, [0.06, 0, 0.07]), add(E, [0.02, 0.06, 0.08]), [1.38, -1.68, 2.3]], 0.01, { seg: 6 }).tube('steel', [add(A, [0.0, -0.08, -0.08]), add(M, [0.02, 0, -0.08]), add(E, [0, 0.03, -0.075])], 0.008, { seg: 6 }); for (const t of [0.25, 0.5, 0.75]) { const c = mix(A, E, t); P.tube('steel', range(0, 2 * Math.PI, 14).map((a) => add(c, [Math.sin(a) * 0.088, 0, Math.cos(a) * 0.088])), 0.007, { seg: 5, cap: false }); } return P;
}
// ---------- 尾鉤 ----------
export function hook() { const P = new Part(); const A = PIVOT.hook; const E = [0, -0.98, 6.05]; P.rod('strut', add(A, [-0.1, 0, 0]), add(A, [0.1, 0, 0]), 0.05, 12); const n = 12; for (let i = 0; i < n; i++) P.tube(i % 2 ? 'dark' : 'white', [mix(A, E, i / n), mix(A, E, (i + 1) / n)], 0.034, { seg: 10 }); P.tube('steel', [add(E, [0, 0, -0.03]), add(E, [0, -0.01, 0.06]), add(E, [0, -0.06, 0.13]), add(E, [0, -0.1, 0.1])], [0.04, 0.055, 0.045, 0.025], { seg: 10 }); P.box('steel', add(E, [0, -0.02, 0.06]), [0.13, 0.05, 0.11]); return P; }
// 尾鉤座、掛點與中線油箱：固定在機身上
export function belly1(T, P) {
  const [, hy, hz] = PIVOT.hook; const y0 = belly(hz, 0.05); for (const s of [1, -1]) P.box('grey', [s * 0.12, (y0 + hy) / 2, hz], [0.05, y0 - hy + 0.16, 0.22]); const y1 = belly(5.8, 0.03); T.box('grey', [0, (y1 - 0.94) / 2, 5.8], [0.09, y1 + 0.94 + 0.04, 0.16]);
  // 中線掛架與副油箱
  const t = [[-3.04, 0.004], [-3, 0.045], [-2.85, 0.12], [-2.55, 0.215], [-2.1, 0.305], [-1.6, 0.36], [-1.1, 0.38], [0.6, 0.38], [1.2, 0.35], [1.8, 0.27], [2.3, 0.15], [2.6, 0.045], [2.66, 0.006]]; const y = -1.3; const seg = 32; P.loft('skin', t.map(([z, r]) => range(0, 2 * Math.PI, seg).slice(0, seg).map((a) => [Math.sin(a) * r, y + Math.cos(a) * r, z])), { uv: (i, j) => uv('tank', t[i][0], ((j <= seg / 2 ? j : seg - j) / (seg / 2)) * Math.PI * Math.max(t[i][1], 0.02)) });
  for (const a of [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) { const d = [Math.sin(a), Math.cos(a), 0]; const n = [d[1], -d[0], 0]; P.plate('grey', [[1.75, 0.2], [2.2, 0.36], [2.5, 0.36], [2.45, 0.08]].map(([z, r]) => add([0, y, z], d, r)).map((p) => add(p, n, -0.006)), n, 0.012); }
  pylon(P, 0, -1.85, 1.35, (z) => belly(z, 0) + 0.02, -0.94, 0.075, 0.2); P.rod('dark', [0, -0.925, -0.6], [0, -0.925, -0.52], 0.03, 10); for (const z of [-0.75, 0.65]) P.box('steel', [0, -0.94, z], [0.16, 0.05, 0.06]);
}
// 掛架：上緣貼著翼面，前後修尖
export function pylon(P, x, z0, z1, top, bottom, half, rake = 0.4) { const rows = [[0, 0.004], [0.04, 0.45], [0.14, 0.85], [0.3, 1], [0.72, 1], [0.9, 0.6], [1, 0.05]]; const up = rows.map(([t, w]) => { const z = mix(z0, z1, t); return [w * half, top(z), z]; }); const dn = rows.map(([t, w]) => { const z = mix(z0 + rake, z1 - rake * 0.25, t); return [w * half, bottom, z]; }); const side = (s) => { for (let i = 0; i + 1 < rows.length; i++) { const f = (q) => [x + s * q[0], q[1], q[2]]; const v = [up[i], up[i + 1], dn[i + 1], dn[i]]; const U = v.map((q) => uv('pylon', q[2] - z0, (up[3][1] + 0.05 - q[1]) + (s > 0 ? 0 : 0.0))); if (s > 0) P.quad('skin', ...v.map(f), U); else P.quad('skin', ...[3, 2, 1, 0].map((k) => f(v[k])), [3, 2, 1, 0].map((k) => U[k])); } }; side(1); side(-1);
  for (let i = 0; i + 1 < rows.length; i++) { const [a, b] = [dn[i], dn[i + 1]]; P.quad('grey', [x - a[0], a[1], a[2]], [x + a[0], a[1], a[2]], [x + b[0], b[1], b[2]], [x - b[0], b[1], b[2]]); } }
export const PYLONS = [2.24, 3.4, 4.39]; export const RACK = -0.2; // 掛架的位置與底面高度
export function wingPylons(side) { const P = new Part(); for (const x of PYLONS) { const Q = new Part(); const top = (z) => { const s = sAt(INNER, Math.min(x, INNER.x1)); const q = INNER.w.at(s); const f = Math.min(0.98, Math.max(0.02, (z - q.le[2]) / (q.te[2] - q.le[2]))); return INNER.w.mid(s, f)[1] - INNER.w.half(s, f) + 0.015; }; const z0 = INNER.w.at(sAt(INNER, x)).le[2] + 0.34; pylon(Q, x, z0, z0 + 2.45, top, RACK, 0.062, 0.3); for (const k of [0.8, 1.55]) { Q.box('steel', [x, RACK - 0.012, z0 + k], [0.15, 0.03, 0.05]); for (const s of [1, -1]) Q.rod('steel', [x + s * 0.07, RACK - 0.005, z0 + k], [x + s * 0.09, RACK - 0.05, z0 + k], 0.012, 6); } Q.box('dark', [x, RACK - 0.004, z0 + 1.2], [0.07, 0.014, 1.3]); if (side > 0) P.take(Q); else P.mirror(Q); } return P; }
// 機艙下角的飛彈掛點：貼著進氣口外殼的下角，尾端停在主輪前面
const corner = (z) => pod(z, 2.32); const DOWN = unit([1, -1, 0]);
export const AMRAAM_AT = add(add([0, 0, 0.1], [...corner(0.9).slice(0, 2), 0]), DOWN, 0.17);
export function nacelleRails() { const P = new Part(); for (const s of [1, -1]) { const Q = new Part(); for (const z of [0.8, 1.55]) { const c = corner(z); const e = add([AMRAAM_AT[0], AMRAAM_AT[1], z], DOWN, -0.095); Q.box('grey', mix([c[0], c[1], z], e, 0.45), [0.1, len(sub(e, [c[0], c[1], z])) + 0.06, 0.24], [0, 0, Math.PI / 4]); } if (s > 0) P.take(Q); else P.mirror(Q); } return P; }
