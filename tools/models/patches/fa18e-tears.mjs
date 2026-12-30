// F/A-18E 斷開以後才看得到的斷面：撕開翹起的蒙皮、凹進去的隔框、縱桁、翼樑、管線、發動機，越靠近斷口越焦黑。
// 只放進切開的五塊（nose、body、tail、wingL、wingR），整架的外形不用它。座標：公尺，機頭 −Z、右翼 +X。
import { Part, add, cross, dot, mix, range, sub, turn, unit } from './fa18e-kit.mjs';
import { C, INNER, M, fracOf, hingeF, ring, sAt, uv } from './fa18e-form.mjs';

const Z = [0, 0, 1]; const Y = [0, 1, 0];
const dice = (seed) => { let s = seed; for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** 離斷口幾公尺以內是哪一種顏色：煙燻黑 → 焦褐 → 燻黃 → 防鏽底漆 */
const BURN = [[0.05, 'soot'], [0.13, 'char'], [0.24, 'scorch'], [9, 'zinc']];
const tint = (d) => BURN.find(([to]) => d < to)[1]; const STEPS = [0, 0.03, 0.06, 0.1, 0.15, 0.2, 0.27]; const FEW = [0, 0.1, 0.24];
// 燒痕的邊不是一條直線：第 j 格往裡燒得深一點或淺一點
const lick = (j) => 1 + 0.42 * Math.sin(j * 0.47 + 1) + 0.3 * Math.sin(j * 1.31) + 0.16 * Math.sin(j * 2.9);
// 薄板兩面都看得到：兩面切同一條對角線，才不會有一面從另一面透出來
const leaf = (P, m, back, [a, b, c, e], [ua, ub, uc, ue] = []) => P.tri(m, a, b, c, ua, ub, uc).tri(m, a, c, e, ua, uc, ue).tri(back, a, c, b).tri(back, a, e, c);
/** 一條往外伸的板子，照離斷口多遠換顏色。line 是 [截面的一圈點](d)，d＝往裡幾公尺（負的在斷口外面） */
function burnt(P, line, to, { from = 0, flip = false, twoSided = false, lite = false } = {}) {
  const ds = [from, ...(lite ? FEW : STEPS).filter((d) => d > from + 0.005 && d < to - 0.02), to]; for (let i = 0; i + 1 < ds.length; i++) { const [A, B] = [line(ds[i]), line(ds[i + 1])]; for (let j = 0; j + 1 < A.length; j++) { const m = tint(((ds[i] + ds[i + 1]) / 2) * lick(j)); const q = flip ? [A[j], A[j + 1], B[j + 1], B[j]] : [A[j], B[j], B[j + 1], A[j + 1]]; if (twoSided) leaf(P, m, m, q); else P.quad(m, ...q); } }
}
// 沿著邊慢慢變的亂數：每 step 公尺換一個值，中間平滑
const wave = (d, all, step) => { const v = range(0, 1, Math.ceil(all / step) + 1).map(() => d()); return (s) => { const x = s / step; const i = Math.floor(x); const t = x - i; return mix(v[i], v[i + 1] ?? v[i], t * t * (3 - 2 * t)); }; };
/**
 * 撕開的蒙皮：一整片連著的鐵皮，長短慢慢變、邊緣再碎一層，每隔一段裂開到底。
 * edge＝斷口上的一圈 { p 位置, n 朝外, at(d) 往外延伸 d 公尺的貼圖座標 }，out＝往外的方向，long＝最長幾公尺。
 * 外面是原來的塗裝，往尖端燒焦；裡面是裸鋁。長的地方往外翹，少數往裡凹。
 */
function torn(P, edge, out, d, { long = 0.32, curl = 0.6, lite = false } = {}) {
  const S = [0]; for (let i = 1; i < edge.length; i++) S.push(S[i - 1] + Math.hypot(...sub(edge[i].p, edge[i - 1].p))); const all = S.at(-1);
  const big = wave(d, all, 0.34); const mid = wave(d, all, 0.11); const bend = wave(d, all, 0.42); const lean = wave(d, all, 0.5); const pts = []; let i = 0; let rip = 0.1 + 0.3 * d();
  for (let s = 0; s < all; s += (lite ? 3.2 : 1) * (0.018 + 0.03 * d())) { while (i + 2 < S.length && s > S[i + 1]) i++; const t = (s - S[i]) / (S[i + 1] - S[i] || 1); const [a, b] = [edge[i], edge[i + 1]]; let h = long * (0.75 * big(s) ** 2.4 + 0.25 * mid(s) ** 1.5) * (0.62 + 0.38 * d()) + 0.012 * d(); if (s > rip) { h = 0.004; rip = s + 0.12 + 0.4 * d(); } pts.push({ p: mix(a.p, b.p, t), n: unit(mix(a.n, b.n, t)), at: (q) => mix(a.at(q), b.at(q), t), along: unit(sub(b.p, a.p)), h, c: curl * (1.35 * bend(s) - 0.35), l: 0.5 * (lean(s) - 0.5) }); }
  if (Math.hypot(...sub(edge[0].p, edge.at(-1).p)) < 0.05) pts.push({ ...pts[0] }); const T = lite ? [0, 0.55, 1] : [0, 0.45, 0.8, 1]; const spot = (q, t) => { const h = q.h * t; const k = q.h / long; return add(add(add(q.p, out, h * (1 - 0.3 * Math.abs(q.c) * t)), q.n, q.c * k * h * t * 1.6), q.along, q.l * h * t); };
  for (let k = 0; k + 1 < pts.length; k++) { const [a, b] = [pts[k], pts[k + 1]]; if (Math.hypot(...sub(a.p, b.p)) > (lite ? 0.4 : 0.12)) continue; const flip = dot(cross(sub(b.p, a.p), out), add(a.n, b.n)) < 0;
    for (let r = 0; r + 1 < T.length; r++) { const [p, q, v, w] = [spot(a, T[r]), spot(b, T[r]), spot(b, T[r + 1]), spot(a, T[r + 1])]; const U = [a.at(a.h * T[r]), b.at(b.h * T[r]), b.at(b.h * T[r + 1]), a.at(a.h * T[r + 1])]; const [m, back] = [['skin', 'bare'], ['scorch', 'bare'], ['char', 'soot']][lite ? r * 2 : r]; if (flip) leaf(P, m, back, [w, v, q, p], [U[3], U[2], U[1], U[0]]); else leaf(P, m, back, [p, q, v, w], U); } }
}
/** 拗斷的管線：從艙裡拉出來，過了斷口就垂下去 */
function cable(P, from, dir, len, r, d, m) { const drop = 0.03 + 0.1 * d(); const s = (d() - 0.5) * 0.08; const side = Math.abs(dir[0]) > 0.5 ? Z : [1, 0, 0]; const pts = [0, 0.5, 0.8, 1].map((t) => add(add(add(from, dir, len * t), Y, -drop * Math.max(0, t - 0.45) ** 2 * 3.3), side, s * t * t)); P.tube(m, pts, r, { seg: 6 }); }
/** 圓盤上的減重孔：畫成底下的黑洞加一圈翻邊 */
function hole(P, at, n, r, m = 'zinc') { P.spin('black', at, n, [[0.004, r], [0.005, 0.001]], { seg: 14 }); P.spin(m, at, n, [[0.001, r * 1.18], [0.012, r * 1.08], [0.004, r * 0.98]], { seg: 14 }); }

const DEEP = 0.42;
// lite＝給遠距層用的粗版：同樣的凹洞、燒痕與撕開的邊，不畫管線、縱桁，葉片少幾片。細的直接減面會把蒙皮的面數一起吃掉，遠看反而破
export function frame(P, z, dir, lite = false) { // 機身的橫斷面，dir＝+1 朝後、−1 朝前
  const d = dice(Math.round((z + 20) * 1000 + (dir > 0 ? 7 : 3))); const out = [0, 0, dir];
  const loop = (at) => { const r = ring(at); return [...r.map(({ p, s }) => ({ p, s, side: 'bodyR' })), ...r.slice(1, -1).reverse().map(({ p, s }) => ({ p: [-p[0], p[1]], s, side: 'bodyL' }))].filter((_, i) => !lite || i % 4 === 0); };
  const L = loop(z); const N = L.length; const closed = (l) => [...l, l[0]]; const near = (at) => { const mid = C.mid(at); return (k) => (q) => [q.p[0] * k, mid + (q.p[1] - mid) * k, at]; };
  const inner = (depth, k) => { const at = z - dir * depth; return closed(loop(at)).map(near(at)(k)); };
  // 蒙皮裡面那一側，越往裡越乾淨；最裡面是一道隔艙板
  burnt(P, (q) => inner(q, 0.985), DEEP, { flip: dir < 0, lite }); const back = inner(DEEP, 0.985); const c = [0, C.mid(z - dir * DEEP), z - dir * DEEP]; const tri = (m, x, y, w) => (dir > 0 ? P.tri(m, x, w, y) : P.tri(m, x, y, w)); for (let i = 0; i + 1 < back.length; i++) tri('zinc', c, back[i], back[i + 1]);
  // 兩道隔框：靠斷口那道燒黑、扭歪
  for (const [q, deep] of [[0.045, 0.1], ...(lite ? [] : [[0.25, 0.085]])]) { const ringAt = (o, cut) => { const at = z - dir * (q + o); const l = closed(loop(at)); const mid = C.mid(at); return l.map(({ p }) => { const h = Math.hypot(p[0], p[1] - mid); const k = 0.983 - cut / h; return [p[0] * k, mid + (p[1] - mid) * k, at]; }); }; const [A, B, E, H] = [ringAt(0, 0), ringAt(0, deep), ringAt(0.03, deep), ringAt(0.03, 0)]; for (let i = 0; i + 1 < A.length; i++) { const m = tint(q * 1.6 * lick(i)); const quad = (x, y, w, v, mat) => (dir < 0 ? P.quad(mat, x, y, w, v) : P.quad(mat, v, w, y, x)); quad(B[i], A[i], A[i + 1], B[i + 1], m); quad(E[i], B[i], B[i + 1], E[i + 1], m); quad(H[i], E[i], E[i + 1], H[i + 1], m); } }
  // 縱桁：每隔一段一根，斷在不同的長度，過了斷口就彎
  for (let i = 1; i < N && !lite; i += 5) { const over = d() < 0.3 ? -0.05 * d() : 0.015 + 0.15 * d() ** 1.6; const f = (q, k) => { const at = z - dir * q; return near(at)(k)(loop(at)[i]); }; const e = f(0, 0.955); const n = unit([e[0], e[1] - C.mid(z), 0]); for (const [a, b] of [[DEEP, 0.2], [0.2, 0.08], [0.08, 0]]) P.rod(tint((a + b) / 2), f(a, 0.955), f(b, 0.955), 0.013, 5); if (over > 0) P.tube('char', [e, add(e, out, over * 0.6), add(add(e, out, over), n, (d() - 0.6) * over * 0.8)], [0.013, 0.012, 0.007], { seg: 5 }); }
  // 主樑兩根加一片橫板，斷口參差
  const w = Math.min(0.34, C.wide(z) * 0.42); const [bot, top] = [C.mid(z) - 0.3, C.mid(z) + 0.24]; const teeth = (n) => range(0, 1, n).map((_, i) => (i % 2 ? 0.02 + 0.13 * d() : -0.03 * d()));
  const web = (at, T) => burnt(P, (q) => range(0, 1, T.length - 1).map((t, i) => { const p = at(t); return [p[0], p[1], z - dir * (q > 0.3 ? q : q - T[i] * Math.max(0, 1 - q / 0.13))]; }), DEEP, { twoSided: true, lite });
  if (z < 0) { for (const s of [1, -1]) web((t) => [s * w, mix(bot, top, t)], teeth(9)); web((t) => [mix(-C.wide(z) * 0.86, C.wide(z) * 0.86, t), C.mid(z) - 0.05], teeth(13)); if (!lite) hole(P, [0, C.mid(z) - 0.27, z - dir * DEEP], out, 0.09); for (const s of lite ? [] : [1, -1]) hole(P, [s * w * 0.5, C.mid(z) + 0.16, z - dir * DEEP], out, 0.06); } else engines(P, z, dir, d, web, teeth, lite);
  // 電線束、液壓管、燃油管
  for (let i = 0; i < 15 && !lite; i++) { const s = i % 2 ? 1 : -1; const y = C.mid(z) + (z < 0 ? [0.12, -0.14][i % 3 ? 1 : 0] : 0.12) + (d() - 0.5) * 0.12; const x = s * (z < 0 ? 0.05 + d() * w * 0.75 : 0.02 + d() * 0.13); cable(P, [x, y, z - dir * DEEP], out, DEEP + (d() - 0.35) * 0.3, [0.005, 0.008, 0.014][i % 3], d, ['black', 'steel', 'bare', 'black', 'dark'][i % 5]); }
  const edge = closed(L).map(({ p, s, side }) => ({ p: [p[0], p[1], z], n: unit([p[0], p[1] - C.mid(z), 0]), at: (q) => uv(side, z + dir * q, s) })); torn(P, edge, out, d, { lite });
}
// 機尾那一刀切過兩具發動機：機匣斷成一圈參差的邊，裡面看得到葉片
function engines(P, z, dir, d, web, teeth, lite) {
  const out = [0, 0, dir]; web((t) => [0, mix(C.ny(z) - 0.3, C.ny(z) + 0.36, t)], teeth(7));
  for (const s of [1, -1]) {
    const at = [s * C.nx(z), C.ny(z), z]; const R = 0.44; const n = lite ? 14 : 40; const point = (r, a, q) => [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, z + dir * q]; const lip = range(0, 1, n).map((_, i) => (i % n === 0 ? 0.02 : (d() ** 2) * 0.13 - 0.02)); lip[n] = lip[0];
    const row = (r, f) => range(0, 2 * Math.PI, n).map((a, i) => point(r, a, f(i))); const band = (m, A, B, flip) => { for (let i = 0; i < n; i++) { const q = [A[i], A[i + 1], B[i + 1], B[i]]; if (flip !== dir < 0) q.reverse(); P.quad(m, ...q); } };
    band('burnt', row(R, () => -DEEP), row(R, () => -0.08), false); band('soot', row(R, () => -0.08), row(R + 0.004, (i) => lip[i]), false); band('soot', row(R - 0.015, () => -0.12), row(R, (i) => lip[i]), true); band('burnt', row(R - 0.015, () => -0.3), row(R - 0.015, () => -0.12), true); // 外殼與內壁
    for (const [i, m] of (lite ? [] : ['burnt', 'steel']).entries()) P.spin(m, point(0, 0, -0.1 - i * 0.17), out, [[0, R], [0, R + 0.022], [0.025, R + 0.022], [0.025, R]], { seg: 32 });
    P.spin('soot', point(0, 0, -0.3), out, [[0, R - 0.014], [0.001, 0.001]], { seg: lite ? 14 : 28 }); P.spin('burnt', point(0, 0, -0.3), out, [[0, 0.13], [0.08, 0.125], [0.15, 0.085], [0.18, 0.001]], { seg: lite ? 8 : 20 });
    const blades = lite ? 9 : 26; for (let k = 0; k < blades; k++) { const a = (k * 2 * Math.PI) / blades; const gone = !lite && d() < 0.18 ? 0.45 : 1; const w = lite ? 1.9 : 1; const r1 = mix(0.12, R - 0.02, gone); const [p, q, u, v] = [point(0.12, a, -0.25), point(r1, a + 0.05, -0.27), point(r1, a + 0.21 * w, -0.19), point(0.12, a + 0.19 * w, -0.17)]; leaf(P, k % 5 ? 'steel' : 'burnt', 'burnt', [p, q, u, v]); }
    for (let k = 0; k < 9 && !lite; k++) { const a = d() * 6.28; cable(P, point(R + 0.03, a, -DEEP), out, DEEP + (d() - 0.4) * 0.16, 0.009, d, k % 3 ? 'steel' : 'burnt'); }
  }
}

/** 機翼與機身接合處原本封起來的那一片：整架要留著，切開的塊要拿掉，才看得進去。回傳 [拿掉以後的, 那一片] */
export function unplug(P) { const [rest, plug] = [new Part(), new Part()]; for (const [m, t] of P.m) for (let i = 0; i < t.p.length / 9; i++) { const v = [0, 1, 2].map((k) => t.p.slice(i * 9 + k * 3, i * 9 + k * 3 + 3)); const u = [0, 1, 2].map((k) => t.uv.slice(i * 6 + k * 2, i * 6 + k * 2 + 2)); (m === 'skin' && v.every((q) => Math.abs(Math.abs(q[0]) - 1.55) < 0.006) ? plug : rest).tri(m, ...v, ...u); } return [rest, plug]; }

export function rib(P, side, dir, lite = false) { // 翼根的斷面，dir＝+1 朝外（機身這一邊）、−1 朝內（機翼那一邊）
  const d = dice(911 + (dir > 0 ? 5 : 1) + (side > 0 ? 50 : 0)); const X0 = 1.55; const Q = new Part(); const out = [dir, 0, 0]; const deep = dir > 0 ? 0.3 : 0.34; const end = dir > 0 ? 0.995 : fracOf(INNER, hingeF)(sAt(INNER, X0)) - 0.012;
  const at = (q, f, h) => { const s = sAt(INNER, X0 - dir * q); return add(INNER.w.mid(s, f), INNER.w.n, INNER.w.half(s, f) * h); }; const F = range(0.004, end, lite ? 10 : 34); const K = lite ? 0.8 : 0.93; // 粗版往裡多收一點，減面以後才不會從蒙皮透出來
 
  const around = (q) => [...F.map((f) => at(q, f, K)), ...F.slice().reverse().map((f) => at(q, f, -K)), at(q, F[0], K)]; burnt(Q, around, deep, { flip: dir > 0, lite });
  const wall = (q, m) => { for (let i = 0; i + 1 < F.length; i++) { const [a, b, c, e] = [at(q, F[i + 1], -K), at(q, F[i], -K), at(q, F[i], K), at(q, F[i + 1], K)]; if (dir > 0) Q.quad(m, a, b, c, e); else Q.quad(m, e, c, b, a); } }; wall(deep, 'zinc');
  const spars = [0.1, 0.25, 0.4, 0.55, 0.69].filter((f) => f < end - 0.03); for (const f of lite ? [] : [0.175, 0.325, 0.475, 0.62, 0.78].filter((v) => v < end - 0.05)) hole(Q, at(deep, f, 0), out, INNER.w.half(sAt(INNER, X0), f) * 0.55);
  // 翼樑：腹板斷口參差，上下的樑帽粗一點、伸得更長
  for (const f of spars) { const n = lite ? 3 : 7; const over = 0.03 + 0.1 * d(); const T = range(0, 1, n).map((_, i) => over * (i % 2 ? 0.35 + 0.65 * d() : 0.25 * d())); burnt(Q, (q) => range(-K, K, n).map((h, i) => { const p = at(Math.max(q, 0), f, h); return [p[0] + dir * T[i] * Math.max(0, 1 - q / 0.13), p[1], p[2]]; }), deep, { twoSided: true, lite }); for (const h of lite ? [] : [0.86, -0.86]) { const far = over * (0.7 + 0.9 * d()); for (const [a, b] of [[deep, 0.13], [0.13, 0.05], [0.05, -far]]) { const [p, q] = [at(Math.max(a, 0), f, h), at(Math.max(b, 0), f, h)]; if (b < 0) q[0] += dir * far; const c = mix(p, q, 0.5); Q.box(tint((Math.max(a, 0) + Math.max(b, 0)) / 2), c, [Math.abs(p[0] - q[0]), 0.018, 0.075], [0, 0, Math.atan2(q[1] - p[1], q[0] - p[0]) % Math.PI]); } } }
  // 上下蒙皮的加強條
  for (let f = 0.06; f < end - 0.02 && !lite; f += 0.05) for (const h of [0.88, -0.88]) { const o = d() < 0.4 ? 0 : 0.09 * d(); const e = at(0, f, h); Q.rod('zinc', at(deep, f, h), at(0.13, f, h), 0.007, 4); Q.rod('char', at(0.13, f, h), e, 0.007, 4); if (o) Q.tube('soot', [e, add(add(e, out, o), Y, (d() - 0.5) * o)], [0.007, 0.004], { seg: 4 }); }
  for (const [f, r, m] of [[0.07, 0.012, 'steel'], [0.17, 0.02, 'bare'], [0.19, 0.008, 'black'], [0.33, 0.026, 'bare'], [0.47, 0.01, 'steel'], [0.49, 0.007, 'black'], [0.62, 0.012, 'steel'], [0.64, 0.006, 'black']]) if (!lite && f < end - 0.03) cable(Q, at(deep, f, (d() - 0.5) * 0.5), out, deep + 0.02 + 0.16 * d(), r, d, m);
  const chart = (up) => (up ? (side > 0 ? 'wingR' : 'wingL') : 'wingD'); for (const up of [true, false]) torn(Q, range(0.004, end, 60).map((f) => { const p = at(0, f, up ? 1 : -1); return { p, n: [0, up ? 1 : -1, 0], at: (q) => uv(chart(up), X0 + dir * q, p[2]) }; }), out, d, { long: 0.3, curl: 0.5, lite });
  if (side > 0) P.take(Q); else P.mirror(Q);
}
