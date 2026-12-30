// 五塊、七塊斷開以後才看得到的斷面：翼根（翼樑、翼肋、管線）、後機身（隔框、縱桁、操縱線）、機首後面（引擎附件、引擎架）、防火牆。
// 只放進切開的塊，整架不用它。尺寸全部從參數算：plan 的 breaks、cuts、cowl、engine。撕邊、燒痕、斷管共用 tears.mjs。
// lite＝給遠距層用的粗版：凹洞、燒痕、撕開的邊都在，不畫管線與縱桁。細的直接減面，斷面會把蒙皮的面數一起吃掉。
import { add, box, curve, face, lathe, mix, range, smooth, sub, tube, unit } from './kit.mjs';
import { burnt, cable, dice, lick, tint, torn } from './tears.mjs';

const X = [1, 0, 0]; const Y = [0, 1, 0]; const Z = [0, 0, 1]; const PI = Math.PI; const TAU = PI * 2;
// 照材質名收面，最後算好法線交出去
class Bag {
  constructor() { this.by = new Map(); }
  put(m, tris) { const l = this.by.get(m) || this.by.set(m, []).get(m); for (const t of tris) l.push(t); return this; }
  tri(m, ...q) { const [a, b, c, ua = [0, 0], ub = [0, 0], uc = [0, 0]] = q; const [u, v] = [sub(b, a), sub(c, a)]; if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-9) return this; return this.put(m, [[[...a, ...ua, 0, 0, 0], [...b, ...ub, 0, 0, 0], [...c, ...uc, 0, 0, 0]]]); }
  quad(m, a, b, c, d) { return this.tri(m, a, b, c).tri(m, a, c, d); }
  tube(m, pts, r, { seg = 6 } = {}) { return this.put(m, tube(pts, r, seg)); }
  to(M, put) { const mat = { ...M, zinc: M.lining, steel: M.gun }; for (const [m, t] of this.by) put(mat[m], smooth(t, 38)); }
}
// 減重孔：底下的黑洞加一圈翻邊
const hole = (Q, at, n, r) => Q.put('black', lathe(at, n, [[0.004, r], [0.005, 0.001]], 14)).put('zinc', lathe(at, n, [[0.001, r * 1.18], [0.012, r * 1.08], [0.004, r * 0.98]], 14));

// 收起來的輪子從下表面挖掉的那一段：斷口剛好切過去的話，那裡沒有蒙皮可以撕
function wellAt(P, x) { const g = P.gear; if (g.kind !== 'in') return null; const [wx, wz] = g.well; const R = g.tyre + 0.035; const z = []; if (Math.abs(x - wx) < R) { const h = Math.sqrt(R * R - (x - wx) ** 2); z.push(wz - h, wz + h); } if (x > wx && x < g.x + 0.12) z.push(g.z - 0.1, g.z + 0.09); return z.length ? [Math.min(...z), Math.max(...z)] : null; }
/** 翼的斷面。dir＝+1 是靠機身的那一塊（斷口朝外）、−1 是外面那一塊 */
function rib(P, W, { x, spars, holes, pipes }, dir, lite) {
  const Q = new Bag(); const d = dice(Math.round(x * 1000) + (dir > 0 ? 5 : 1)); const out = [dir, 0, 0]; const K = lite ? 0.72 : 0.92; const { fold, flap } = P.wing; const room = dir < 0 && fold && fold.x > x ? fold.x - x - 0.03 : 1; const deep = Math.min(room, 0.24);
  // 襟翼是單獨的關節：整片往下開的，斷面只到鉸鏈；分裂式的只有下表面少一截
  const cut = flap && x > flap.at[0] && x < flap.at[1]; const hinge = cut ? W.frac(x, W.te(x) - mix(...flap.depth, (x - flap.at[0]) / (flap.at[1] - flap.at[0]))) : 1; const end = cut && flap.kind !== 'split' ? hinge - 0.012 : 0.985;
  const at = (q, f, h) => { const s = x - dir * q; const [u, l] = [W.point(s, f, true), W.point(s, f, false)]; return [s, mix(l[1], u[1], (h + 1) / 2), mix(l[2], u[2], (h + 1) / 2)]; }; const F = range(lite ? 0.03 : 0.004, end, lite ? 10 : 34); const f = (z) => W.frac(x, z);
  burnt(Q, (q) => [...F.map((c) => at(q, c, K)), ...F.slice().reverse().map((c) => at(q, c, -K)), at(q, F[0], K)], deep, { flip: dir > 0, lite });
  const wall = (q, G, k, m) => { for (let i = 0; i + 1 < G.length; i++) { const w = [at(q, G[i + 1], -k), at(q, G[i], -k), at(q, G[i], k), at(q, G[i + 1], k)]; Q.quad(m, ...(dir > 0 ? w : w.reverse())); } }; wall(deep, F, K, 'zinc');
  if (end < 0.98) wall(0.03, range(hinge + 0.015, 0.985, lite ? 3 : 10), 0.75, 'char'); // 整片往下開的襟翼：斷口露出它自己的翼肋
  if (!lite) for (const [z, r] of holes) hole(Q, at(deep, f(z), 0), out, r);
  // 翼樑：腹板斷口參差，上下的樑帽粗一點、伸得更長
  for (const z of spars) { const c = f(z); const n = lite ? 3 : 7; const over = 0.04 + 0.1 * d(); const T = range(0, 1, n).map((_, i) => over * (i % 2 ? 0.35 + 0.65 * d() : 0.25 * d())); burnt(Q, (q) => range(-K, K, n).map((h, i) => { const p = at(q, c, h); return [p[0] + dir * T[i] * Math.max(0, 1 - q / 0.13), p[1], p[2]]; }), deep, { twoSided: true, lite });
    for (const h of lite ? [] : [K - 0.08, 0.08 - K]) { const far = over * (0.8 + 0.8 * d()); const lift = (d() - 0.5) * 0.35 * far; for (const [a, b] of [[deep, 0.13], [0.13, 0.05], [0.05, 0]]) Q.put(tint((a + b) / 2), cap(at(a, c, h), at(b, c, h))); const e = at(0, c, h); Q.put('char', cap(e, [e[0] + dir * far, e[1] + lift, e[2]])); } }
  // 上下蒙皮的加強條
  for (let c = 0.07; c < end - 0.04 && !lite; c += 0.075) for (const h of [K - 0.05, 0.05 - K]) { const o = d() < 0.4 ? 0 : 0.08 * d(); const e = at(0, c, h); Q.tube('zinc', [at(deep, c, h), at(0.13, c, h)], 0.006, { seg: 4 }).tube('char', [at(0.13, c, h), e], 0.006, { seg: 4 }); if (o) Q.tube('soot', [e, add(add(e, out, o), Y, (d() - 0.5) * o)], [0.006, 0.003], { seg: 4 }); }
  // 操縱連桿、燃油管、電線
  if (!lite) for (const [z, r, m] of [[pipes[0], 0.012, 'bare'], [pipes[0] + 0.05, 0.006, 'black'], [pipes[1], 0.014, 'steel'], [pipes[1] + 0.07, 0.007, 'bare'], [pipes[2], 0.005, 'black'], [pipes[2] + 0.12, 0.008, 'steel']]) cable(Q, at(deep, f(z), (d() - 0.5) * 0.5), out, deep + 0.02 + 0.14 * d(), r, d, m);
  // 撕開的蒙皮。下表面跳過輪艙與襟翼
  const well = wellAt(P, x); const low = [[0.004, well ? f(well[0]) : hinge], ...(well ? [[f(well[1]), hinge]] : [])].map(([a, b]) => [a, Math.min(b, end)]).filter(([a, b]) => b - a > 0.06);
  for (const [up, a, b] of [[true, 0.004, end], ...low.map((r) => [false, ...r])]) torn(Q, range(a, b, 60).map((c) => { const p = W.point(x, c, up); return { p, n: [0, up ? 1 : -1, 0], at: (q) => P.uv(up ? 'wingUR' : 'wingLR', W.dev(x + dir * q, c, up), x + dir * q) }; }), out, d, { long: 0.3, curl: 0.55, lite }); return Q;
}
// 樑帽：兩點之間一根扁條
const cap = (a, b) => { const u = unit(sub(b, a)); const v = Math.abs(u[1]) < 0.9 ? unit([-u[1], u[0], 0]) : X; return box([0, 1, 2].map((k) => (a[k] + b[k]) / 2), [Math.hypot(...sub(b, a)), 0.016, 0.055], { ax: [u, v, Z] }); };

// 機身橫斷面上的一圈：右邊由底到頂，再從左邊下來。k 往裡縮
const LOOP = (F, n) => (z, k = 1) => { const yc = F.S(z).yc; const R = range(-PI / 2, PI / 2, n).map((a) => F.ring(z, a)); return [...R, ...R.slice(1, -1).reverse().map(([x, y]) => [-x, y]), R[0]].map(([x, y]) => [x * k, yc + (y - yc) * k, z]); };
const skinEdge = (P, F, loop, z, dir) => loop(z).map((p, i, l) => { const s = F.arcOf(z, p[1]); const left = i > (l.length - 1) / 2; return { p, n: unit([p[0], p[1] - F.S(z).yc, 0]), at: (q) => P.uv(left ? 'fusL' : 'fusR', z + dir * q, s) }; });
/** 後機身的斷面：半硬殼，裡面只有隔框、縱桁、架子和操縱線。dir＝+1 朝後（機身那一塊）、−1 朝前（機尾那一塊） */
function frame(P, F, z, dir, lite) {
  const Q = new Bag(); const d = dice(Math.round((z + 20) * 1000) + (dir > 0 ? 7 : 3)); const DEEP = 0.42; const out = [0, 0, dir]; const n = lite ? 7 : 26; const loop = LOOP(F, n); const at = (q) => z - dir * q;
  burnt(Q, (q) => loop(at(q), 0.98), DEEP, { flip: dir > 0, lite }); Q.put('zinc', face(loop(at(DEEP), 0.98).slice(0, -1), out)); const { yc, w, bot, top } = F.S(z); if (!lite) { hole(Q, [0, yc + top * 0.3, at(DEEP)], out, w * 0.36); hole(Q, [0, yc + bot * 0.5, at(DEEP)], out, w * 0.2); }
  // 兩道隔框：靠斷口那道燒黑
  for (const [q, h] of [[0.045, 0.06], ...(lite ? [] : [[0.25, 0.05]])]) { const R = (o, cut) => loop(at(q + o)).map((p) => { const c = [0, yc, p[2]]; const k = 0.975 - cut / Math.hypot(p[0], p[1] - yc); return c.map((v, i) => v + (p[i] - v) * k); }); const [A, B, C, D] = [R(0, 0), R(0, h), R(0.025, h), R(0.025, 0)]; for (let i = 0; i + 1 < A.length; i++) { const m = tint(q * 1.6 * lick(i)); for (const [a, b] of [[A, B], [B, C], [C, D]]) { const f = [b[i], a[i], a[i + 1], b[i + 1]]; Q.quad(m, ...(dir < 0 ? f : f.reverse())); } } }
  // 縱桁一圈，另有四根粗的主縱桁；斷在不同的長度，過了斷口就彎
  const N = 2 * n; for (let i = 1; i < N && !lite; i += 3) { const main = [1, 3].some((k) => Math.abs((i % n) - (k * n) / 4) < 1.6); const r = main ? 0.014 : 0.008; const over = d() < 0.25 ? 0 : 0.015 + (main ? 0.17 : 0.11) * d() ** 1.4; const f = (q) => loop(at(q), 0.95)[i]; const e = f(0); const nn = unit([e[0], e[1] - yc, 0]); for (const [a, b] of [[DEEP, 0.2], [0.2, 0.08], [0.08, 0]]) Q.tube(tint((a + b) / 2), [f(a), f(b)], r, { seg: 5 }); if (over) Q.tube('char', [e, add(e, out, over * 0.6), add(add(e, out, over), nn, (d() - 0.6) * over * 0.8)], [r, r * 0.9, r * 0.5], { seg: 5 }); }
  // 中間一片放儀器的架板，斷口參差
  const y = yc + bot * 0.12; const T = range(0, 1, lite ? 5 : 12).map((_, i) => (i % 2 ? 0.02 + 0.12 * d() : -0.03 * d())); const half = F.halfAt(z, y) * 0.95; burnt(Q, (q) => T.map((t, i) => [mix(-half, half, i / (T.length - 1)), y, z - dir * (q > 0.3 ? q : q - t * Math.max(0, 1 - q / 0.13))]), DEEP, { twoSided: true, lite });
  // 升降舵、方向舵的鋼索與推桿、電線
  for (let i = 0; i < 11 && !lite; i++) { const s = i % 2 ? 1 : -1; const c = [s * w * (0.12 + 0.5 * d()), y + (i % 3 ? 0.05 + 0.1 * d() : -0.06 - 0.1 * d()), at(DEEP)]; cable(Q, c, out, DEEP + (d() - 0.3) * 0.28, [0.004, 0.006, 0.012][i % 3], d, ['black', 'steel', 'bare', 'black'][i % 4]); }
  torn(Q, skinEdge(P, F, loop, z, dir), out, d, { long: 0.28, lite }); return Q;
}
/** 機身前面的斷面：防火牆。引擎架從這裡拗斷，管線、電線垂在外面 */
function firewall(P, F, lite) {
  const Q = new Bag(); const d = dice(4021); const z = P.front - 0.052; const out = [0, 0, -1]; const n = lite ? 7 : 26; const loop = LOOP(F, n); const zs = P.front + 0.005; const { yc, w, top, bot } = F.S(zs); const ring = (k) => loop(zs, k * 0.93).map(([x, y]) => [x, y, z]);
  // 燒痕從外圍往中間舔，下半燒得重
  const ks = lite ? [1, 0.6, 0] : [1, 0.93, 0.84, 0.72, 0.58, 0.4, 0.2, 0]; for (let i = 0; i + 1 < ks.length; i++) { const [A, B] = [ring(ks[i]), ring(ks[i + 1])]; for (let j = 0; j + 1 < A.length; j++) { const low = 0.75 + 0.3 * (A[j][1] / (top || 1)); const m = ks[i] < (lite ? 0.7 : 0.5) ? 'scorch' : tint((1 - (ks[i] + ks[i + 1]) / 2) * 0.5 * (0.5 + 0.5 * lick(j)) * low); Q.quad(m, A[j], B[j], B[j + 1], A[j + 1]); } }
  if (!lite) { // 防火牆上的加強筋、油箱與帶子、接頭
    for (const x of [-0.62, -0.22, 0.22, 0.62]) { const h = F.halfAt(zs, 0) * x; const r = Math.sqrt(1 - x * x) * 0.8; Q.put('scorch', box([h, yc + (top + bot) * 0.25, z - 0.007], [0.022, (top - bot) * r, 0.014], { bevel: 0.006 })); } Q.put('char', box([0, yc + bot * 0.42, z - 0.007], [w * 1.45, 0.022, 0.015], { bevel: 0.006 }));
    const tank = [0, yc + top * 0.42, z - 0.05]; Q.put('engine', box(tank, [w * 0.92, top * 0.42, 0.09], { bevel: 0.035 })); for (const s of [-1, 1]) Q.put('soot', box([s * w * 0.26, tank[1], z - 0.052], [0.022, top * 0.43, 0.097], { bevel: 0.03 })); Q.put('steel', lathe([w * 0.12, tank[1] + top * 0.2, z - 0.05], Y, [[0, 0.028], [0.022, 0.028], [0.026, 0.001]], 12));
  }
  // 引擎架：八根鋼管兩兩一組接在四個角，斷在不同的長度
  for (const [i, [q, r]] of mounts(P).entries()) { const p = [q[0], q[1], z]; const a = [q[0] - r[0], q[1] - r[1], q[2] - r[2]]; const dir = unit([-a[0], -a[1], -Math.abs(a[2]) - 0.05]); const l = 0.05 + 0.13 * d(); const e = add(p, dir, l); const g = 0.015 * P.engine.k; Q.tube('steel', [p, e], g, { seg: lite ? 4 : 8 }).tube('soot', [e, add(add(e, dir, 0.035), Y, (d() - 0.5) * 0.04)], [g, g * 0.45], { seg: lite ? 4 : 8 }); if (!lite && i % 2) Q.put('steel', lathe(p, out, [[0, 0.045], [0.014, 0.045], [0.026, 0.024], [0.03, 0.001]], 12)); }
  // 油管、電線束、節流閥推桿：從防火牆的孔裡拉出來，拗斷垂著
  for (let i = 0; i < 12 && !lite; i++) { const s = i % 2 ? 1 : -1; const r = [0.007, 0.012, 0.018, 0.005][i % 4]; const c = [s * w * (0.1 + 0.55 * d()), yc + (i % 3 ? bot * (0.12 + 0.5 * d()) : top * 0.12), z]; Q.put('black', lathe(c, out, [[0, r * 1.9], [0.012, r * 1.7], [0.014, 0.001]], 10)); cable(Q, c, out, 0.08 + 0.2 * d(), r, d, ['black', 'bare', 'steel', 'black', 'burnt'][i % 5]); }
  torn(Q, skinEdge(P, F, loop, zs, -1).map((e) => ({ ...e, p: [e.p[0] * 0.985, yc + (e.p[1] - yc) * 0.985, P.front - 0.03] })), out, d, { long: 0.13, curl: 0.9, lite }); return Q;
}
// 引擎架的八根管：[靠防火牆的那一端, 靠引擎的那一端]，和 parts.mjs 的 engine 畫的同一組
function mounts(P) { const T = fit(P); return range(0, 7, 7).map((i) => { const a = PI / 8 + (i * PI) / 4; const b = a + (i % 2 ? -0.18 : 0.18); return [T([Math.cos(b) * 0.44, Math.sin(b) * 0.44, -2.02]), T([Math.cos(a) * 0.34, Math.sin(a) * 0.34, -2.25])]; }); }
// 引擎的數字照 parts.mjs：以 z＝−3.06 為前端、大小乘 k
const fit = (P) => ([x, y, z]) => [x * P.engine.k, y * P.engine.k, P.engine.z + (z + 3.06) * P.engine.k];
/** 機首後面：汽缸後的隔板、集合排氣管、引擎架的圈與斷管、曲軸箱後面的附件 */
function accessory(P, lite) {
  const Q = new Bag(); const d = dice(977); const T = fit(P); const k = P.engine.k; const out = Z; const at = (r, a, z) => T([Math.cos(a) * r, Math.sin(a) * r, z]); const seg = lite ? 14 : 36; const inner = curve(P.cowl.inner); const zd = T([0, 0, -2.36])[2]; const R = inner(zd) * 0.985;
  // 隔板：外圈接到罩子，裡圈接到曲軸箱，燒黑不均勻。沒有它，從後面會一路看穿到前面的進氣口
  const rs = lite ? [R, 0.24 * k] : [R, R * 0.93, R * 0.82, R * 0.68, R * 0.55, 0.24 * k]; const circ = (r, z) => range(0, TAU, seg).map((a) => [Math.cos(a) * r, Math.sin(a) * r, z]); for (let i = 0; i + 1 < rs.length; i++) { const [A, B] = [circ(rs[i], zd), circ(rs[i + 1], zd + 0.01)]; for (let j = 0; j < seg; j++) Q.quad(['soot', 'char', 'soot', 'burnt', 'scorch'][lite ? 1 : Math.min(4, Math.floor((i + 0.9 * lick(j * 1.7)) * 0.95))], A[j], A[j + 1], B[j + 1], B[j]); }
  // 罩子裡面：靠斷口燒黑，往裡漸漸變乾淨
  const z1 = P.cowl.z1 - 0.004; burnt(Q, (q) => circ(inner(z1 - q) * 0.985, z1 - q), z1 - zd, { flip: true, lite });
  // 冷卻風門和內襯之間是空的：從後面看要封住，不然會穿過罩子看到外面
  { const zf = P.cowl.flapFrom; const [t, b] = [1, 2].map((i) => curve(P.cowl.rows.map((r) => [r[0], r[i]]))(zf) - 0.004); const [A, B] = [range(0, TAU, seg).map((a) => [Math.cos(a) * b, Math.sin(a) * (Math.sin(a) > 0 ? t : b), zf]), circ(inner(zf) * 0.985, zf)]; for (let j = 0; j < seg; j++) Q.quad(lick(j) > 1.2 ? 'char' : 'soot', A[j], A[j + 1], B[j + 1], B[j]); }
  // 集合排氣管：一圈，兩側各拗斷一根。管口和管身是同一塊：分開的話，管口會整塊落進圈浮筒的方塊
  const torus = (r, z, t, m, s = 7) => Q.put(m, tube(range(0, TAU, lite ? 12 : 30).map((a) => at(r, a, z)), t, lite ? 4 : s, { caps: false })); torus(0.455, -2.29, 0.034 * k, 'burnt', 10); for (const s of [-1, 1]) { const a = -PI / 2 + s * 0.75; const p = at(0.455, a, -2.29); const n = lite ? 5 : 12; const e = add(p, [s * 0.03, -0.05, 0.17]); const T = tube([p, add(p, [s * 0.02, -0.03, 0.09]), e, e, add(p, [s * 0.034, -0.056, 0.2])], [0.034, 0.034, 0.034, 0.036, 0.029].map((r) => r * k), n); Q.put('burnt', T.slice(0, n * 4)).put('soot', T.slice(n * 4)); }
  // 引擎架：接引擎的那一圈，和八根拗彎的斷管（前半截在整架裡就有）。斷口尖端和管子也是同一塊，理由同上
  torus(0.34, -2.25, 0.016 * k, 'steel'); for (const [p, q] of mounts(P)) { const u = unit(sub(p, q)); const l = 0.02 + 0.1 * d(); const e = add(add(p, u, l), [d() - 0.5, d() - 0.5, 0], 0.05); const n = lite ? 4 : 8; const T = tube([p, add(p, u, l * 0.6), e, e, add(e, u, 0.025)], [0.0155, 0.0155, 0.0155, 0.017, 0.001].map((r) => r * k), n, { caps: false }); Q.tube('steel', [q, p], 0.0155 * k, { seg: n }).put('char', T.slice(0, n * 4)).put('soot', T.slice(n * 4)); }
  // 曲軸箱後面：增壓器殼、兩具磁電機、起動機、發電機、滑油泵、化油器彎管
  const rear = T([0, 0, -2.03]); Q.put('engine', lathe(rear, out, [[0, 0.252 * k], [0.02, 0.246 * k], [0.035, 0.2 * k], [0.075, 0.185 * k], [0.085, 0.001]], lite ? 10 : 28)); if (lite) return Q;
  const can = (x, y, r, l, m, end = 'black') => { const p = [x * k, y * k, rear[2] + 0.07]; Q.put(m, lathe(p, out, [[0, r * k], [l * 0.7, r * k], [l * 0.72, r * 1.08 * k], [l * 0.8, r * 1.08 * k], [l * 0.82, r * 0.9 * k], [l, r * 0.8 * k]], 16)).put(end, lathe(p, out, [[l, r * 0.8 * k], [l + 0.008, r * 0.4 * k], [l + 0.008, 0.001]], 16)); return [p[0], p[1], p[2] + l]; };
  const mags = [-1, 1].map((s) => can(s * 0.115, 0.075, 0.042, 0.1, 'steel', 'soot')); const start = can(0, -0.02, 0.055, 0.13, 'bare', 'scorch'); const gen = can(-0.1, -0.11, 0.045, 0.11, 'black', 'char'); Q.put('engine', box([0.085 * k, -0.125 * k, rear[2] + 0.1], [0.1 * k, 0.085 * k, 0.085], { bevel: 0.012 }));
  const bolts = 14; for (let i = 0; i < bolts; i++) { const a = (i * TAU) / bolts; Q.put('bare', lathe([Math.cos(a) * 0.222 * k, Math.sin(a) * 0.222 * k, rear[2] + 0.028], out, [[0, 0.008], [0.012, 0.008], [0.013, 0.001]], 6)); }
  Q.tube('char', [T([0, 0.17, -2.0]), T([0, 0.23, -1.985]), T([0, 0.3, -2.03]), T([0, 0.35, -2.12])], 0.05 * k, { seg: 14 }); // 化油器彎管
  for (const m of mags) for (let i = 0; i < 4; i++) { const a = Math.atan2(m[1], m[0]) + (i - 1.5) * 0.4; Q.tube('black', [add(m, [0, 0, -0.03]), add(m, [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.012]), at(0.3, a, -2.12), at(0.36, a, -2.3)], 0.006, { seg: 5 }); } // 點火線
  for (const [i, p] of [start, gen, mags[0], mags[1], [0.085 * k, -0.15 * k, rear[2] + 0.14], [0.06 * k, -0.17 * k, rear[2] + 0.13], at(0.3, 0.3, -2.2), at(0.3, 2.9, -2.2), at(0.32, -0.6, -2.2)].entries()) cable(Q, [p[0], p[1], Math.min(p[2], rear[2] + 0.1)], out, 0.05 + 0.065 * d(), [0.005, 0.009, 0.013][i % 3], d, ['black', 'bare', 'steel', 'black'][i % 4]);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + d() * 0.4; const [p, q] = [at(0.27, a, -2.12), at(0.5, a + 0.12, -2.3)]; Q.tube(i % 3 ? 'steel' : 'bare', [p, at(0.36, a + 0.03, -2.1 - 0.06 * d()), q], 0.008, { seg: 5 }); } return Q; // 進油、回油的細管
}

/** 全部的斷面。回傳 [塊, 面, 是不是左右都要]；塊的名字照 air.mjs */
export function sections(P, F, W, lite = false) {
  const wings = [['body', 1, P.breaks[0]], ['wing', -1, P.breaks[0]], ...(P.cuts.outer ? [['wing', 1, P.breaks[1]], ['wingo', -1, P.breaks[1]]] : [])];
  return [...wings.map(([k, dir, b]) => [k, rib(P, W, b, dir, lite), true]), ['body', frame(P, F, P.cuts.tail, 1, lite)], ['tail', frame(P, F, P.cuts.tail, -1, lite)], ['body', firewall(P, F, lite)], ['nose', accessory(P, lite)]];
}
export function breaks(P, M, A, F, W, lite = false) { for (const [piece, Q, both] of sections(P, F, W, lite)) Q.to(M, (m, t) => (both ? A.caps2(m, t, piece) : A.cap(m, t, piece))); }
