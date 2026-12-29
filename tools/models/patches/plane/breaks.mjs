// 五塊、七塊斷開以後才看得到的斷面：翼肋、翼樑斷頭、機身隔框、縱桁、操縱線、撕開的蒙皮。
import { add, box, circle, clamp, cross, dice, face, grid, plate, range, smooth, sub, tube, turned, unit } from './kit.mjs';
const X = [1, 0, 0]; const Z = [0, 0, 1];
// 撕開的蒙皮：base 是斷口上的一串點（帶貼圖座標），往 out 方向長出參差的尖，往外翹一點
function torn(base, out, lift, seed, [a, b]) {
  const d = dice(seed); const f = []; for (let i = 0; i + 1 < base.length; i++) { const [p, q] = [base[i], base[i + 1]]; const n = lift(p); const k = d(); const t = 0.25 + 0.5 * d(); const L = a + (b - a) * k * k; const tip = add(add(p.map((v, j) => v + (q[j] - v) * t).slice(0, 3), out, L), n, (d() - 0.35) * L * 0.7); f.push([p, q, [...tip, p[3], p[4]]].map((v) => [v[0], v[1], v[2], v[3] || 0, v[4] || 0, 0, 0, 0])); if (d() > 0.55) { const s = add(add(q.slice(0, 3), out, L * 0.5 * d()), n, (d() - 0.3) * L * 0.4); f.push([q, [...s, q[3], q[4]], f.at(-1)[2]].map((v) => [v[0], v[1], v[2], v[3] || 0, v[4] || 0, 0, 0, 0])); } }
  return f.map((t) => { const w = cross(sub(t[1], t[0]), sub(t[2], t[0])); const n = lift(t[0]); return w[0] * n[0] + w[1] * n[1] + w[2] * n[2] < 0 ? [t[0], t[2], t[1]] : t; });
}
const skinned = (M, A, put, tris, piece) => { const s = smooth(tris, 30); put(M.skin, s, piece); put(M.bare, turned(s), piece); };

export function breaks(P, M, A, F, W) {
  const { uv } = P; const cs = range(0.012, 0.985, 34); const both = (m, t, piece) => A.caps2(m, t, piece);
  for (const [piece, s, { x, spars, holes: H, pipes }] of [['wing', 1, P.breaks[0]], ['body', -1, P.breaks[0]], ...(P.cuts.outer ? [['wingo', 1, P.breaks[1]], ['wing', -1, P.breaks[1]]] : [])]) { // s＝這一塊在斷口的哪一邊
    const xr = x + s * 0.045; const O = [...cs.map((c) => W.point(xr, c, true)), ...cs.slice().reverse().map((c) => W.point(xr, c, false))].map((p) => [xr, p[1], p[2]]); const mid = (z) => { const c = W.frac(xr, z); return (W.point(xr, c, true)[1] + W.point(xr, c, false)[1]) / 2; }; const holes = H.map(([z, r]) => circle([xr, mid(z), z], [0, 1, 0], Z, r, 14)); both(M.lining, smooth(plate(O, [-s, 0, 0], 0.004, holes), 20), piece); { const xd = x + s * 0.2; both(M.dark, face([...cs.map((c) => W.point(xd, c, true)), ...cs.slice().reverse().map((c) => W.point(xd, c, false))].map((p) => [xd, p[1], p[2]]), [-s, 0, 0]), piece); }
    for (const [i, z] of spars.entries()) { const c = W.frac(x, z); const [u, l] = [W.point(x, c, true)[1] - 0.01, W.point(x, c, false)[1] + 0.01]; const e = -s * (i ? 0.09 : 0.14); const a = x + s * 0.2; for (const y of [u - 0.008, l + 0.008]) both(M.bare, smooth(box([(a + x + e) / 2, y, z], [Math.abs(x + e - a), 0.016, 0.055])), piece); const d = dice(i ? 9 : 5); const teeth = range(l, u, 5).map((y, n) => [x + e * (n % 2 ? 0.4 + 0.5 * d() : 0.9), y, z]); both(M.lining, smooth(plate([[a, l, z], ...teeth, [a, u, z]], Z, 0.004), 20), piece); }
    for (const [z, r, m] of [[pipes[0], 0.012, M.bare], [pipes[1], 0.008, M.gun], [pipes[2], 0.005, M.black]]) { const y = mid(z); both(m, smooth(tube([[x + s * 0.2, y, z], [x - s * 0.02, y, z], [x - s * 0.07, y - 0.025, z + 0.01]], r, 7), 40), piece); }
    for (const up of [true, false]) skinned(M, A, both, torn(cs.map((c) => [...W.point(x, c, up), ...uv(up ? 'wingUR' : 'wingLR', W.dev(x, c, up), x)]), [-s, 0, 0], () => [0, up ? 1 : -1, 0], 11 + s + (up ? 40 : 0), [0.01, 0.13]), piece);
  }
  const loop = (z, k, n = 40) => range(0, 2 * Math.PI, n).slice(0, -1).map((a) => { const b = a > Math.PI / 2 && a < (3 * Math.PI) / 2; const q = b ? Math.PI - a : a > Math.PI ? a - 2 * Math.PI : a; const [px, py] = F.ring(z, q); const c = F.S(z).yc; return [(b ? -px : px) * k, c + (py - c) * k, z]; });
  for (const [piece, z0, s] of [['tail', P.cuts.tail, 1], ['body', P.cuts.tail, -1]]) {
    A.cap(M.lining, smooth(grid([loop(z0, 0.985), loop(z0 + s * 0.55, 0.98)], { wrap: true, flip: s > 0 }), 60), piece); A.cap(M.dark, face(loop(z0 + s * 0.5, 0.985), [0, 0, -s]), piece);
    for (const d of [0.04, 0.36]) A.cap(M.lining, smooth(plate(loop(z0 + s * d, 0.99), [0, 0, -s], 0.004, [loop(z0 + s * d, 0.84)]), 20), piece); const L = loop(z0, 0.965, 14); const L2 = loop(z0 + s * 0.5, 0.965, 14); const d = dice(77 + s); L.forEach((p, i) => A.cap(M.lining, smooth(tube([L2[i], p, add(p, Z, -s * (0.02 + 0.08 * d()))], 0.008, 5), 40), piece)); for (const [a, b] of [[-0.12, 0.02], [0.12, 0.02], [-0.05, -0.2], [0.05, -0.2]]) A.cap(M.gun, smooth(tube([[a, b, z0 + s * 0.5], [a, b, z0 + s * 0.02], [a * 1.2, b - 0.05, z0 - s * 0.1]], 0.004, 5), 40), piece);
    const n = 44; const ring = loop(z0, 1, n); const l = ring.map((p) => { const y = clamp(p[1], F.S(z0).bot, F.S(z0).top); return [...p, ...uv(p[0] >= 0 ? 'fusR' : 'fusL', z0, F.arcOf(z0, y))]; }); l.push(l[0]); skinned(M, A, (m, t, k) => A.cap(m, t, k), torn(l, [0, 0, -s], (p) => unit([p[0], p[1] - F.S(z0).yc, 0]), 31 + s, [0.01, 0.16]), piece);
  }
}
