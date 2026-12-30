// 雙浮筒、硬支柱：浮筒是有折角與斷階的船形，上綠下灰；每一個浮筒前後兩根主支柱、兩根往機身的內撐，中間拉交叉的鋼索；浮筒頭一圈紅帶白邊，標出螺旋槳的位置。
import { box, face, grid, lathe, mix, plate, range, smooth, split, sub, tube, unit, cross, add } from '../plane/kit.mjs';
const PI = Math.PI;
// 一站的半圈：龍骨 → 折角 → 側面 → 圓肩 → 甲板中線
const section = ([z, k, c, h, d], x, n) => { const side = mix(c, d, 0.5); const arc = range(0, PI / 2, n).map((a) => [h * (0.55 + 0.45 * Math.cos(a)), side + (d - side) * Math.sin(a)]); const half = [[0, k], [h * 0.55, mix(k, c, 0.62)], [h, c], ...arc, [h * 0.3, d + 0.008], [0, d + 0.012]]; return [...half, ...half.slice(1, -1).reverse().map(([a, b]) => [-a, b])].map(([a, b]) => [x + a, b, z]); };
// 流線形的支柱：a 到 b，順著氣流 chord 長、thick 厚
const strut = (a, b, chord, thick, n = 1) => { const way = unit(sub(b, a)); const w = unit(cross(way, [0, 0, 1])); const f = unit(cross(w, way)); const s = f[2] < 0 ? -1 : 1; const foil = [[-0.35, 0], [-0.3, 0.55], [-0.15, 0.95], [0.05, 1], [0.35, 0.6], [0.65, 0.03]]; const ring = [...foil, ...foil.slice(1, -1).reverse().map(([p, q]) => [p, -q])]; return grid(range(0, 1, n).map((t) => ring.map(([p, q]) => add(add([0, 1, 2].map((i) => mix(a[i], b[i], t)), f, s * p * chord), w, (q * thick) / 2))), { wrap: true, flip: s > 0 }); };
// 朝外：和那一站的中心比（浮筒首尾翹起來，不能用同一個中心）
const outward = (tris, x, mid) => tris.map((t) => { const n = cross(sub(t[1], t[0]), sub(t[2], t[0])); const [a, b, z] = [0, 1, 2].map((i) => (t[0][i] + t[1][i] + t[2][i]) / 3); return n[0] * (a - x) + n[1] * (b - mid(z)) > 0 ? t : [t[0], t[2], t[1]]; });

// 右邊那一個（左邊鏡射）。回傳 [材質名, 三角形]
export function float(P, W) {
  const f = P.floats; const out = []; const p = (m, t, k = 32) => out.push([m, smooth(t, k)]); const S = f.rows; const n = 5; const x = f.x; const at = (z) => { let i = 1; while (i < S.length - 1 && S[i][0] < z) i++; const [a, b] = [S[i - 1], S[i]]; return a.map((v, j) => mix(v, b[j], (z - a[0]) / (b[0] - a[0] || 1))); };
  const dense = S.flatMap((r, i) => (i && S[i][0] - S[i - 1][0] > 0.3 ? [r.map((v, j) => mix(S[i - 1][j], v, 0.5)), r] : [r]));
  const cut = dense.findIndex((r) => r[0] === S[f.step][0]); const hull = [dense.slice(0, cut + 1), dense.slice(cut + 1)].flatMap((part) => grid(part.map((r) => section(r, x, n)), { wrap: true })); const skin = outward(hull, x, (z) => { const r = at(z); return mix(r[2], r[4], 0.4); });
  const ends = [face(section(dense[0], x, n), [0, 0, -1]), face(section(dense.at(-1), x, n), [0, 0, 1])].flat(); const line = (q) => q[1] - at(q[2])[2] - 0.03; const [up, down] = split([...skin, ...ends], line); p('skinPlain', up); p('under', down);
  p('under', face([...section(dense[cut], x, n)].filter((q) => q[1] <= dense[cut][2] + 0.001), [0, 0, 1])); // 斷階的立面
  const s = f.struts; const deck = (z) => at(z)[4] + 0.005; const under = (px, z) => W.point(px, W.frac(px, z), false)[1] + 0.03; const main = [s.fore, s.aft].map(([a, b]) => [[x, deck(a) - 0.04, a], [x, under(x, b), b]]);
  for (const [a, b] of main) p('under', strut(a, b, s.chord, s.thick)); // 主支柱
  const wire = (a, b) => p('bare', tube([a, b], 0.007, 5)); wire(main[0][0], main[1][1]); wire(main[0][1], main[1][0]); // 前後之間交叉的鋼索
  for (const [a, b] of main) { const q = [s.belly, under(s.belly, b[2]), b[2]]; const i = [x - s.foot, mix(at(a[2])[2], deck(a[2]), 0.72), a[2]]; p('under', strut(i, q, s.chord * 0.72, s.thick * 0.85)); p('under', box([q[0], q[1] - 0.02, q[2]], [0.12, 0.03, 0.2], { bevel: 0.012 })); wire([x, a[1], a[2]], [s.belly, q[1], q[2] + (b === main[0][1] ? 0.5 : -0.5)]); }
  for (const [a, b] of main) { p('under', box([a[0], a[1] + 0.045, a[2]], [0.13, 0.05, 0.34], { bevel: 0.02 })); p('under', box([b[0], b[1] - 0.035, b[2]], [0.12, 0.04, 0.3], { bevel: 0.016 })); }
  // 甲板：檢修蓋、繫纜的角、踏板；舭的護條；尾端的水舵
  for (const z of [-3.6, -2.95, -1.2, -0.75, 0.55, 1.2]) { const y = deck(z) + 0.004; p('skinPlain', lathe([x, y, z], [0, 1, 0], [[0, 0.115], [0.012, 0.112], [0.016, 0.1], [0.016, 0.0001]], 16)); for (const a of range(0, 2 * PI, 8).slice(0, -1)) p('bare', lathe([x + Math.cos(a) * 0.088, y + 0.015, z + Math.sin(a) * 0.088], [0, 1, 0], [[0, 0.006], [0.005, 0.005], [0.006, 0.0001]], 5)); }
  for (const z of [-4.75, 1.9]) { const y = deck(z); for (const k of [-0.045, 0.045]) p('bare', tube([[x, y - 0.01, z + k], [x, y + 0.03, z + k]], 0.009, 7)); p('bare', tube([[x, y + 0.03, z - 0.08], [x, y + 0.03, z + 0.08]], 0.011, 7)); }
  p('black', plate([[x - 0.12, deck(-2.05) + 0.02, -2.05], [x + 0.12, deck(-2.05) + 0.02, -2.05], [x + 0.12, deck(-0.6) + 0.02, -0.6], [x - 0.12, deck(-0.6) + 0.02, -0.6]], [0, 1, 0], 0.012));
  for (const k of [-1, 1]) p('under', tube(S.slice(2, f.step + 1).map((r) => [x + k * (r[3] + 0.002), r[2], r[0]]), 0.011, 5)); p('bare', tube(S.slice(2, f.step + 1).map((r) => [x, r[1] + 0.004, r[0]]), 0.013, 5));
  { const [a, b, t, k] = f.rudder; p('under', plate([[x, t, a + 0.02], [x, t, b - 0.05], [x, t - 0.05, b], [x, k + 0.05, b], [x, k, b - 0.06], [x, k, a + 0.02]], [1, 0, 0], 0.018)); p('bare', tube([[x, t + 0.03, a + 0.01], [x, k - 0.01, a + 0.01]], 0.012, 7)); p('bare', tube([[x - 0.09, t + 0.01, a + 0.03], [x + 0.09, t + 0.01, a + 0.03]], 0.007, 6)); } // 水舵
  // 紅帶白邊：貼著浮筒外皮多出 3 公釐的一圈
  { const [a, b] = f.band; const loop = (z) => { const r = at(z); const m = mix(r[2], r[4], 0.4); return section(r, x, n).map(([px, y, q]) => [x + (px - x) * 1.018, m + (y - m) * 1.022, q]); }; const ring = (m, u, v) => p(m, outward(grid(range(u, v, 2).map(loop), { wrap: true }), x, (z) => { const r = at(z); return mix(r[2], r[4], 0.4); })); ring('red', a + 0.045, b - 0.045); ring('white', a, a + 0.045); ring('white', b - 0.045, b); }
  return out;
}
// 收進機身那一塊：斷開時跟著機身走，遠距層也有。打壞了會整個掉：patch.json 的 drops 用方塊圈出來
export function floats(P, M, A, W) { for (const [m, t] of float(P, W)) A.pair(M[m], t, 'body'); }
