// 機身、主翼、尾翼、舵面、襟翼、輪艙與輪蓋、減速板、折翼。全部由參數算出來，左右一起做。
import { add, box, circle, clamp, curve, ease, face, grid, mirror, mix, move, plate, punch, range, smooth, spin, split, sub, thick, tube, turned, unit, at, cross, dot } from './kit.mjs';
import { edgeOf } from './fill.mjs';
import { fin, fuselage, stab, wing } from './form.mjs';
const both = (tris, l) => [...tris, ...mirror(tris, l)];
const chords = (ch, n, m) => [...range(0, 1, n).map((x) => ch * x ** 1.7), ...range(0, 1, m).slice(1).map((x) => ch + (1 - ch) * x)];

export function hull(P, M, A) {
  const { uv } = P; const F = fuselage(P); const C = P.cockpit; const Zs = P.stations; const z9 = P.front; const end = P.canopy.end; const wr = P.wing.in;
  const sill = (z) => (z < end ? C.sill : mix(C.sill, F.S(z).top * 0.78, ease((z - end) / 0.8)));
  const row = (z, inset = 0) => { const s = F.angleAt(z, Math.min(sill(z), F.S(z).top * 0.97)); const l = F.arcs(z); const arc = (a) => { const x = clamp(48 + (a * 96) / Math.PI, 0, 96); const i = Math.min(95, Math.floor(x)); return mix(l[i][0], l[i + 1][0], x - i); }; return [...range(-Math.PI / 2, s, 14), ...range(s, Math.PI / 2, 7).slice(1)].map((a) => { const [x, y] = F.ring(z, a); const k = 1 - inset / Math.max(0.2, Math.hypot(x, y)); return [x * k, y * k, z, ...uv('fusR', z, arc(a))]; }); };
  const rows = [[z9 - 0.045, 0.06], [z9 - 0.025, 0.018], ...Zs.map((z) => [z, 0])].map(([z, i]) => ({ z, p: row(Math.max(z, z9), i).map((v) => [v[0], v[1], z, v[3], v[4]]) }));
  const low = grid(rows.map((r) => r.p.slice(0, 15))); const up = []; for (let i = 0; i + 1 < rows.length; i++) if (!(rows[i].z >= C.z0 - 1e-6 && rows[i + 1].z <= C.z1 + 1e-6)) up.push(...grid([rows[i].p.slice(14), rows[i + 1].p.slice(14)]));
  // 座艙開口兩側的肩：從開口邊緣沿機身表面收到座艙罩底下
  { const H = curve(P.canopy.half); const zs = Zs.filter((z) => z >= C.z0 && z <= C.z1); const strip = zs.map((z) => { const l = F.arcs(z); const arc = (a) => { const x = clamp(48 + (a * 96) / Math.PI, 0, 96); const i = Math.min(95, Math.floor(x)); return mix(l[i][0], l[i + 1][0], x - i); }; const a0 = F.angleAt(z, C.sill); let [a, b] = [a0, Math.PI / 2]; const want = H(z) - 0.012; if (F.ring(z, a0)[0] > want) for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (F.ring(z, m)[0] > want) a = m; else b = m; } return range(a0, a, 3).map((t) => { const [x, y] = F.ring(z, t); return [x, y, z, ...uv('fusR', z, arc(t))]; }); }); up.push(...grid(strip)); }
  const all = smooth(both([...low, ...up], P.other('fusR', 'fusL')), 50); const W = wing(P); const z0 = W.le(wr) + 0.02; const z1 = W.te(wr) - 0.02;
  // 翼中段的下表面另外做一片連續的，被它蓋住的機腹不留
  const skin = P.wing.mount !== 'low' ? all : all.filter((t) => !t.every((p) => p[2] > z0 && p[2] < z1 && Math.abs(p[0]) < wr - 0.01 && p[1] < P.wing.under)); const B = (z) => F.S(z).bot; let belly = skin; for (const [x, a, b, h] of P.slots) { const mine = belly.filter((t) => t[0][1] < F.S(t[0][2]).yc); const rest = belly.filter((t) => t[0][1] >= F.S(t[0][2]).yc); const poly = [[-x, a], [x, a], [x, b], [-x, b]]; belly = [...rest, ...punch(mine, poly)[1]]; const zs = range(a, b, 6); const low = (px, z) => F.bottomAt(z, px) + 0.001; for (const s of [-1, 1]) { const w = smooth(grid([zs.map((z) => [s * x, low(x, z), z]), zs.map((z) => [s * x, B(z) + h, z])]), 30); A.air(M.dark, s > 0 ? w : turned(w)); } A.air(M.dark, smooth(grid([zs.map((z) => [-x, B(z) + h, z]), zs.map((z) => [x, B(z) + h, z])]), 30)); for (const [z, w] of [[a, 1], [b, -1]]) A.air(M.dark, face([[-x, low(x, z), z], [0, B(z), z], [x, low(x, z), z], [x, B(z) + h, z], [-x, B(z) + h, z]], [0, 0, w])); }
  A.air(M.skin, belly); const ring0 = rows[0].p; A.air(M.dark, smooth(face([...ring0, ...ring0.slice().reverse().map((p) => [-p[0], p[1], p[2]])].filter((p, i, l) => i === 0 || Math.hypot(...sub(p, l[i - 1])) > 1e-5), [0, 0, -1]), 1), 'body'); for (const [z, w] of [[C.walls[0], 1], [C.walls[1], -1]]) { const o = range(-Math.PI / 2, Math.PI / 2, 20).map((a) => { const [x, y] = F.ring(z, a); return [x * 0.985, y * 0.985, z]; }); A.air(M.cabin, smooth(face([...o, ...o.slice(1, -1).reverse().map((p) => [-p[0], p[1], p[2]])], [0, 0, w]), 1), 'body'); }
  return { F, row, rows };
}

// 主翼：外段照翼剖面，內段（離中線 0.8 公尺以內）往機身收成圓角
export function wings(P, M, A, F) {
  const { uv } = P; const q = P.wing; const W = wing(P); const wr = q.in; const low0 = q.mount === 'low'; const ch = (s) => 1 - q.depth(s) / Math.max(0.35, W.te(s) - W.le(s)); const N = 13; const K = 4;
  // 翼根後緣比貼圖那一格寬：超出的往回收，不然會貼到隔壁那一格
  const box = P.atlas.cells.wingUR; const lim = box.a0 + box.size[0] - 0.02; const a4 = lim - 0.31; const fit = (s, a) => { const end = W.te(s); return end > lim && a > a4 ? a4 + ((a - a4) * 0.31) / (end - a4) : a; };
  const V = (s, c, up) => [...W.point(s, c, up), ...uv(up ? 'wingUR' : 'wingLR', fit(s, W.dev(s, c, up)), s)]; const span = (S, from, to, up) => grid(S.map((s) => chords(ch(s), N, K).slice(from, to).map((c) => V(s, c, up))), { flip: !up });
  const { spans } = q; const U = []; const D = []; spans.forEach(({ at: S, open }) => { const end = open ? N + 1 : undefined; U.push(...span(S, 0, end, true)); D.push(...span(S, 0, end, false)); });
  // 內段上表面：靠機身往上翻的圓角
  const Z = (s, c) => W.point(s, c, true)[2]; const lift = (c) => q.fillet * c ** 0.7 * (1 - c ** 5); const cs = chords(ch(q.from), N, K);
  const root = [0, 0.3, 0.5, 0.66, 0.78, 0.87, 0.94, 0.98, 1].map((t) => cs.map((c) => { const r = lift(c); let x = wr + 0.03; for (let i = 0; i < 6; i++) { const y = W.point(x, c, true)[1] + r; x = Math.max(wr - 0.17, F.halfAt(clamp(Z(x, c), P.front + 0.005, P.tail - 0.5), y) - 0.012); } const s = mix(q.from, x, t); const p = W.point(s, c, true); return [s, p[1] + r * (1 - Math.sqrt(1 - t * t)), p[2]]; }));
  const long = root[0].map((_, j) => root.slice(1).reduce((t, r, i) => t + Math.hypot(...sub(r[j], root[i][j])), 0)); const arc = root[0].map(() => 0); const rootV = root.map((r, i) => r.map((p, j) => { if (i) arc[j] += Math.hypot(...sub(p, root[i - 1][j])); return [...p, ...uv('wingUR', fit(Math.max(p[0], wr), W.dev(Math.max(p[0], wr), cs[j], true)), q.from - arc[j] * Math.min(1, (q.from - 0.015) / (long[j] || 1)))]; })); U.push(...grid(rootV, { flip: true }));
  // 中段下表面：機腹和翼下的平滑交接
  const kb = 0.05; const smin = (a, b) => { if (!Number.isFinite(a)) return b; const h = clamp(0.5 + (0.5 * (b - a)) / kb); return mix(b, a, h) - kb * h * (1 - h); }; const below = (x, c) => { const s = Math.max(x, wr); const p = W.point(s, c, false); return [x, smin(F.bottomAt(p[2], x), W.point(Math.max(x, wr - 0.12), c, false)[1]) - 0.0015, p[2]]; };
  if (low0) D.push(...grid(q.belly.map((x) => cs.map((c) => [...below(x, c), ...uv('wingLR', fit(Math.max(x, wr), W.dev(Math.max(x, wr), c, false)), x)])), { flip: true })); else D.push(...grid(range(q.from, wr - 0.1, 5).reverse().map((x) => cs.map((c) => V(x, c, false))), { flip: true })); // 中單翼：下表面直接插進機身
  const nU = U.length; const skin = smooth([...U, ...D], 48); let top = skin.slice(0, nU); let low = skin.slice(nU);
  const yLow = (x, z) => (low0 && x < q.from ? below(x, W.frac(Math.max(x, wr), z))[1] : W.point(x, W.frac(x, z), false)[1]); const yUp = (x0, z) => { const x = Math.max(x0, wr + 0.03); return W.point(x, W.frac(x, z), true)[1]; };
  const inner = M.lining; const R = { top: [], put: (mat, tris, piece) => A.pair(mat, tris, piece) };
  // 往上挖的艙：poly 是凸的外形 [x, z]。頂是上表面的內側，四周立牆
  const bay = (poly, mat, { roof = 0.014, skip = [] } = {}) => { const [cut, rest] = punch(low, poly); low = rest; const [lid] = punch(top, poly); R.put(mat, lid.map(([a, b, c]) => [a, c, b].map((p) => { const t = Math.min(roof, (p[1] - yLow(p[0], p[2])) * 0.45); return [p[0] - p[5] * t, p[1] - p[6] * t, p[2] - p[7] * t, 0, 0, -p[5], -p[6], -p[7]]; }))); poly.forEach((a, i) => { if (skip.includes(i)) return; const b = poly[(i + 1) % poly.length]; const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12)); const L = range(0, 1, n).map((t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)]); const w = grid([L.map(([x, z]) => [x, yLow(x, z), z]), L.map(([x, z]) => [x, Math.max(yLow(x, z) + 0.001, yUp(x, z) - Math.min(roof, (yUp(x, z) - yLow(x, z)) * 0.45)), z])]); const s = smooth(w, 30); const mid = poly.reduce((t, p) => [t[0] + p[0] / poly.length, t[1] + p[1] / poly.length], [0, 0]); const n0 = s[0]?.[0]; if (!n0) return; const inn = n0[5] * (mid[0] - n0[0]) + n0[7] * (mid[1] - n0[2]) > 0; R.put(mat, inn ? s : turned(s)); }); return cut; };

  // 襟翼跨過機翼的切面（cuts.wing）時，在切面切成內外兩片：內片叫 flapL/R、留在內翼，外片叫 flapLo/Ro、跟著外翼斷開。兩片同一條鉸鏈、同樣的角度，平常看起來和一片一樣；沒有跨過切面的還是一片
  const cutX = q.flap && P.cuts.wing > q.flap.at[0] + 0.05 && P.cuts.wing < q.flap.at[1] - 0.05 ? P.cuts.wing : null;
  // parts(從哪裡, 到哪裡, 只留這一段的三角形)＝那一片的材質 → 三角形
  const flapJoint = (h0, h1, turn, parts) => { const axis = unit(sub(h1, h0)); if (cutX === null) { A.joint('flap', { right: { at: h0, axis, ...turn }, parts: parts(...q.flap.at, (t) => t) }); return; } const t = (cutX - h0[0]) / (h1[0] - h0[0]); const f = (p) => p[0] - cutX; const [a, b] = q.flap.at;
    A.joint('flap', { right: { at: h0, axis, ...turn }, parts: parts(a, cutX, (l) => split(l, f)[1]) }); A.joint('flap', { right: { at: h0.map((v, i) => mix(v, h1[i], t)), axis, ...turn }, parts: parts(cutX, b, (l) => split(l, f)[0]), name: (sd) => `flap${sd}o` }); };

  // 襟翼：下面一片往下開（分裂式），上表面不動
  if (q.flap?.kind === 'split') {
    const [f0, f1] = q.flap.at; const teL = edgeOf(q.te); const hf = (x) => teL(x) - mix(...q.flap.depth, (x - f0) / (f1 - f0)); const flapSkin = bay([[f0, hf(f0)], [f1, hf(f1)], [f1, teL(f1) + 0.03], [f0, teL(f0) + 0.03]], inner, { skip: [2] });
    const h0 = [f0, yLow(f0, hf(f0)), hf(f0)]; const h1 = [f1, yLow(f1, hf(f1)), hf(f1)]; const leaf = (xa, xb, own) => { const flap = new Map(); const mine = own(flapSkin); const t = thick(mine, 0.012); flap.set(M.skin, mine); const [deep, lip] = split(t.back, (p) => teL(p[0]) - p[2] - 0.05); flap.set(M.lining, deep); flap.set(M.skinPlain, [...lip, ...t.rim]); for (const x of range(f0 + 0.12, f1 - 0.12, 7)) { if (x < xa || x >= xb) continue; const z = [hf(x) + 0.03, teL(x) - 0.05]; const y = z.map((v) => yLow(x, v)); flap.get(M.lining).push(...smooth(plate([[x, y[0] + 0.012, z[0]], [x, y[1] + 0.012, z[1]], [x, y[1] + 0.017, z[1]], [x, y[0] + 0.045, z[0]]], [1, 0, 0], 0.004), 20)); } return flap; };
    flapJoint(h0, h1, { min: 0, max: q.flap.max, rate: 0.35 }, leaf);
    for (const x of range(f0 + 0.05, f1 - 0.05, 9)) { const a = hf(x) + 0.01; const b = teL(x) - 0.12; const pts = [[x, yUp(x, a) - 0.022, a], [x, yUp(x, b) - 0.02, b], [x, yUp(x, b) - 0.032, b], [x, yUp(x, a) - 0.055, a]]; R.put(inner, smooth(plate(pts, [1, 0, 0], 0.005), 20)); }
  }

  // 主輪艙與輪蓋：收起來的樣子從下表面切下來，再轉回放下的位置，收起時一定剛好蓋滿
  const g = P.gear; let G = null; if (g.kind === 'in') {
    G = gearTurn(P); const [wx, wz] = g.well; const Rw = g.tyre + 0.035; const x1 = g.x + 0.12; const zs = [g.z - 0.1, g.z + 0.09]; const mouth = zs.map((z) => Math.asin((z - wz) / Rw)); // 輪艙和腿槽交接的兩個角，圓上一定要有這兩點，牆才接得起來
    const disk = [...range(0, Math.PI * 2, 28).slice(0, -1).map((t) => (t > Math.PI ? t - Math.PI * 2 : t)).filter((t) => mouth.every((m) => Math.abs(t - m) > 0.06)), ...mouth].sort((a, b) => a - b).map((t) => [wx + Math.cos(t) * Rw, wz + Math.sin(t) * Rw]); const [xa, xb] = mouth.map((t) => wx + Math.cos(t) * Rw); const xs = Math.max(xa, xb);
    const wheelCut = bay(disk, M.well, { skip: disk.map((_, i) => i).filter((i) => { const [a, b] = [disk[i], disk[(i + 1) % disk.length]]; const z = (a[1] + b[1]) / 2; return a[0] > wx && z > zs[0] && z < zs[1]; }) }); { const Z = range(wz - Rw, wz + Rw, 8); if (g.lid) R.put(M.well, smooth(grid(Z.map((z) => [wx - Rw - 0.01, ...g.lid].map((x) => [x, yUp(wr + 0.03, z) - 0.015, z]))), 30));
      // 艙頂和艙壁交接處有 3 公釐的縫會透光：艙頂上面再蓋一片朝下的，比艙口大 2 公分
      const Rc = Rw + 0.02; const roof = range(wz - Rc, wz + Rc, 12).map((z) => range(wx - Rc, wx + Rc, 10).map((x) => [x, yUp(Math.max(x, wr + 0.03), z) - 0.006, z])); const t = smooth(grid(roof), 40); R.put(M.well, t[0][0][6] < 0 ? t : smooth(grid(roof, { flip: true }), 40)); } const slot = [[xa, zs[0]], [x1, zs[0]], [x1, zs[1]], [xb, zs[1]]]; const legCut = bay(slot, M.well, { skip: [3] }); const inboard = wx - 0.12; const [outer, innerCut] = split(wheelCut, (p) => p[0] - inboard);
    const cover = (tris, t, m) => { const k = thick(tris, t); const M2 = new Map([[M.skin, tris], [M.well, [...k.back, ...k.rim]]]); return new Map([...M2].map(([a, b]) => [a, m ? move(b, m) : b])); };
    G.legDoor = cover([...outer.map((t) => t), ...legCut], 0.012, G.back); const hx = wx - Rw; const hy = yLow(hx, wz) + 0.004; const doorTurn = 1.45; const inDoor = cover(innerCut, 0.012, spin([0, 0, 1], -doorTurn, [hx, hy, wz]));
    A.joint('door', { right: { at: [hx, hy, wz], axis: [0, 0, 1], min: 0, max: doorTurn, rate: 0.8 }, parts: inDoor, name: (s) => `doorM${s}` });
    for (let i = 0; i < 5; i++) { const x = mix(xs + 0.1, x1 - 0.12, i / 4); const y = yUp(x, g.z) - 0.036; R.put(M.well, smooth(tube([[x, y, zs[0]], [x, y, zs[1]]], 0.012, 6), 40)); } // 艙頂的橫梁
  }
  A.pair(M.skin, top); A.pair(M.skin, low);

  // 副翼、整片往下轉的襟翼：和前面的槽、兩端的封板
  const control = (name, [a0, a1], S, { min, max, rate, tab }) => {
    const gap = 0.012; const cove = (s) => { const c = ch(s); const [u, d] = [W.point(s, c, true), W.point(s, c, false)]; return [u, [s, (u[1] + d[1]) / 2, u[2] - 0.02], d]; }; R.put(M.dark, smooth(grid(S.map(cove)), 30));
    const cz = (s) => ch(s) + gap / (W.te(s) - W.le(s)); const back = (s) => range(0, 1, K).map((t) => cz(s) + (1 - cz(s)) * t); const rowA = (s) => { const u = back(s).map((c) => V(s, c, true)); const d = back(s).map((c) => V(s, c, false)).reverse(); const [a, b] = [u[0], d.at(-1)]; const m = [s, (a[1] + b[1]) / 2, a[2] - (a[1] - b[1]) * 0.35]; return [...u, ...d, [m[0], mix(b[1], m[1], 0.5), mix(b[2], m[2], 0.7), b[3], b[4]], [...m, a[3], a[4]], [m[0], mix(a[1], m[1], 0.5), mix(a[2], m[2], 0.7), a[3], a[4]]]; };
    const at = name === 'flap' ? cutX : null; const Sa = [a0 + 0.008, ...S.slice(1, -1), a1 - 0.008]; if (at !== null && !Sa.some((x) => Math.abs(x - at) < 1e-6)) { Sa.push(at); Sa.sort((x, y) => x - y); } const aRows = Sa.map(rowA); const body = smooth([...grid(aRows, { wrap: true }), ...face(aRows[0], [-1, 0, 0]), ...face(aRows.at(-1), [1, 0, 0])], 40);
    const mid = (s) => { const [u, d] = [W.point(s, cz(s), true), W.point(s, cz(s), false)]; return [s, (u[1] + d[1]) / 2, u[2] + 0.02]; }; const tz = (x) => W.point(x, 1, true); const tabs = tab ? smooth(plate([[tab[0], tz(tab[0])[1] + 0.003, tz(tab[0])[2] - 0.004], [tab[1], tz(tab[1])[1] + 0.003, tz(tab[1])[2] - 0.004], [tab[1], tz(tab[1])[1] - 0.001, tz(tab[1])[2] + 0.055], [tab[0], tz(tab[0])[1] - 0.001, tz(tab[0])[2] + 0.055]], [0, 1, 0], 0.004), 20) : [];
    if (name === 'flap') flapJoint(mid(a0), mid(a1), { min, max, rate }, (xa, xb, own) => new Map([[M.skin, [...own(body), ...(at === null ? [] : smooth(face(rowA(at), [xa === at ? -1 : 1, 0, 0]), 1))]]])); // 切成兩片的，切口各補一片封板
    else A.joint(name, { right: { at: mid(a0), axis: unit(sub(mid(a1), mid(a0))), min, max, rate }, parts: new Map([[M.skin, body], [M.skinPlain, tabs]]) });
    for (const [s, w] of [[a0, [1, 0, 0]], [a1, [-1, 0, 0]]]) { const u = back(s).map((c) => W.point(s, c, true)); const d = back(s).map((c) => W.point(s, c, false)).reverse(); R.put(M.lining, smooth(face([...u, ...d.slice(1)], w), 1)); }
  };
  for (const { at: S, open } of spans) if (open === 'ail') control('ail', q.ail, S, { min: -q.ailMax, max: q.ailMax, rate: 2, tab: q.tab }); else if (open === 'flap') control('flap', q.flap.at, S, { min: 0, max: q.flap.max, rate: 0.35 });
  if (q.fold) fold(P, M, A, W); if (q.brake) brakes(P, M, A, W, yLow);
  return { W, yLow, yUp, gear: G, ch };
}
// 折翼：折線兩邊各封一片肋板，外側那一片跟著轉；哪些蒙皮在外側由 air.mjs 照折線分
// fold.deep：副翼前面那一段往裡挖多深，看得到減重孔、鉸鏈（hinges：在弦長的幾成）、下緣的插銷與推桿；不寫就是一片平的肋板
function fold(P, M, A, W) {
  const f = P.wing.fold; const cs = range(0, 1, 30).map((t) => t ** 1.5); const at0 = (x, c, up) => [x, ...W.point(x, c, up).slice(1, 3)]; const loop = (x, l) => [...l.map((c) => at0(x, c, true)), ...l.slice(1, -1).reverse().map((c) => at0(x, c, false))]; const rib = (x, w) => smooth(face(loop(x, cs), [w, 0, 0]), 1); const z = mix(W.le(f.x), W.te(f.x), 0.35); const y = W.point(f.x, 0.35, true)[1]; const out = new Map(); const put = (m, t) => out.set(m, [...(out.get(m) || []), ...t]);
  if (!f.deep) { A.pair(M.lining, rib(f.x - 0.002, 1)); put(M.lining, rib(f.x + 0.002, -1)); } else fold2(P, M, A, W, put);
  A.joint('fold', { right: { at: [f.x, y, z], axis: [0, 0, 1], min: 0, max: f.max, rate: 0.4 }, parts: out });
}
function fold2(P, M, A, W, put) {
  const f = P.wing.fold; const ch = 1 - P.wing.depth(f.x) / (W.te(f.x) - W.le(f.x)) - 0.02; const N = 22; const cs = range(0.012, ch, N); const lip = 0.004; const wall = (x, c, up) => { const p = W.point(x, c, up); return [x, p[1] + (up ? -lip : lip), p[2]]; };
  const ring = (x) => [...cs.map((c) => wall(x, c, true)), ...cs.slice().reverse().map((c) => wall(x, c, false))]; const mid = (c, x = f.x) => { const [u, d] = [W.point(x, c, true), W.point(x, c, false)]; return [(u[1] + d[1]) / 2, u[2], u[1] - d[1]]; };
  // s＝1 是翼這一邊（往裡挖、朝外看），−1 是翼尖那一邊
  for (const [s, deep] of [[1, f.deep], [-1, f.deep * 0.5]]) {
    const T = []; const [x0, x1] = [f.x - s * 0.002, f.x - s * deep]; const [o, i] = [ring(x0), ring(x1)]; const box0 = grid([[...o, o[0]], [...i, i[0]]]); const n0 = smooth(box0, 30); const inn = n0.reduce((a, t) => a + t[0][6] * (mid(W.frac(f.x, t[0][2]))[0] - t[0][1]), 0) > 0; T.push(...(inn ? n0 : turned(n0)));
    const holes = s > 0 ? [0.1, 0.15, 0.32, 0.38, 0.44, 0.5].map((c) => { const [y, z, h] = mid(c, x1); return circle([x1, y, z], [0, 1, 0], [0, 0, 1], Math.min(0.022, h * 0.24), 12); }) : []; T.push(...smooth(face(i, [s, 0, 0], holes), 1)); if (holes.length) { const back = x1 - 0.02; (s > 0 ? (t) => A.pair(M.dark, t) : (t) => put(M.dark, t))(face(ring(back), [s, 0, 0])); }
    { const outer = [...cs.map((c) => [x0, ...W.point(f.x, c, true).slice(1, 3)]), ...cs.slice().reverse().map((c) => [x0, ...W.point(f.x, c, false).slice(1, 3)])]; const rim = grid([[...outer, outer[0]], [...o, o[0]]]); const r = smooth(rim, 1); T.push(...(r[0][0][5] * s > 0 ? r : turned(r))); } // 蒙皮的厚度
    const nose = [W.point(f.x, 0.012, true), W.point(f.x, 0.006, true), W.point(f.x, 0, true), W.point(f.x, 0.006, false), W.point(f.x, 0.012, false)].map((p) => [x0, p[1], p[2]]); T.push(...smooth(face(nose, [s, 0, 0]), 1)); const t = range(ch, 1, 8); const tail = [...t.map((c) => [x0, ...W.point(f.x, c, true).slice(1, 3)]), ...t.slice(0, -1).reverse().map((c) => [x0, ...W.point(f.x, c, false).slice(1, 3)])]; T.push(...smooth(face(tail, [s, 0, 0]), 1));
    if (s > 0) A.pair(M.lining, T); else put(M.lining, T);
  }
  // 鉸鏈：翼上兩片耳、翼尖一片舌，插銷漆紅；下緣對應兩個鎖孔座與一根推桿
  const red = M.red || M.lining; for (const c of f.hinges) {
    const [, z] = mid(c); const top = W.point(f.x, c, true)[1]; const lug = (x0, x1, dz, w) => smooth(box([(x0 + x1) / 2, top - 0.02, z + dz], [Math.abs(x1 - x0), 0.03, w], { bevel: 0.004 }), 30); for (const d of [-0.024, 0.024]) A.pair(M.lining, lug(f.x - f.deep, f.x - 0.003, d, 0.012)); put(M.lining, lug(f.x - 0.024, f.x + f.deep * 0.5, 0, 0.03)); A.pair(red, smooth(tube([[f.x - 0.014, top - 0.018, z - 0.042], [f.x - 0.014, top - 0.018, z + 0.042]], 0.008, 10), 40));
    const low = W.point(f.x, c, false)[1]; A.pair(M.lining, smooth(box([f.x - f.deep / 2, low + 0.024, z], [f.deep - 0.008, 0.03, 0.04], { bevel: 0.004 }), 30)); A.pair(red, smooth(tube([[f.x - 0.02, low + 0.024, z - 0.03], [f.x - 0.02, low + 0.024, z + 0.03]], 0.009, 10), 40)); put(M.bare, smooth(tube([[f.x + f.deep * 0.5, low + 0.024, z], [f.x + 0.004, low + 0.024, z]], 0.009, 8), 40));
  }
  { const p = range(f.hinges[0], f.hinges.at(-1), 6).map((c) => [f.x - f.deep * 0.55, W.point(f.x, c, false)[1] + 0.03, W.point(f.x, c, false)[2]]); A.pair(M.bare, smooth(tube(p, 0.008, 8), 40)); }
}
// 俯衝減速板：翼下的一片長條，平常順著氣流，打開轉 90 度
function brakes(P, M, A, W, yLow) {
  const b = P.wing.brake; const [x0, x1] = b.x; const at = (x) => { const z = W.le(x) + b.back; return [x, yLow(x, z) - b.drop, z]; }; const ax = unit(sub(at(x1), at(x0))); const slat = []; const w = b.chord / 2; const prof = [[-w, 0], [-w * 0.8, 0.014], [0, 0.02], [w * 0.8, 0.012], [w, 0], [w * 0.8, -0.012], [0, -0.02], [-w * 0.8, -0.014]]; const row = (x) => { const c = at(x); return prof.map(([z, y]) => [x, c[1] + y, c[2] + z]); }; const L = [x0, ...range(x0, x1, 6).slice(1, -1), x1].map(row); slat.push(...grid(L, { wrap: true, flip: true }), ...face(L[0], [-1, 0, 0]), ...face(L.at(-1), [1, 0, 0]));
  for (const x of range(x0 + 0.12, x1 - 0.12, 3)) { const c = at(x); A.pair(M.under, smooth(plate([[x, c[1] - 0.015, c[2] - 0.03], [x, c[1] - 0.015, c[2] + 0.03], [x, c[1] + b.drop + 0.012, c[2] + 0.07], [x, c[1] + b.drop + 0.012, c[2] - 0.07]], [1, 0, 0], 0.012), 20)); }
  A.joint('brake', { right: { at: at(x0), axis: ax, min: 0, max: Math.PI / 2, rate: 1.5 }, parts: new Map([[M.under, smooth(slat, 40)]]), name: (s) => `brakeL${s}` });
}
// 起落架收放：從放下的輪軸轉到收起的位置。轉軸讓輪子平貼機翼
export function gearTurn(P) {
  const g = P.gear; const piv = [g.x, g.y, g.z]; const W = wing(P); const [x, z] = g.well; const v = sub(g.axle, piv); const L = Math.hypot(...v); const y = (W.point(x, W.frac(x, z), true)[1] + W.point(x, W.frac(x, z), false)[1]) / 2 + g.lay[2]; let e = sub([x, y, z], piv); e = unit(e).map((k) => k * L); const d1 = sub(e, v); const d2 = sub(unit([Math.sin(g.lay[0]), -1, -Math.sin(g.lay[1])]), [1, 0, 0]);
  let n = unit(cross(d1, d2)); if (n[2] < 0) n = n.map((k) => -k); const flat = (a) => { const k = dot(a, n); return unit(add(a, n, -k)); }; const [a, b] = [flat(v), flat(e)]; const ang = Math.atan2(dot(cross(a, b), n), dot(a, b)); return { at: piv, axis: n, ang, back: spin(n, -ang, piv), up: spin(n, ang, piv), wheelUp: at(spin(n, ang, piv), g.axle) };
}

// 尾翼：固定面、舵面、舵面前緣的平衡、調整片
export function tails(P, M, A) {
  const { uv } = P; const q = P.stab; const T = stab(P); const N = 10; const K = 4; const hc = (s) => T.frac(s, q.hinge); const V = (s, c, up) => [...T.point(s, c, up), ...uv(up ? 'stabUR' : 'stabLR', T.dev(s, c, up), s)];
  const S1 = [q.from, ...q.at, q.elev[1]]; const S2 = [q.elev[1], ...q.tipAt, q.span]; const cut = (S, end, up) => grid(S.map((s) => chords(hc(s), N, K).slice(0, end).map((c) => V(s, c, up))), { flip: !up }); const all = []; for (const up of [true, false]) all.push(...cut(S1, N + 1, up), ...cut(S2, undefined, up)); A.pair(M.skin, smooth(all, 48), 'tail');
  const cove = (L, c) => (s) => { const [u, d] = [L.point(s, c(s), true), L.point(s, c(s), false)]; return [u, d]; }; A.pair(M.dark, smooth(grid(S1.map(cove(T, hc))), 30), 'tail');
  const surface = (L, name, S, c0, gap, way) => { const cz = (s) => c0(s) + gap / (L.te(s) - L.le(s)); const row = (s) => { const l = range(0, 1, K).map((t) => cz(s) + (1 - cz(s)) * t); const u = l.map((c) => [...L.point(s, c, true), ...uv(name[0], L.dev(s, c, true), s)]); const d = l.map((c) => [...L.point(s, c, false), ...uv(name[1], L.dev(s, c, false), s)]).reverse(); const [a, b] = [u[0], d.at(-1)]; const m = [0, 1, 2].map((k) => (a[k] + b[k]) / 2); m[2] -= Math.hypot(...sub(a, b)) * 0.3; const h = (p) => [mix(p[0], m[0], 0.5), mix(p[1], m[1], 0.5), mix(p[2], m[2], 0.7), p[3], p[4]]; return [...u, ...d, h(b), [...m, a[3], a[4]], h(a)]; }; const R = S.map(row); return smooth([...grid(R, { wrap: true, flip: way.flip }), ...face(R[0], way.a), ...face(R.at(-1), way.b)], 40); };
  const Se = [q.elev[0], ...q.at, q.elev[1] - 0.008]; const elev = surface(T, ['stabUR', 'stabLR'], Se, hc, 0.01, { a: [-1, 0, 0], b: [1, 0, 0] }); const eAt = [q.elev[0], q.y, q.hinge + 0.03]; A.joint('elev', { right: { at: eAt, axis: [1, 0, 0], min: -q.max, max: q.max, rate: 2 }, parts: new Map([[M.skin, elev]]) });
  { const s = q.elev[1]; const l = range(0, 1, K).map((t) => hc(s) + (1 - hc(s)) * t); A.pair(M.lining, smooth(face([...l.map((c) => T.point(s, c, true)), ...l.map((c) => T.point(s, c, false)).reverse().slice(1)], [-1, 0, 0]), 1), 'tail'); }
  // 垂尾
  const f = P.fin; const B = fin(P); const Vf = (y, c, up) => [...B.point(y, c, up), ...uv(up ? 'finR' : 'finL', B.dev(y, c, up), y)]; const [hy, hz] = f.horn; const h1 = (y) => B.frac(y, f.hinge); const h2 = (y) => B.frac(y, hz); const Ya = [f.y0, ...f.at, hy]; const top = f.tipAt.at(-1); const Yb = [hy, ...f.tipAt];
  const side = (Y, c0, up) => grid(Y.map((y) => range(0, 1, N).map((t) => Vf(y, c0(y) * t ** 1.7, up))), { flip: up }); const fx = []; for (const up of [true, false]) fx.push(...side(Ya, h1, up), ...side(Yb, h2, up)); const lid = (y, c0, c1, w) => { const l = range(c0, c1, 5); return face([...l.map((c) => B.point(y, c, true)), ...l.map((c) => B.point(y, c, false)).reverse()].filter((p, i, a) => i === 0 || Math.hypot(...sub(p, a[i - 1])) > 1e-5), w); };
  A.air(M.skin, smooth(fx, 48).map((t) => t.map((p) => p)), 'tail'); A.air(M.dark, smooth([...grid(Ya.map(cove(B, h1)), { flip: true }), ...grid(Yb.map(cove(B, h2)), { flip: true }), ...lid(hy, h2(hy), h1(hy), [0, 1, 0])], 30), 'tail'); A.air(M.skin, smooth(lid(top, 0.02, h2(top), [0, 1, 0]).map((t) => t.map((p) => [p[0], p[1], p[2], ...uv('finR', p[2], p[1]), 0, 0, 0])), 1), 'tail');
  const Yr = [f.foot, ...f.rudAt, hy + 0.008]; const Yt = [hy + 0.008, ...f.rudTip]; const way = { flip: true, a: [0, -1, 0], b: [0, 1, 0] }; const rud = [...surface(B, ['finR', 'finL'], Yr, h1, 0.01, way), ...surface(B, ['finR', 'finL'], Yt, h2, 0.01, way)];
  A.joint('rudR', { mid: { at: [0, f.foot, f.hinge + 0.03], axis: [0, 1, 0], min: -f.max, max: f.max, rate: 1.5 }, parts: new Map([[M.skin, rud]]) });
  return { T, B };
}
