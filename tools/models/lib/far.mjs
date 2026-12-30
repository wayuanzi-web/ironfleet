// 遠距層：從最細那一層重做。兩件事不能丟：輪廓（船身、機身）和「每一塊都接得到東西」。
// 先丟小零件，但大零件靠著的小零件留下來；細長的換成四角柱；減面以後再掃一次，離得近的貼回去，還是飄著的就拿掉。
// 匯入的船（remake）和自己做的船（shrink）用同一套。
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { apply, bbox, find, nodes, roots } from './doc.mjs';
import { shade } from './geom.mjs';
import { placesOf } from './mounts.mjs';
import { contacts, lumpIds, Sets, Tree } from './inspect/touch.mjs';
import { r } from './util.mjs';
await MeshoptSimplifier.ready;
const count = (a) => a.reduce((m, x) => Math.max(m, x), -1) + 1;
// 每一塊的大小與面積；p 每 9 個數字一個三角形
function sizes(p, lump, n) { const lo = new Float64Array(n * 3).fill(1e30); const hi = new Float64Array(n * 3).fill(-1e30); const area = new Float64Array(n); for (let t = 0; t < lump.length; t++) { const l = lump[t]; const i = t * 9; for (let k = 0; k < 9; k++) { const a = l * 3 + (k % 3); if (p[i + k] < lo[a]) lo[a] = p[i + k]; if (p[i + k] > hi[a]) hi[a] = p[i + k]; } const [a, b, c, d, e, f] = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2], p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]; area[l] += Math.hypot(b * f - c * e, c * d - a * f, a * e - b * d) / 2; } return { diag: Float64Array.from({ length: n }, (_, l) => Math.hypot(hi[l * 3] - lo[l * 3], hi[l * 3 + 1] - lo[l * 3 + 1], hi[l * 3 + 2] - lo[l * 3 + 2])), area }; }
const pack = (p, ok) => { const ts = []; for (let t = 0; t < p.length / 9; t++) if (ok(t)) ts.push(t); return ts; };
// 對角線小於 dropM 的零件丟掉；大零件靠它接到船身的留下。回傳留下來的三角形編號
export function thin(p, { dropM = 0, tol = 0.05, weld = 0.002 } = {}) {
  const lump = lumpIds(p, { weld }); const n = count(lump); const { diag, area } = sizes(p, lump, n); let main = 0; for (let l = 1; l < n; l++) if (area[l] > area[main]) main = l; const big = (l) => l === main || diag[l] >= dropM; const keep = new Uint8Array(n); const next = Array.from({ length: n }, () => []); for (const [a, b] of contacts(p, lump, tol)) { next[a].push(b); next[b].push(a); }
  // 從船身往外走，先走大零件：每一塊記得是誰接著它。大的留下，連同它一路接回船身的那幾塊
  const from = new Int32Array(n).fill(-1); const seen = new Uint8Array(n); seen[main] = 1; let ring = [main]; const later = []; while (ring.length || later.length) { if (!ring.length) { const l = later.shift(); if (seen[l]) continue; seen[l] = 1; ring = [l]; } const out = []; for (const l of ring) for (const o of next[l]) if (!seen[o]) { if (from[o] < 0) from[o] = l; if (big(o)) { from[o] = l; seen[o] = 1; out.push(o); } else later.push(o); } ring = out; }
  for (let l = 0; l < n; l++) if (seen[l] && big(l)) for (let q = l; q >= 0 && !keep[q]; q = from[q]) keep[q] = 1; return pack(p, (t) => keep[lump[t]]);
}
// 減面以後離開船身的一群：差得不多（≤ move，大塊的副油箱、旗子放寬到四倍）就整群貼回去，差太多才拿掉。直接改 p，回傳留下來的三角形編號
export function settle(p, { tol = 0.05, move = 0, weld = 0.002 } = {}) {
  const lump = lumpIds(p, { weld }); const n = count(lump); const { area } = sizes(p, lump, n); const U = new Sets(n); for (const [a, b] of contacts(p, lump, tol, { quick: true })) U.join(a, b); const sum = new Float64Array(n); for (let l = 0; l < n; l++) sum[U.top(l)] += area[l]; let main = 0; for (let l = 1; l < n; l++) if (sum[l] > sum[main]) main = l;
  const by = new Map(); for (let t = 0; t < lump.length; t++) { const k = U.top(lump[t]); (by.get(k) || by.set(k, []).get(k)).push(t); } const on = new Set([main]); const tree = new Tree(p); const wait = [...by.keys()].filter((k) => k !== main).sort((a, b) => sum[b] - sum[a]); let went = true; let moved = 0;
  while (move && went) { went = false; for (const k of wait) { if (on.has(k)) continue; let best = sum[k] > sum[main] * 0.004 ? move * 4 : move; let to = null; for (const t of by.get(k)) for (let c = 0; c < 9; c += 3) { const q = [p[t * 9 + c], p[t * 9 + c + 1], p[t * 9 + c + 2]]; tree.near(q, q, best, (o) => { if (!on.has(U.top(lump[o]))) return false; const h = foot(q, p, o * 9); const d = Math.hypot(h[0] - q[0], h[1] - q[1], h[2] - q[2]); if (d < best) { best = d; to = h.map((x, i) => x - q[i]); } return false; }); } if (!to) continue; for (const t of by.get(k)) for (let c = 0; c < 9; c++) p[t * 9 + c] += to[c % 3]; on.add(k); went = true; moved++; } }
  const keep = pack(p, (t) => on.has(U.top(lump[t]))); keep.moved = moved; return keep;
}
function foot(q, p, i) { // 三角形上離 q 最近的點
  const [a, b, c] = [0, 3, 6].map((k) => [p[i + k], p[i + k + 1], p[i + k + 2]]); const sub = (x, y) => x.map((v, k) => v - y[k]); const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; const ab = sub(b, a); const ac = sub(c, a); const aq = sub(q, a); const [d00, d01, d11, d20, d21] = [dot(ab, ab), dot(ab, ac), dot(ac, ac), dot(aq, ab), dot(aq, ac)]; const den = d00 * d11 - d01 * d01; if (den > 1e-12) { const v = (d11 * d20 - d01 * d21) / den; const w = (d00 * d21 - d01 * d20) / den; if (v >= 0 && w >= 0 && v + w <= 1) return a.map((x, k) => x + ab[k] * v + ac[k] * w); }
  let best = null; let m = Infinity; for (const [x, y] of [[a, b], [b, c], [c, a]]) { const d = sub(y, x); const l = dot(d, d); const t = l ? Math.min(1, Math.max(0, dot(sub(q, x), d) / l)) : 0; const h = x.map((v, k) => v + d[k] * t); const g = Math.hypot(...sub(q, h)); if (g < m) { m = g; best = h; } } return best;
}
// 細長的一塊（砲管、桅杆、橫桁）減面會被壓扁，輪廓就不見了：換成一根柱子。粗細從表面積量（不是外框），彎的、一整排欄杆這種外框比本身粗很多的不算，回 null。sides＝幾角柱；3 角的不封兩頭，只有 6 個三角形
export function bar(p, ts, { sides = 4 } = {}) {
  const m = [0, 0, 0]; let w = 0; const V = []; for (const t of ts) for (let c = 0; c < 9; c += 3) { const v = [p[t * 9 + c], p[t * 9 + c + 1], p[t * 9 + c + 2]]; V.push(v); for (let k = 0; k < 3; k++) m[k] += v[k]; w++; } for (let k = 0; k < 3; k++) m[k] /= w; const C = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const v of V) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] += (v[i] - m[i]) * (v[j] - m[j]);
  let a = [0.577, 0.578, 0.579]; for (let k = 0; k < 60; k++) { a = [0, 1, 2].map((i) => C[i * 3] * a[0] + C[i * 3 + 1] * a[1] + C[i * 3 + 2] * a[2]); const l = Math.hypot(...a); if (!l) return null; a = a.map((x) => x / l); } const up = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const X = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const nz = (u) => { const l = Math.hypot(...u); return u.map((x) => x / l); }; const b = nz(X(up, a)); const c = X(a, b);
  const R = [a, b, c].map((d) => { let lo = Infinity; let hi = -Infinity; for (const v of V) { const x = d[0] * v[0] + d[1] * v[1] + d[2] * v[2]; if (x < lo) lo = x; if (x > hi) hi = x; } return [lo, hi]; }); const L = R.map(([x, y]) => y - x); const thick = Math.max(L[1], L[2]); if (thick > L[0] * 0.18) return null;
  let area = 0; for (const t of ts) { const q = (k) => p[t * 9 + k]; const u = [q(3) - q(0), q(4) - q(1), q(5) - q(2)]; const v = [q(6) - q(0), q(7) - q(1), q(8) - q(2)]; area += Math.hypot(...X(u, v)) / 2; } const wide = area / L[0] / Math.PI; if (thick > wide * 1.9) return null; // wide＝換算成圓棍的直徑
  const mid = (k) => (R[k][0] + R[k][1]) / 2; const rad = (wide / 2) * (sides === 3 ? 1.35 : 1.2); const at = (i, k) => { const g = ((k + 0.5) / sides) * Math.PI * 2; const [y, z] = [mid(1) + Math.sin(g) * rad, mid(2) + Math.cos(g) * rad]; return [0, 1, 2].map((q) => a[q] * R[0][i] + b[q] * y + c[q] * z); };
  const out = []; for (let k = 0; k < sides; k++) { const n = (k + 1) % sides; out.push(...at(0, k), ...at(1, n), ...at(1, k), ...at(0, k), ...at(0, n), ...at(1, n)); } if (sides > 3) for (let k = 2; k < sides; k++) out.push(...at(0, 0), ...at(0, k), ...at(0, k - 1), ...at(1, 0), ...at(1, k - 1), ...at(1, k)); return { p: out, length: L[0], thick };
}
// 從外面 26 個方向看得到的三角形；包在裡面的（座艙底、機艙、甲板下）遠看用不到，不要佔面數。clear(t)＝那一片是玻璃：看得穿，後面的也算看得到
export function visible(p, { clear = () => false, px = 500 } = {}) {
  const n = p.length / 9; const seen = new Uint8Array(n); const b = bbox(p); const c = b.lo.map((x, k) => (x + b.hi[k]) / 2); const rad = Math.hypot(...b.size) / 2; const s = px / rad / 2; const W = px + 2; const z = new Float32Array(W * W); const eps = 2.5 / s; const q = new Float64Array(9);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    if (!i && !j && !k) continue; const l = Math.hypot(i, j, k); const d = [i / l, j / l, k / l]; const up = Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]; let u = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]]; const lu = Math.hypot(...u); u = u.map((x) => x / lu); const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; z.fill(-1e9);
    for (const pass of [0, 1]) for (let t = 0; t < n; t++) {
      if (pass ? seen[t] : clear(t)) continue; for (let m = 0; m < 9; m += 3) { const [x, y, w] = [p[t * 9 + m] - c[0], p[t * 9 + m + 1] - c[1], p[t * 9 + m + 2] - c[2]]; q[m] = (x * u[0] + y * u[1] + w * u[2] + rad) * s; q[m + 1] = (x * v[0] + y * v[1] + w * v[2] + rad) * s; q[m + 2] = x * d[0] + y * d[1] + w * d[2]; }
      const hit = (o, h) => { if (pass) { if (h >= z[o] - eps) seen[t] = 1; return seen[t]; } if (h > z[o]) z[o] = h; return false; }; const [x0, x1, y0, y1] = [Math.min(q[0], q[3], q[6]), Math.max(q[0], q[3], q[6]), Math.min(q[1], q[4], q[7]), Math.max(q[1], q[4], q[7])]; const det = (q[4] - q[7]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[1] - q[7]);
      if (pass && hit(Math.floor((q[1] + q[4] + q[7]) / 3) * W + Math.floor((q[0] + q[3] + q[6]) / 3), (q[2] + q[5] + q[8]) / 3)) continue; if (Math.abs(det) < 1e-9) continue;
      out: for (let y = Math.ceil(y0 - 0.5); y + 0.5 <= y1; y++) for (let x = Math.ceil(x0 - 0.5); x + 0.5 <= x1; x++) { const e = ((q[4] - q[7]) * (x + 0.5 - q[6]) + (q[6] - q[3]) * (y + 0.5 - q[7])) / det; const f = ((q[7] - q[1]) * (x + 0.5 - q[6]) + (q[0] - q[6]) * (y + 0.5 - q[7])) / det; if (e < 0 || f < 0 || e + f > 1) continue; if (hit(y * W + x, e * q[2] + f * q[5] + (1 - e - f) * q[8])) break out; }
    } } return pack(p, (t) => seen[t]);
}
// ---------- 連顏色、貼圖座標一起減面 ----------
const cross3 = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
// 最細那一層攤成角點：位置、顏色、貼圖座標、材質；小砲與細節零件照擺放表擺上去。切塊（piece）不算，平常畫的是整架
function corners(doc, root) {
  const p = []; const c = []; const uv = []; const mat = []; const mats = []; const R = find(doc, root); const grab = (n, M) => { const mesh = n.getMesh(); if (!mesh) return; for (const q of mesh.listPrimitives()) { const m = q.getMaterial(); let k = mats.indexOf(m); if (k < 0) k = mats.push(m) - 1; const [P, C, U] = ['POSITION', 'COLOR_0', 'TEXCOORD_1'].map((s) => q.getAttribute(s)); const I = q.getIndices(); const cnt = I ? I.getCount() : P.getCount(); const flip = cross3(M) < 0; const v = []; const tex = Boolean(m.getBaseColorTexture());
    for (let i = 0; i + 2 < cnt; i += 3) { mat.push(k); for (const j of flip ? [0, 2, 1] : [0, 1, 2]) { const x = I ? I.getScalar(i + j) : i + j; P.getElement(x, v); p.push(...apply(M, v)); if (C) { C.getElement(x, v); c.push(v[0], v[1], v[2]); } else c.push(1, 1, 1); if (tex && U) { U.getElement(x, v); uv.push(v[0], v[1]); } else uv.push(0, 0); } } } };
  const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  const go = (n, M = null) => { if (n.getExtras().piece) return; const w = n.getWorldMatrix(); grab(n, M ? mul(M, w) : w); n.listChildren().forEach((x) => go(x, M)); }; go(R);
  for (const [id, at, yaw, s] of placesOf(R.getExtras())) { const n = find(doc, `part_${id}`); if (!n) continue; const [a, b] = [Math.cos(yaw) * s, Math.sin(yaw) * s]; go(n, [a, 0, -b, 0, 0, s, 0, 0, b, 0, a, 0, ...at, 1]); } return { p, c, uv, mat, mats };
}
const take = (S, ts) => { const at = (a, n) => ts.flatMap((t) => a.slice(t * n, t * n + n)); return { p: at(S.p, 9), c: at(S.c, 9), uv: at(S.uv, 6), mat: ts.map((t) => S.mat[t]), mats: S.mats }; };
function reduce(S, target, { weldM, error, free = false }) {
  const ids = new Map(); const spot = new Map(); const pos = []; const att = []; const lock = []; const I = []; const kinds = []; const k = 1 / weldM; const n = S.mat.length; const seams = new Map();
  for (let i = 0; i < n * 3; i++) { const m = S.mat[Math.floor(i / 3)]; const key = [0, 1, 2].map((x) => Math.round(S.p[i * 3 + x] * k)).join(); if (!spot.has(key)) spot.set(key, S.p.slice(i * 3, i * 3 + 3)); const c = S.c.slice(i * 3, i * 3 + 3); const uv = S.uv.slice(i * 2, i * 2 + 2); const q = `${key}|${free ? '' : m}|${c.map((x) => Math.round(x * 24)).join()}|${free ? '' : uv.map((x) => Math.round(x * 2048)).join()}`; let v = ids.get(q); if (v === undefined) { v = pos.length / 3; ids.set(q, v); pos.push(...spot.get(key)); att.push(...c, ...uv); kinds.push(m); (seams.get(key) || seams.set(key, []).get(key)).push(v); } I.push(v); }
  // 材質交界、貼圖接縫不能跨過去併，不然船底漆會糊到上面；顏色接縫可以。free＝減完才上色的，都可以跨
  for (const l of seams.values()) { const f = l.some((v) => kinds[v] !== kinds[l[0]] || Math.hypot(att[v * 5 + 3] - att[l[0] * 5 + 3], att[v * 5 + 4] - att[l[0] * 5 + 4]) > 1e-3); for (const v of l) lock[v] = f && !free ? 2 : 0; }
  const T = []; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => pos.slice(I[i + j] * 3, I[i + j] * 3 + 3).join()); if (a !== b && b !== c && a !== c) T.push(I[i], I[i + 1], I[i + 2]); }
  let out = Uint32Array.from(T); let err = 0; if (out.length / 3 > target) { const P = new Float32Array(pos); const [o, e] = MeshoptSimplifier.simplifyWithAttributes(out, P, 3, new Float32Array(att), 5, free ? [0.05, 0.05, 0.05, 0, 0] : [0.1, 0.1, 0.1, 0.5, 0.5], Uint8Array.from(lock), target * 3, error, ['Permissive']); out = o; err = e * MeshoptSimplifier.getScale(P, 3); }
  const g = (a, w) => Array.from(out).flatMap((v) => a.slice(v * w, v * w + w)); const flat = g(att, 5); const c = []; const uv = []; for (let i = 0; i < flat.length; i += 5) { c.push(flat[i], flat[i + 1], flat[i + 2]); uv.push(flat[i + 3], flat[i + 4]); } const mat = []; for (let i = 0; i < out.length; i += 3) mat.push(kinds[out[i]]); return { S: { p: g(pos, 3), c, uv, mat, mats: S.mats }, err };
}
function meshFrom(doc, name, S, crease = 40) {
  const mesh = doc.createMesh(name); const buf = doc.getRoot().listBuffers()[0]; const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf); const g = shade(S.p, crease);
  for (const [m, M] of S.mats.entries()) { const ids = new Map(); const o = { p: [], n: [], c: [], u: [] }; const idx = []; for (let t = 0; t < S.mat.length; t++) if (S.mat[t] === m) for (let k = 0; k < 3; k++) { const i = t * 3 + k; const c = [...S.c.slice(i * 3, i * 3 + 3), 1].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255)); const u = S.uv.slice(i * 2, i * 2 + 2); const q = [g.idx[i], ...c, ...u.map((x) => x.toFixed(5))].join(); let v = ids.get(q); if (v === undefined) { v = o.p.length / 3; ids.set(q, v); const j = g.idx[i] * 3; o.p.push(...g.pos.slice(j, j + 3)); o.n.push(...g.nrm.slice(j, j + 3)); o.c.push(...c); o.u.push(...u); } idx.push(v); } if (!idx.length) continue;
    const prim = doc.createPrimitive().setMaterial(M).setAttribute('POSITION', acc('VEC3', new Float32Array(o.p))).setAttribute('NORMAL', acc('VEC3', new Float32Array(o.n))).setAttribute('COLOR_0', acc('VEC4', Uint8Array.from(o.c)).setNormalized(true)).setIndices(acc('SCALAR', o.p.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx))); if (M.getBaseColorTexture()) prim.setAttribute('TEXCOORD_1', acc('VEC2', new Float32Array(o.u))); mesh.addPrimitive(prim); } return mesh;
}
const glass = (S) => { const k = S.mats.map((m) => (m.getName ? m.getName() : m.kind) === 'glass'); return (t) => k[S.mat[t]]; };
// 一層一層做：第一層從最細那一層減，後面的都從第一層減（不從上一層，錯才不會累積）。S 的 mats 是什麼都可以，只拿來分辨「同不同材質」。lods＝每一層的三角形數
// last＝最遠一層減完面以後換材質（只留一種時用）：減的時候不必保護材質交界與貼圖接縫，減得比較準
export async function layers(S, lods, len, { last = null } = {}) {
  const tol = Math.max(0.05, len * 0.002); const weldM = Math.min(0.02, len / 5000); const out = []; let from = S;
  for (const [i, t] of lods.entries()) {
    const end = last && i === lods.length - 1; const src = from; const small = Math.min(2.5, len * [0.008, 0.02, 0.04][Math.min(i, 2)]); let a = take(src, thin(src.p, { dropM: small, tol })); a = take(a, visible(a.p, { clear: end ? undefined : glass(a) })); const by = new Map(); lumpIds(a.p, { weld: weldM }).forEach((l, k) => (by.get(l) || by.set(l, []).get(l)).push(k));
    // 柱子最多用掉一部分面數，不夠就先放看起來最大的（長 × 粗）
    const sides = i ? 3 : 4; const each = i ? 6 : 12; const poles = []; if (a.mat.length > t) for (const ts of by.values()) { if (ts.length < each) continue; const b = bar(a.p, ts, { sides }); if (b && b.length >= small && b.thick < len * 0.015) poles.push({ ...b, ts }); } poles.sort((x, y) => y.length * y.thick - x.length * x.thick); poles.length = Math.min(poles.length, Math.floor((t * (i ? 0.2 : 0.4)) / each)); const gone = new Set(poles.flatMap((b) => b.ts));
    let { S: b, err } = reduce(take(a, pack(a.p, (k) => !gone.has(k))), t - poles.length * each, { weldM, error: i ? 0.05 : 0.02, free: end });
    for (const q of poles) { const [k] = q.ts; const sum = [0, 0, 0]; for (const x of q.ts) for (let c = 0; c < 9; c++) sum[c % 3] += a.c[x * 9 + c]; const col = sum.map((v) => v / q.ts.length / 3); for (const v of q.p) b.p.push(v); for (let v = 0; v < each * 3; v++) { b.c.push(...col); b.uv.push(a.uv[k * 6], a.uv[k * 6 + 1]); } for (let v = 0; v < each; v++) b.mat.push(a.mat[k]); }
    if (end) b = await last(b, a); const on = settle(b.p, { tol, move: Math.max(tol, len * 0.01) }); const c = take(b, on); if (!i) from = c; out.push({ S: c, tris: c.mat.length, bars: poles.length, moved: on.moved, floating: b.mat.length - c.mat.length, errorM: r(err, 3) });
  } return out;
}
// 自己做的模型：湯清單 → 每一層的湯清單
export async function shrink(list, lods, len) {
  const mats = []; const p = []; const mat = []; for (const s of list) { const k = `${s.kind}|${s.lib || ''}`; let m = mats.findIndex((x) => x.k === k); if (m < 0) m = mats.push({ k, kind: s.kind, lib: s.lib }) - 1; for (const x of s.p) p.push(x); for (let i = 0; i < s.p.length; i += 9) mat.push(m); }
  return (await layers({ p, c: new Array(p.length).fill(1), uv: new Array((p.length / 3) * 2).fill(0), mat, mats }, lods, len)).map(({ S, ...log }) => ({ ...log, soups: S.mats.map(({ kind, lib }, m) => ({ kind, lib, p: S.mat.flatMap((x, t) => (x === m ? S.p.slice(t * 9, t * 9 + 9) : [])) })).filter((s) => s.p.length) }));
}
// 三角形裡均勻取點的重心座標：m＝一邊幾點
const grid = (m) => { const h = m * 2 + 1; const out = []; for (let a = 1; a < h; a += 2) for (let b = 1; a + b < h; b += 2) out.push([a / h, b / h, 1 - (a + b) / h]); return out; };
// 顏色最花的先切：一個三角形裡取幾點（大的取密一點，小標誌才不會漏掉），離「最多數的那個顏色」遠的佔越多、面越大，越先切。
// 從哪裡切：還很長的先從最長邊對切（不然會切成一根一根的尖刺）；夠短了就三個角各試九條線，挑切完兩邊各自最乾淨的，邊界才會貼著標誌的邊；都沒有比較好（標誌整個在中間）就從最長邊對切。回傳新的面，和每一面要用的那幾點顏色
function split(S, dots, srgb, add, big) {
  const most = (near, l) => { let best = l[0]; let m = 0; for (const i of l) { let n = 0; for (const j of l) if (near[i][j]) n++; if (n > m) { m = n; best = i; } } return [best, m]; };
  const look = (p, c) => { const { at, colors } = dots(p); const eye = colors.map((q) => q.map(srgb)); const near = eye.map((x) => eye.map((y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 48)); const [best, n] = most(near, [...at.keys()]); const u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]]; const v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]]; const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; return { p, c, at, near, miss: at.length - n, colors: colors.filter((_, i) => near[best][i]), odd: (area * (at.length - n)) / at.length }; };
  const side = (x, i) => Math.hypot(...[0, 1, 2].map((q) => x.p[i * 3 + q] - x.p[((i + 1) % 3) * 3 + q])); const longest = (x) => [0, 1, 2].reduce((m, i) => (side(x, i) > side(x, m) ? i : m), 0); const where = ({ at, near, miss, ...x }) => { const m = longest(x); if (side(x, m) > big) return [m, 0.5]; let best = miss * 0.8; let cut = null; for (let e = 0; e < 3; e++) for (let k = 1; k < 10; k++) { const f = (e + 1) % 3; const t = k / 10; const L = [[], []]; at.forEach((w, i) => L[w[f] < t * (w[e] + w[f]) ? 0 : 1].push(i)); if (!L[0].length || !L[1].length) continue; const s = L.reduce((q, l) => q + l.length - most(near, l)[1], 0) + at.length * 0.06 * Math.abs(t - 0.5); if (s < best) { best = s; cut = [e, t]; } } return cut || [m, 0.5]; };
  const all = S.mat.map((_, t) => look(S.p.slice(t * 9, t * 9 + 9), S.c.slice(t * 9, t * 9 + 9)));
  for (let k = 0; k < add; k++) { let w = 0; for (let i = 1; i < all.length; i++) if (all[i].odd > all[w].odd) w = i; const x = all[w]; if (x.odd < 1e-4) break;
    const [e, t] = where(x); const f = (e + 1) % 3; const o = (e + 2) % 3; const at = (a, i) => a.slice(i * 3, i * 3 + 3); const mid = (a) => [0, 1, 2].map((q) => a[e * 3 + q] * (1 - t) + a[f * 3 + q] * t); const two = (a) => { const h = mid(a); return [[...at(a, e), ...h, ...at(a, o)], [...h, ...at(a, f), ...at(a, o)]]; }; const [P, C] = [two(x.p), two(x.c)]; all[w] = look(P[0], C[0]); all.push(look(P[1], C[1])); }
  return { S: { ...S, p: all.flatMap((x) => x.p), c: all.flatMap((x) => x.c) }, colors: all.map((x) => x.colors) };
}
// 會很多份一起擺的（驅逐艦、飛機），最遠一層只准一種材質：減完面以後，每個三角形到減面前的模型上找最近的面、取平均色，變成一格色票（色票之後由 swatch 併成一張小圖）。頂點顏色不動
// fine＝{ add 最多多切出幾個三角形, glass 玻璃畫成什麼顏色 }：一個三角形跨過標誌、色帶、窗框時平均會糊成一片，先從最花的那幾個切開，再用佔最多的那個顏色。沒寫就照舊
async function plain(doc, S, src, fine = null) {
  const lin = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); const srgb = (x) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055); const img = await Promise.all(src.mats.map(async (m) => { const t = m.getBaseColorTexture()?.getImage(); if (!t) return null; const { data, info } = await sharp(Buffer.from(t)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; }));
  const tree = new Tree(src.p); const wrap = (x, n) => Math.min(n - 1, Math.floor((x - Math.floor(x)) * n)); const face = (p, i) => { const [a, b, c, d, e, f] = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2], p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]; const n = [b * f - c * e, c * d - a * f, a * e - b * d]; const l = Math.hypot(...n) || 1; return n.map((x) => x / l); }; const step = Math.max(...bbox(src.p).size) * 0.01; const mats = []; const ids = new Map();
  const color = (v, n) => { // 最近的那一面，同一側的優先（翅膀上下兩面靠得很近）
    let best = Infinity; let t = -1; let at = null; for (let r_ = step; t < 0 && r_ < step * 200; r_ *= 3) tree.near(v, v, r_, (o) => { const h = foot(v, src.p, o * 9); const g = face(src.p, o * 9); const d = Math.hypot(h[0] - v[0], h[1] - v[1], h[2] - v[2]) + (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0.3 ? step * 2 : 0); if (d < best) { best = d; t = o; at = h; } return false; }); if (t < 0) return [0.5, 0.5, 0.5];
    const f = src.mats[src.mat[t]].getBaseColorFactor(); if (fine?.glass && f[3] < 1) return fine.glass; const q = img[src.mat[t]]; if (!q) return f.slice(0, 3); const P = [0, 3, 6].map((k) => [src.p[t * 9 + k], src.p[t * 9 + k + 1], src.p[t * 9 + k + 2]]); const area = (a, b, c) => { const x = face([...a, ...b, ...c], 0); const y = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const z = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return Math.abs((y[1] * z[2] - y[2] * z[1]) * x[0] + (y[2] * z[0] - y[0] * z[2]) * x[1] + (y[0] * z[1] - y[1] * z[0]) * x[2]); }; const w = [area(at, P[1], P[2]), area(P[0], at, P[2]), area(P[0], P[1], at)]; const sum = w[0] + w[1] + w[2] || 1; const [x, y] = [0, 1].map((k) => (w[0] * src.uv[t * 6 + k] + w[1] * src.uv[t * 6 + 2 + k] + w[2] * src.uv[t * 6 + 4 + k]) / sum); const o = (wrap(y, q.h) * q.w + wrap(x, q.w)) * 4; return [0, 1, 2].map((k) => lin(q.data[o + k] / 255) * f[k]); };
  const dots = (p, i, at = grid(4)) => { const n = face(p, i); return at.map((w) => color([0, 1, 2].map((k) => w[0] * p[i + k] + w[1] * p[i + 3 + k] + w[2] * p[i + 6 + k]), n)); };
  const paint = (rgb) => { const s = rgb.map((x) => Math.min(255, Math.round(srgb(x) / 5) * 5)); const key = s.join(); if (!ids.has(key)) ids.set(key, mats.push(doc.createMaterial('paint').setBaseColorFactor([...s.map((x) => lin(x / 255)), 1]).setRoughnessFactor(0.8).setMetallicFactor(0).setExtras({ lib: 'far' })) - 1); return ids.get(key); };
  const mean = (l) => [0, 1, 2].map((k) => l.reduce((q, c) => q + c[k], 0) / l.length);
  if (fine) { const many = (p) => Math.min(12, Math.max(6, Math.ceil(Math.max(...[0, 1, 2].map((i) => Math.hypot(...[0, 1, 2].map((k) => p[i * 3 + k] - p[((i + 1) % 3) * 3 + k])))) / step / 2))); const cut = split(S, (p) => { const at = grid(many(p)); return { at, colors: dots(p, 0, at) }; }, srgb, fine.add, step * 7); const mat = cut.colors.map((l) => paint(mean(l))); return { ...cut.S, uv: new Array(mat.length * 6).fill(0), mat, mats }; }
  const mat = S.mat.map((_, t) => paint(mean(dots(S.p, t * 9))));
  return { ...S, uv: S.uv.map(() => 0), mat, mats };
}
// 匯入的模型：doc 裡的 LOD1、LOD2… 全部換成從 LOD0 重做的。one＝最遠一層只留一種材質；fine 見 plain。回傳每一層做成幾個、丟掉幾個，和新節點的名字
export async function remake(doc, lods, { root = 'LOD0', one = false, fine = null } = {}) {
  const S = corners(doc, root); for (const n of [...roots(doc)]) if (/^LOD[1-9]$/.test(n.getName())) for (const { node } of [...nodes(doc, [n])].reverse()) node.dispose(); const log = [];
  for (const [i, { S: s, ...l }] of (await layers(S, lods, Math.max(...bbox(S.p).size), { last: one ? (x, src) => plain(doc, x, src, fine) : null })).entries()) { const name = `LOD${i + 1}`; doc.getRoot().listScenes()[0].addChild(doc.createNode(name).setMesh(meshFrom(doc, name, s))); log.push({ name, ...l }); }
  for (const m of doc.getRoot().listMaterials()) if (m.getExtras().lib === 'far' && m.listParents().length < 2) m.dispose(); return log;
}
