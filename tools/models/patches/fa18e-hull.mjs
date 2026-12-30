// F/A-18E 的外殼：機身、進氣道、邊條翼、機翼、尾翼、噴口、座艙罩。回傳每個節點的零件。
import { Part, add, clamp, flipX, mix, range, spinAbout, sub, unit } from './fa18e-kit.mjs';
import { BOW, C, DUCT, END, FIN, FINN, FOLD, INNER, J, M, NOZ, OUTER, STAB, TUB, bubble, finFrac, finSpan, finZ, flank, fracOf, half, hingeA, hingeF, hingeI, hingeO, lex, lexY, lipZ, pod, ring, roof, sAt, sillY, uv } from './fa18e-form.mjs';

// ---------- 機身：一圈一圈放樣，座艙那一段的上緣往下凹成艙 ----------
export const CUTS = { nose: -6.6, tail: 5 };
const stations = () => { const z = new Set([-9.19, -9.17, -9.13, -9.07, -9, ...range(-8.9, -6.1, 14), CUTS.nose, -5.94, -5.8, -5.66, TUB.z0 - 0.02, TUB.z0, ...range(-5.35, -3.15, 14), TUB.z1, TUB.z1 + 0.02, -2.85, -2.7, -2.55, -2.41, ...range(-2.1, 2.8, 20), DUCT - 0.02, DUCT, ...range(3.2, 7.1, 20), CUTS.tail, END].map((v) => Math.round(v * 1e4) / 1e4)); return [...z].sort((a, b) => a - b); };
function tubRing(z, r) { // 開口裡面：邊框 → 艙壁 → 地板
  const e = r[J].p; const w = e[0]; const y = e[1]; const f = TUB.floor; const P = [[0, f], [w * 0.3, f], [w * 0.62, f], [w * 0.8, f + 0.02], [w * 0.88, f + 0.12], [w * 0.9, mix(f, y, 0.4)], [w * 0.91, mix(f, y, 0.62)], [w * 0.92, mix(f, y, 0.82)], [w * 0.92, y - 0.06], [w * 0.92, y - 0.012], [w * 0.93, y + 0.004], [w * 0.97, y + 0.006]]; return P;
}
// 三段：機鼻、機身、機尾（空中解體的切面剛好在站位上）
export function body(parts) {
  const zs = stations(); const rows = zs.map((z) => { const r = ring(z); const inside = z >= TUB.z0 && z <= TUB.z1; const t = inside ? tubRing(z, r) : null; return { z, inside, s: r.map((q) => q.s), p: r.map((q, j) => (t && j < J ? t[j] : q.p)) }; });
  const of = (z) => parts[z < CUTS.nose ? 'nose' : z > CUTS.tail ? 'tail' : 'body'];
  for (const side of [1, -1]) for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < M; j++) {
    const [a, b] = [rows[i], rows[i + 1]]; const P = of((a.z + b.z) / 2); const at = (r, k) => [r.p[k][0] * side, r.p[k][1], r.z]; const u = (r, k) => uv(side > 0 ? 'bodyR' : 'bodyL', r.z, r.s[k]); const tub = (a.inside || b.inside) && j < J; const mat = tub ? 'panel' : 'skin';
    const q = [at(b, j), at(b, j + 1), at(a, j + 1), at(a, j)]; const w = [u(b, j), u(b, j + 1), u(a, j + 1), u(a, j)]; if (side > 0) P.quad(mat, ...q, w); else P.quad(mat, q[3], q[2], q[1], q[0], [w[3], w[2], w[1], w[0]]);
  }
  const P = parts.tail; const last = rows.at(-1); // 尾端封口（噴口環裡面看不到）
  for (const side of [1, -1]) for (let j = 0; j < M; j++) { const [a, b] = [[last.p[j][0] * side, last.p[j][1], END], [last.p[j + 1][0] * side, last.p[j + 1][1], END]]; if (side > 0) P.tri('soot', [0, -0.2, END], b, a); else P.tri('soot', [0, -0.2, END], a, b); }
}
// ---------- 進氣道外殼：斜切的唇口往後接到機身，裡面一條通道通到風扇 ----------
let seam = null; const near = (x, y) => { seam ||= half(DUCT).reduce((o, p, i, A) => { o.push([p, i ? o[i - 1][1] + Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) : 0]); return o; }, []); let best = [1e9, 0]; for (const [p, s] of seam) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < best[0]) best = [d, s]; } return best[1]; };
export const FAN = { x: 0.71, y: -0.24, r: 0.39, z: 2.74, turn: 1.72 }; // 風扇中心、半徑、前後；turn＝進氣道彎完的地方
const lipAt = (a, off, back) => { let p = pod(-0.2, a, off); for (let i = 0; i < 3; i++) p = pod(lipZ(p[1]), a, off); return [p[0], p[1], lipZ(p[1]) + back]; };
// 進氣道一圈一圈的內壁（右側），A＝繞一圈的角度
const ductRings = (A) => [...[0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 1].map((k) => A.map((a) => { const l = lipAt(a, -0.045, 0.1); const e = k * k * (3 - 2 * k); return [mix(l[0], FAN.x + Math.sin(a) * FAN.r, e), mix(l[1], FAN.y + Math.cos(a) * FAN.r, e), mix(l[2], FAN.turn, k)]; })), A.map((a) => [FAN.x + Math.sin(a) * FAN.r, FAN.y + Math.cos(a) * FAN.r, FAN.z + 0.01])];
// 機身蒙皮伸進進氣道裡的部分切掉，不然從正前方看，風扇前面橫著一片機身。要在接上進氣口以前做
export function clearDuct(P) {
  const A = range(0, 2 * Math.PI, 72).slice(0, 72); const R = ductRings(A); const memo = new Map();
  const loop = (z) => { const k = Math.round(z * 100); if (!memo.has(k)) memo.set(k, A.map((_, j) => { let i = 0; while (i + 2 < R.length && R[i + 1][j][2] < k / 100) i++; const [a, b] = [R[i][j], R[i + 1][j]]; const t = Math.min(1, Math.max(0, (k / 100 - a[2]) / (b[2] - a[2]))); return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; })); return memo.get(k); };
  // 離內壁多遠：裡面是正的
  const depth = ([x, y, z]) => { x = Math.abs(x); const cap = Math.min(z - lipZ(y) + 0.2, FAN.z + 0.01 - z); if (cap <= 0) return cap; const L = loop(z); let inn = false; let d = 9; for (let i = 0; i < L.length; i++) { const [a, b] = [L[i], L[(i + 1) % L.length]]; if (a[1] > y !== b[1] > y && a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) > x) inn = !inn; const [ex, ey] = [b[0] - a[0], b[1] - a[1]]; const t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1))); d = Math.min(d, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t)); } return Math.min((inn ? d : -d) + (z < 0.3 ? 0.03 : 0), cap); };
  const S = P.of('skin'); const out = { p: [], uv: [] }; const put = (v) => { for (const q of v) { out.p.push(...q.slice(0, 3)); out.uv.push(...q.slice(3)); } };
  const cut = (v, n) => { // 唇口附近看得到切口，切細一點
    const fine = v[0][2] < 0.5 ? 0.035 : 0.12; const g = v.map(depth); const size = Math.max(...v.map((a, i) => Math.hypot(...[0, 1, 2].map((k) => a[k] - v[(i + 1) % 3][k])))); if (g.every((x) => x < 0 && -x > size)) return [v]; if (g.every((x) => x > 0 && (x > size || size < fine))) return [];
    if (size > fine && n < 8) { const m = v.map((a, i) => mix(a, v[(i + 1) % 3], 0.5)); const kids = [[v[0], m[0], m[2]], [m[0], v[1], m[1]], [m[2], m[1], v[2]], m].flatMap((t) => cut(t, n + 1)); return area(kids) > area([v]) * 0.9999 ? [v] : kids; }
    if (g.every((x) => x <= 0)) return [v]; const poly = []; v.forEach((a, i) => { const j = (i + 1) % 3; if (g[i] <= 0) poly.push(a); if (g[i] <= 0 !== g[j] <= 0) poly.push(mix(a, v[j], g[i] / (g[i] - g[j]))); }); return poly.slice(2).map((_, i) => [poly[0], poly[i + 1], poly[i + 2]]);
  };
  for (let i = 0; i < S.p.length / 9; i++) { const v = [0, 1, 2].map((k) => [...S.p.slice(i * 9 + k * 3, i * 9 + k * 3 + 3), ...S.uv.slice(i * 6 + k * 2, i * 6 + k * 2 + 2)]); if (v.every((q) => q[2] < -1.5) || v.every((q) => q[2] > FAN.z + 0.01)) { put(v); continue; } cut(v, 0).forEach(put); }
  S.p = out.p; S.uv = out.uv; return P;
}
const area = (T) => T.reduce((s, [a, b, c]) => { const [u, w] = [b, c].map((q) => [0, 1, 2].map((k) => q[k] - a[k])); return s + Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; }, 0);
export function intake(P, side) {
  const N = 40; const out = []; const at = (z0, k, a, off) => { let p = pod(z0, a, off); const z = mix(lipZ(p[1]) + (z0 - 0), DUCT + 0.03, k); p = pod(k ? z : lipZ(p[1]), a, off); return [p[0], p[1], z]; }; const A = range(0, 2 * Math.PI, N).slice(0, N);
  const outer = [0.02, 0.07, 0.2, 0.4, 0.62, 0.82, 1].map((k) => A.map((a) => { const l = lipAt(a, 0, 0); const z = mix(l[2], DUCT + 0.03, k); const p = pod(z, a, 0); return [p[0], p[1], z]; }));
  const lip = [A.map((a) => lipAt(a, -0.045, 0.1)), A.map((a) => lipAt(a, -0.034, 0.02)), A.map((a) => lipAt(a, -0.018, -0.012)), A.map((a) => lipAt(a, -0.005, 0.0))];
  const S = A.map((a) => { const p = pod(DUCT, a); return near(p[0], p[1]); }); S.push(S[0]); const chart = side > 0 ? 'bodyR' : 'bodyL'; const Q = new Part();
  Q.loft('skin', [lip[1], lip[2], lip[3], ...outer], { uv: (i, j) => { const R = [lip[1], lip[2], lip[3], ...outer][i][j % N]; return uv(chart, R[2], S[j % N === 0 ? (j ? N : 0) : j]); } });
  // 通道：漸漸變圓、往內往上彎，1.72 以前就升到主輪艙上面，再直直走到風扇（主輪的支柱收在它的外下方）
  const inn = [lip[1], ...ductRings(A)]; Q.loft('duct', inn, { flip: true });
  const F = [FAN.x, FAN.y, FAN.z]; Q.spin('soot', F, [0, 0, -1], [[-0.02, FAN.r + 0.01], [0, FAN.r], [0.001, 0.12]], { seg: 28 }); Q.spin('steel', F, [0, 0, -1], [[0, 0.13], [0.1, 0.1], [0.2, 0.05], [0.24, 0.005]], { seg: 16 });
  for (let k = 0; k < 24; k++) { const a = (k * Math.PI) / 12; const d = [Math.cos(a), Math.sin(a), 0]; const t = [-d[1], d[0], 0]; const p = (r, w, z) => [F[0] + d[0] * r + t[0] * w, F[1] + d[1] * r + t[1] * w, F[2] + z]; Q.quad('steel', p(0.1, -0.02, -0.07), p(0.1, 0.02, -0.02), p(FAN.r - 0.01, 0.045, -0.02), p(FAN.r - 0.01, -0.03, -0.09)); }
  // 分隔板：機身和進氣口之間的附面層隔板與支柱
  const plate = [[0.625, 0.16, -1.35], [0.625, 0.16, -0.6], [0.56, -0.93, 0.42], [0.56, -0.9, 0.15], [0.605, -0.4, -0.85]]; Q.plate('skin', plate, [-1, 0, 0], 0.022, () => uv('plain', 1, 0.5)); for (const [y, z] of [[0.02, -0.75], [-0.3, -0.35], [-0.62, 0.05]]) Q.box('grey', [0.562, y, z], [0.06, 0.05, 0.5]); Q.loft('grey', [[-1.0, 0.625], [-0.8, 0.655], [-0.55, 0.67], [-0.3, 0.63]].map(([z, x]) => [[0.606, 0.12, z], [0.606, -0.2, z], [x, -0.2, z], [x, 0.12, z]]), { cap0: true, cap1: true, flip: true }); 
  if (side > 0) P.take(Q); else P.mirror(Q); return out;
}
// ---------- 邊條翼 ----------
export function strake(P, side) {
  const zs = [-4.86, -4.75, -4.6, ...range(-4.4, 0.85, 21)]; const n = 8; const rows = zs.map((z) => { const o = lex(z); const i = Math.min(0.42, o - 0.05); const y = lexY(z); const up = range(0, 1, n).map((t) => [mix(i, o, t), y + 0.012 + 0.03 * (1 - t) ** 0.8 + 0.01 * (1 - t), z]); const dn = up.map((p) => [p[0], 2 * y - p[1] - 0.012 * (1 - (p[0] - i) / (o - i)), z]).reverse(); return [...up, ...dn.slice(0)]; });
  const Q = new Part(); Q.loft('skin', rows, { uv: (i, j) => { const p = rows[i][j % rows[i].length]; return uv('lex', p[2], p[0]); }, cap0: true, cap1: true }); if (side > 0) P.take(Q); else P.mirror(Q);
}
// ---------- 機翼：前緣襟翼、襟翼、副翼各自一塊，圓頭貼著翼盒的後壁轉 ----------
const GAP = 0.012;
export function wing(side) {
  const parts = {}; const put = (k, Q) => { const P = (parts[k] ||= new Part()); const s = (u) => u; if (side > 0) P.take(Q, undefined, false, s); else P.mirror(Q); }; const face = (p, up) => uv(up ? (side > 0 ? 'wingR' : 'wingL') : 'wingD', p[0], p[2]);
  const seg = (k, W, x0, x1, n, fa, fb, o = {}) => { const Q = new Part(); W.w.part(Q, 'skin', range(sAt(W, x0), sAt(W, x1), n), fa, fb, { uv: face, chord: 9, ...o }); put(k, Q); };
  const sh = (W, h, d) => (s) => { const q = W.w.at(s); return (h(mix(W.x0, W.x1, s)) + d - q.le[2]) / (q.te[2] - q.le[2]); };
  seg('stub', INNER, 1.2, 1.55, 2, 0, 1, { chord: 16 }); seg('wing', INNER, 1.55, 1.96, 2, 0, sh(INNER, hingeF, -GAP), { chord: 14 }); seg('wing', INNER, 1.96, INNER.x1, 10, sh(INNER, hingeI, GAP), sh(INNER, hingeF, -GAP), { chord: 12 });
  seg('lefI', INNER, 1.97, INNER.x1 - 0.004, 10, 0, fracOf(INNER, hingeI), { roundB: true, chord: 7 }); seg('flap', INNER, 1.57, INNER.x1 - 0.004, 8, fracOf(INNER, hingeF), 1, { roundA: true, chord: 7 });
  seg('wing', OUTER, OUTER.x0, 6.2, 7, sh(OUTER, hingeO, GAP), sh(OUTER, hingeA, -GAP), { chord: 11 }); seg('lefO', OUTER, OUTER.x0 + 0.004, 6.19, 7, 0, fracOf(OUTER, hingeO), { roundB: true }); seg('ail', OUTER, OUTER.x0 + 0.004, 6.1, 6, fracOf(OUTER, hingeA), 1, { roundA: true }); seg('wing', OUTER, 6.115, 6.2, 1, sh(OUTER, hingeA, -GAP * 2), 1);
  const Q = new Part(); // 摺翼線的接頭、翼尖導軌、襟翼滑軌罩、放電刷
  for (const z of [1.75, 2.3, 2.85, 3.3]) Q.box('grey', [FOLD, 0.115, z], [0.14, 0.075, 0.16]); Q.box('dark', [FOLD, 0.115, 2.6], [0.05, 0.05, 1.7]);
  const tipY = 0.03; Q.loft('skin', [[1.32, 0.012], [1.42, 0.035], [1.62, 0.05], [2.4, 0.055], [3.9, 0.055], [4.12, 0.03]].map(([z, h]) => [[6.18, tipY + h], [6.3, tipY + h], [6.36, tipY + h * 0.5], [6.36, tipY - h * 0.5], [6.3, tipY - h], [6.18, tipY - h]].map(([x, y]) => [x, y, z])), { cap0: true, cap1: true, uv: (i, j) => uv('plain', 0.2 + i * 0.3, 0.1 + j * 0.06) });
  Q.rod('dark', [6.37, tipY, 1.6], [6.37, tipY, 3.95], 0.014, 6); for (const x of [2.45, 3.45]) Q.loft('skin', [[2.35, 0.012, 0.02], [2.6, 0.045, 0.06], [3.2, 0.05, 0.075], [3.75, 0.03, 0.045], [4.05, 0.008, 0.01]].map(([z, w, h]) => range(0, 2 * Math.PI, 10).slice(0, 10).map((a) => [x + Math.sin(a) * w, 0.2 - (x - 1.2) * 0.051 - 0.02 + Math.cos(a) * h, z])), { cap0: true, cap1: true, uv: (i, j) => uv('plain', 0.2 + i * 0.25, 0.7 + j * 0.02) }); put('wing', Q);
  const wick = (k, W, x, hinge) => { const s = sAt(W, x); const q = W.w.at(s).te; const R = new Part(); R.rod('black', add(q, [0, 0, -0.02]), add(q, [0, -0.01, 0.17]), 0.005, 5); put(k, R); }; wick('ail', OUTER, 5.3); wick('ail', OUTER, 5.75); wick('flap', INNER, 4.1); wick('wing', OUTER, 6.16);
  // 舵面轉軸的鉸鏈，伸進翼盒
  const pin = (k, W, x, h) => { const s = sAt(W, x); const c = W.w.mid(s, fracOf(W, h)(s)); const R = new Part(); R.box('grey', add(c, [0, 0, -0.01]), [0.05, 0.035, 0.09]); put(k, R); }; for (const x of [2.3, 3.3, 4.2]) { pin('flap', INNER, x, hingeF); } for (const x of [2.3, 3.3, 4.3]) { const s = sAt(INNER, x); const c = INNER.w.mid(s, fracOf(INNER, hingeI)(s)); const R = new Part(); R.box('grey', add(c, [0, 0, 0.012]), [0.05, 0.03, 0.09]); put('lefI', R); } for (const x of [4.9, 5.7]) { pin('ail', OUTER, x, hingeA); const s = sAt(OUTER, x); const c = OUTER.w.mid(s, fracOf(OUTER, hingeO)(s)); const R = new Part(); R.box('grey', add(c, [0, 0, 0.012]), [0.04, 0.022, 0.08]); put('lefO', R); }
  return parts;
}
// ---------- 尾翼 ----------
export function tail(side) {
  const fin = new Part(); const rud = new Part(); const out = (p, up) => (up ? uv(side > 0 ? 'finR' : 'finL', finSpan(p), p[2]) : uv('finIn', p[2], finSpan(p))); const h = (d) => (s) => { const q = FIN.at(s); return (finZ(s) + d - q.le[2]) / (q.te[2] - q.le[2]); };
  FIN.part(fin, 'skin', [-0.1, 0, 0.03], 0, 1, { uv: out, chord: 16 }); FIN.part(fin, 'skin', range(0.03, 0.785, 9), 0, h(-GAP), { uv: out, chord: 14 }); FIN.part(fin, 'skin', [0.785, 0.8, 0.85, 0.9, 0.95, 0.985, 1], 0, 1, { uv: out, chord: 16 }); FIN.part(rud, 'skin', range(0.036, 0.778, 8), finFrac, 1, { uv: out, roundA: true, chord: 8 });
  const on = (s, f, o = 0) => add(FIN.mid(s, f), FINN, o); for (const s of [0.2, 0.5, 0.7]) rud.box('grey', add(on(s, finFrac(s)), [0, 0, -0.01]), [0.03, 0.06, 0.09]);
  // 頂上往後伸的三個整流罩、航行燈、編隊燈、放電刷
  for (const [s, r, l] of [[0.965, 0.05, 0.3], [0.905, 0.045, 0.26], [0.845, 0.045, 0.22]]) { const a = on(s, 0.72); const b = FIN.at(s).te; fin.tube('grey', [a, mix(a, b, 0.4), add(b, [0, 0, -0.02]), add(b, [0, 0, l * 0.2]), add(b, [0, 0, l * 0.36])], [0.008, r, r, r * 0.8, r * 0.25], { seg: 10 }); }
  { for (const o of [1, -1]) for (let i = 0; i < 4; i++) { const f = (k, e, h) => add(FIN.mid(0.6 + e, 0.2 + k * 0.1), FINN, o * (FIN.half(0.6 + e, 0.2 + k * 0.1) + h)); const v = [f(i, -0.014, 0.004), f(i + 1, -0.014, 0.004), f(i + 1, 0.014, 0.004), f(i, 0.014, 0.004)]; if (o < 0) fin.quad('strip', ...v); else fin.quad('strip', v[3], v[2], v[1], v[0]); } } fin.tube(side > 0 ? 'navG' : 'navR', [on(0.93, 0.33, 0.024), on(0.93, 0.345, 0.035), on(0.93, 0.38, 0.037), on(0.93, 0.415, 0.035), on(0.93, 0.43, 0.022)], [0.003, 0.014, 0.017, 0.014, 0.003], { seg: 10 });
  const R = (Q) => (side > 0 ? Q : new Part().mirror(Q)); const stab = new Part(); const flat = (p) => uv('stab', p[0], p[2]); STAB.part(stab, 'skin', [0, 0.0484, ...range(0.12, 0.75, 7), 0.754, 0.9, 1], 0, 1, { uv: flat, chord: 14 }); stab.tube('steel', [[0.84, -0.12, 7.25], [1.14, -0.122, 7.25]], 0.085, { seg: 16 });
  for (const x of [2.0, 2.7]) { const q = STAB.at((x - 1.08) / 2.48).te; stab.rod('black', add(q, [0, 0, -0.02]), add(q, [0, -0.01, 0.12]), 0.005, 5); } return { fin: R(fin), rud: R(rud), stab: R(stab) };
}
// ---------- 噴口：固定的環、會縮放的外瓣、裡面的內瓣與火焰穩定器 ----------
export function nozzle(side) {
  const fix = new Part(); const pet = new Part(); const c = [NOZ.x, NOZ.y, 0]; // 花瓣連同作動環沿前後滑，一往前收、出口就露得少
  const at = (r, a, z) => [c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, z]; const ringAt = (r, z, n = 36) => range(0, 2 * Math.PI, n).slice(0, n).map((a) => at(r, a, z));
  fix.loft('steel', [ringAt(0.52, 7.22), ringAt(0.542, 7.3), ringAt(0.54, 7.42), ringAt(0.532, 7.52), ringAt(0.52, 7.53), ringAt(0.518, 7.22)]); fix.loft('burnt', [ringAt(0.47, 6.95), ringAt(0.47, 7.6), ringAt(0.455, 7.6), ringAt(0.455, 6.95)]);
  const N = 12; const r0 = 0.505; const r1 = 0.318; const prof = (t) => mix(r0, r1, t ** 1.25); // 外瓣：一片一片，中間夾窄的墊片
  for (let i = 0; i < N; i++) {
    const a0 = (2 * Math.PI * i) / N; const w = (Math.PI / N) * 0.86; const zs = range(7.44, NOZ.z1, 6); const G = (off, k) => zs.map((z, q) => [-1, -0.5, 0, 0.5, 1].map((u) => { const t = q / 6; const r = prof(t) + off - 0.012 * u * u; return at(r, a0 + u * w * k, z - (q === 6 ? 0.02 * u * u : 0)); }));
    pet.loft('burnt', G(0, 1), { closed: false }); pet.loft('soot', G(-0.018, 1), { closed: false, flip: true }); const o = G(0, 1); const n = G(-0.018, 1); for (const s of [0, 4]) for (let q = 0; q < 6; q++) { const f = [o[q][s], n[q][s], n[q + 1][s], o[q + 1][s]]; if (s) pet.quad('burnt', f[0], f[1], f[2], f[3]); else pet.quad('burnt', f[3], f[2], f[1], f[0]); } for (let u = 0; u < 4; u++) { pet.quad('burnt', o[6][u], o[6][u + 1], n[6][u + 1], n[6][u]); }
    const a1 = a0 + Math.PI / N; pet.loft('steel', zs.map((z, q) => [-1, 0, 1].map((u) => at(prof(q / 6) - 0.014, a1 + u * w * 0.3, z - 0.012))), { closed: false }); pet.loft('soot', zs.map((z, q) => [-1, 0, 1].map((u) => at(prof(q / 6) - 0.026, a1 + u * w * 0.3, z - 0.012))), { closed: false, flip: true });
  }
  pet.loft('burnt', [ringAt(0.512, 7.44), ringAt(0.512, 7.5), ringAt(0.478, 7.5), ringAt(0.478, 7.44), ringAt(0.512, 7.44)]); // 作動環，套在固定環裡面滑
  fix.loft('soot', [ringAt(0.455, 7.62), ringAt(0.36, 7.25), ringAt(0.4, 6.7), ringAt(0.42, 6.2)], { flip: false }); fix.loft('soot', [ringAt(0.42, 6.2), ringAt(0.01, 6.18)], { flip: false }); for (const r of [0.13, 0.27]) fix.loft('steel', [ringAt(r + 0.02, 6.5, 24), ringAt(r, 6.44, 24), ringAt(r - 0.02, 6.5, 24)]); fix.spin('ember', [c[0], c[1], 6.2], [0, 0, 1], [[0, 0.16], [0.12, 0.11], [0.25, 0.01]], { seg: 16 });
  for (let i = 0; i < 6; i++) { const a = (Math.PI * i) / 3; fix.rod('steel', at(0.03, a, 6.47), at(0.42, a, 6.47), 0.012, 6); } const R = (Q) => (side > 0 ? Q : new Part().mirror(Q)); return { fix: R(fix), pet: R(pet) };
}
// ---------- 風擋與座艙罩：玻璃有厚度感的內外兩層、框、鎖鉤 ----------
export function glazing() {
  const shield = new Part(); const lid = new Part(); const n = 20; const A = range(0, Math.PI, n); const sheet = (P, zs, off, mat, flip) => P.loft(mat, zs.map((z) => A.map((a) => bubble(z, a, off)).reverse()), { closed: false, flip });
  const zf = [-5.94, -5.9, -5.84, -5.75, ...range(-5.62, BOW - 0.03, 8)]; const zb = [...range(BOW + 0.03, -2.95, 14), -2.8, -2.65, -2.52, -2.43]; sheet(shield, zf, 0, 'glass', true); sheet(lid, zb, 0, 'glass', true);
  const hoop = (P, z, w, t, mat) => { const e = [z - w, z + w]; const R = [[e[0], 0.004], [e[1], 0.004], [e[1], -t], [e[0], -t]].map(([q, o]) => A.map((a) => bubble(q, a, o))); for (let i = 0; i < 4; i++) for (let j = 0; j < n; j++) { const [p, q] = [R[i], R[(i + 1) % 4]]; P.quad(mat, p[j], p[j + 1], q[j + 1], q[j]); } };
  hoop(shield, BOW - 0.035, 0.028, 0.03, 'grey'); hoop(lid, BOW + 0.03, 0.026, 0.028, 'grey'); hoop(lid, -2.98, 0.03, 0.05, 'dark');
  const rail = (P, zs, mat, k) => { for (const s of [1, -1]) P.tube(mat, zs.map((z) => { const w = Math.max(C.sill(z) - 0.008, 0.012); return [s * w, sillY(z) + 0.012, z]; }), k, { seg: 8 }); }; rail(shield, zf.filter((z) => z > -5.92), 'grey', 0.017); rail(lid, zb, 'grey', 0.024);
  for (const s of [1, -1]) for (const z of [-4.3, -3.8, -3.35]) lid.box('steel', [s * (C.sill(z) - 0.03), sillY(z) + 0.008, z], [0.025, 0.03, 0.06]); for (const s of [1, -1]) { const q = [s * 0.13, sillY(-3.75) + 0.33, -4.6]; lid.box('dark', add(bubble(-4.6, s > 0 ? 1.15 : Math.PI - 1.15, -0.04), [0, 0, 0]), [0.09, 0.05, 0.02]); }
  lid.box('grey', [0, 0.955, -2.5], [0.12, 0.05, 0.16]); return { shield, lid };
}
// ---------- 邊條翼上的擾流板 ----------
const topAt = (x, z) => { const o = lex(z); const i = Math.min(0.42, o - 0.05); const t = clamp((x - i) / (o - i)); const strakeY = lexY(z) + 0.012 + 0.03 * (1 - t) ** 0.8 + 0.01 * (1 - t); const deck = z > -1.3 && x < C.deck(z) * 0.985 ? roof(z, x) : -9; return Math.max(strakeY, deck); };
export function spoiler(side) { const P = new Part(); const xs = range(0.98, 1.44, 5); const zs = range(-0.42, 0.48, 7); const up = zs.map((z) => xs.map((x) => [x, topAt(x, z) + 0.014, z])); const dn = up.map((r) => r.map((p) => add(p, [0, -0.018, 0])));
  P.loft('skin', up.map((r, i) => [...r, ...dn[i].slice().reverse()]), { flip: false, cap0: true, cap1: true, uv: (i, j) => { const r = [...up[i], ...dn[i].slice().reverse()][j % 12]; return uv('lex', r[2], r[0]); } }); for (const x of [1.06, 1.36]) P.box('grey', [x, topAt(x, -0.42) + 0.008, -0.41], [0.07, 0.024, 0.05]); return side > 0 ? P : new Part().mirror(P); }
// ---------- 機身上的小東西：天線、空速管、攻角片、編隊燈、機砲口、散熱口 ----------
export const GUN = [0, 0, -7.75];
export function bits(parts) {
  const blade = (P, x, y, z, h, l, up = 1, mat = 'grey') => { const f = (t, k, w) => [x + w, y + up * k, z + t]; for (const w of [1, -1]) { const q = [f(0, -0.03, w * 0.012), f(l, -0.03, w * 0.012), f(l * 0.95, h, w * 0.003), f(l * 0.45, h, w * 0.003)]; if (w * up > 0) P.quad(mat, q[3], q[2], q[1], q[0]); else P.quad(mat, ...q); } const [a, b, c, d] = [f(0, -0.03, 0.012), f(0, -0.03, -0.012), f(l * 0.45, h, -0.003), f(l * 0.45, h, 0.003)]; const [e, g, i, k] = [f(l, -0.03, 0.012), f(l, -0.03, -0.012), f(l * 0.95, h, -0.003), f(l * 0.95, h, 0.003)]; if (up > 0) { P.quad(mat, a, b, c, d); P.quad(mat, g, e, k, i); P.quad(mat, d, c, i, k); } else { P.quad(mat, d, c, b, a); P.quad(mat, i, k, e, g); P.quad(mat, k, i, c, d); } };
  const low = (z) => half(z).at(-1)[1]; const top = (z) => half(z)[0][1]; const { nose, body: B, tail: T } = parts;
  for (const x of [-0.18, -0.09, 0, 0.09, 0.18]) blade(nose, x, roof(-6.68, Math.abs(x) + 1e-4), -6.76, 0.075, 0.16); blade(B, 0, top(-1.6), -1.72, 0.19, 0.3); blade(B, 0, top(1.1), 0.9, 0.29, 0.3); blade(B, 0, low(-2.2), -2.35, 0.17, 0.28, -1); blade(B, 0, low(-6.4), -6.56, 0.3, 0.26, -1); B.box('white', [0, top(0.1) + 0.012, 0.1], [0.16, 0.035, 0.24]); B.spin('white', [0, top(-0.6) - 0.01, -0.6], [0, 1, 0], [[0, 0.085], [0.025, 0.08], [0.04, 0.05], [0.045, 0.001]], { seg: 18 });
  for (const s of [1, -1]) {
    const at = (z, y, o = 0) => { const q = flank(z, y); return [s * (q.x + o), y, z]; };
    nose.tube('steel', [at(-7.05, -0.33, -0.02), at(-7.07, -0.335, 0.07), at(-7.12, -0.335, 0.085), at(-7.36, -0.335, 0.075)], [0.022, 0.018, 0.013, 0.006], { seg: 8 }); // 空速管
    B.spin('steel', at(-6.1, -0.2, -0.005), [s, 0, 0], [[0, 0.045], [0.012, 0.043], [0.013, 0.001]], { seg: 16 }); B.tube('steel', [at(-6.1, -0.2, 0.0), at(-6.1, -0.2, 0.045), at(-6.02, -0.2, 0.05)], [0.01, 0.012, 0.004], { seg: 6 }); // 攻角片
    const strip = (P, z0, z1, y, h) => { for (let i = 0; i < 5; i++) { const [z, w] = [mix(z0, z1, i / 5), mix(z0, z1, (i + 1) / 5)]; const q = [at(z, y - h, 0.006), at(w, y - h, 0.006), at(w, y + h, 0.006), at(z, y + h, 0.006)]; if (s > 0) P.quad('strip', q[3], q[2], q[1], q[0]); else P.quad('strip', ...q); } }; strip(nose, -7.72, -7.18, -0.08, 0.035); strip(T, 5.35, 6.0, -0.12, 0.04);
    B.tube(s > 0 ? 'navG' : 'navR', [-1.0, -0.96, -0.86, -0.76, -0.72].map((z) => [s * (lex(z) - 0.004), lexY(z) + 0.018, z]), [0.003, 0.016, 0.018, 0.016, 0.003], { seg: 10 }); // 航行燈順著前緣貼一小條；以前放在裡面，從底下穿出來像碎片
    const vent = (P, x, z, w, l) => { P.box('dark', [s * x, roof(z, x) + 0.0, z], [w, 0.02, l], [0, 0, 0]); for (let i = 0; i < 4; i++) P.box('grey', [s * x, roof(z, x) + 0.01, z + ((i - 1.5) * l) / 4], [w, 0.012, 0.02], [0.5, 0, 0]); }; vent(B, 0.62, 2.2, 0.26, 0.4); vent(B, 0.7, 3.9, 0.22, 0.34); vent(T, 0.52, 6.55, 0.18, 0.3);
    B.tube('grey', [[s * 0.72, roof(1.55, 0.72) - 0.02, 1.4], [s * 0.72, roof(1.55, 0.72) + 0.05, 1.55], [s * 0.72, roof(1.9, 0.72) - 0.01, 1.95]], [0.02, 0.055, 0.02], { seg: 10 });
  }
  const g = roof(GUN[2], 0.001); nose.spin('dark', [0, g - 0.06, GUN[2] - 0.13], unit([0, 0.24, -1]), [[-0.16, 0.05], [0.05, 0.055], [0.05, 0.035], [-0.02, 0.034], [-0.02, 0.001]], { seg: 16 }); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; nose.rod('steel', [Math.cos(a) * 0.02, g - 0.06 + Math.sin(a) * 0.02, GUN[2] - 0.12], [Math.cos(a) * 0.02, g - 0.055 + Math.sin(a) * 0.02, GUN[2] - 0.165], 0.008, 6); }
  T.tube('navW', [[0, half(7.2)[0][1] - 0.02, 7.15], [0, half(7.2)[0][1], 7.32], [0, half(7.2)[0][1] - 0.02, 7.4]], [0.02, 0.035, 0.01], { seg: 10 });
}
// ---------- 斷面：隔框、管線、撕裂的蒙皮邊 ----------
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export function frame(P, z, dir) { // 機身的橫斷面，dir＝+1 朝後、−1 朝前
  seed = Math.round((z + 20) * 1000 + (dir > 0 ? 7 : 3)); const r = ring(z).map((q) => q.p); const all = [...r, ...r.slice(1, -1).reverse().map(([x, y]) => [-x, y])]; const n = all.length; const c = [0, C.mid(z)]; const e = (p, k, o) => [mix(c[0], p[0], k), mix(c[1], p[1], k), z + dir * o]; const tri = (m, a, b, d) => (dir > 0 ? P.tri(m, a, d, b) : P.tri(m, a, b, d));
  for (let i = 0; i < n; i++) { const [a, b] = [all[i], all[(i + 1) % n]]; tri('zinc', [...c, z - dir * 0.05], e(a, 0.9, -0.05), e(b, 0.9, -0.05)); const Q = [e(a, 0.9, -0.05), e(a, 0.9, 0.012), e(a, 1, 0.012), e(a, 1, 0)]; const R = [e(b, 0.9, -0.05), e(b, 0.9, 0.012), e(b, 1, 0.012), e(b, 1, 0)]; for (let k = 0; k < 3; k++) { tri('zinc', Q[k], Q[k + 1], R[k + 1]); tri('zinc', Q[k], R[k + 1], R[k]); }
    if (rnd() < 0.7) { const l = 0.04 + rnd() * 0.16; const t = rnd(); const tip = add(e(mix(a, b, t), 1 + (rnd() - 0.4) * 0.12, 0), [0, 0, dir * l]); P.tri('grey', e(a, 1, 0), e(b, 1, 0), tip); P.tri('grey', e(b, 1, 0), e(a, 1, 0), tip); } }
  const inside = (k) => { const p = all[Math.floor(rnd() * n)]; return e(p, k * Math.sqrt(rnd()), -0.05); }; for (let i = 0; i < 16; i++) { const p = inside(0.78); P.rod(['steel', 'dark', 'red', 'yellow', 'steel'][i % 5], p, add(p, [(rnd() - 0.5) * 0.12, (rnd() - 0.6) * 0.16, dir * (0.08 + rnd() * 0.2)]), 0.008 + rnd() * 0.016, 6); }
  for (const [x, w] of [[0.32, 0.03], [-0.32, 0.03]]) { const [a, b] = [c[1] - 0.24, c[1] + 0.24]; P.box('zinc', [x * Math.min(1, C.wide(z) / 0.5), (a + b) / 2, z - dir * 0.03], [w, b - a, 0.05]); } P.box('zinc', [0, c[1], z - dir * 0.03], [C.wide(z) * 1.6, 0.035, 0.05]);
  if (z > 3) for (const s of [1, -1]) { const at = [s * C.nx(z), C.ny(z), z - dir * 0.05]; P.spin('burnt', at, [0, 0, dir], [[0, 0.48], [0.07, 0.48], [0.07, 0.42], [0.01, 0.42]], { seg: 28 }); P.spin('soot', at, [0, 0, dir], [[0.008, 0.42], [0.01, 0.12], [0.1, 0.09], [0.11, 0.001]], { seg: 28 }); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; P.rod('steel', add(at, [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0]), add(at, [Math.cos(a) * 0.45, Math.sin(a) * 0.45, dir * 0.1]), 0.012, 6); } }
}
export function rib(P, side, dir) { // 翼根的斷面，dir＝+1 朝外（機身這一邊）、−1 朝內（機翼那一邊）
  seed = 911 + (dir > 0 ? 5 : 1) + (side > 0 ? 50 : 0); const s = sAt(INNER, 1.55); const x = 1.55 + dir * 0.002; const f = range(0.004, 0.996, 24).map((t) => { const m = INNER.w.mid(s, t); const h = INNER.w.half(s, t); return { up: [x, m[1] + h * 0.98, m[2]], dn: [x, m[1] - h * 0.98, m[2]] }; }); const Q = new Part(); const face = (m, a, b, c, d) => (dir > 0 ? Q.quad(m, a, b, c, d) : Q.quad(m, d, c, b, a));
  for (let i = 0; i + 1 < f.length; i++) { const [a, b] = [f[i], f[i + 1]]; face(i % 6 === 2 || i % 6 === 3 ? 'black' : 'zinc', b.dn, a.dn, a.up, b.up); for (const k of ['up', 'dn']) if (rnd() < 0.75) { const tip = add(mix(a[k], b[k], rnd()), [dir * (0.04 + rnd() * 0.16), (rnd() - 0.5) * 0.03, 0]); Q.tri('grey', a[k], b[k], tip); Q.tri('grey', b[k], a[k], tip); } }
  for (const t of [0.12, 0.3, 0.48, 0.66]) { const m = INNER.w.mid(s, t); const h = INNER.w.half(s, t); Q.box('zinc', [x + dir * 0.05, m[1], m[2]], [0.12, h * 1.7, 0.045]); Q.rod('steel', [x, m[1], m[2] + 0.12], [x + dir * (0.08 + rnd() * 0.14), m[1] + (rnd() - 0.5) * 0.1, m[2] + 0.14], 0.014, 6); } if (side > 0) P.take(Q); else P.mirror(Q);
}
export { clamp, finSpan, flank, flipX, roof, spinAbout, sub, unit };
