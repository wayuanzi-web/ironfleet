// F/A-18E 的修補程式：把機身切成五塊（空中解體用）。另外三架飛機也用這裡的 splitPieces。
// 切法：先照原來的接縫分（網格本來就是很多個各自封閉的零件，整個零件歸給它所在的那一塊，一個三角形都不多），
// 只有跨過分界的大零件（機身、整片主翼）才切：放樣出來的（一圈一圈的）照現成的那一圈拆開（seam），一個三角形都不切開，只補斷口；
// 其他的用平面切、封口。整片用平面切會多約 12% 三角形。
// 注意：建置的快取鑰匙只算 <模型代號>.mjs；改這個函式要連另外幾個修補檔一起重建（npm run models -- write）。
import { ShapeUtils, Triangle, Vector2, Vector3 } from 'three';
import { find } from '../lib/doc.mjs';
import { flatten, slab, cap } from '../lib/cut.mjs';
import { material } from '../lib/mesh.mjs';
import { shade } from '../lib/geom.mjs';

export function splitPieces(d, { node, boxes, assign = () => null, slack = 0.3, seam = false }) {
  const n = find(d, node); const par = n.getParentNode(); const tris = [];
  for (const p of n.getMesh().listPrimitives()) for (const t of flatten(p, n.getMatrix())) tris.push({ t, mat: p.getMaterial(), names: p.listSemantics() });
  // 同一個位置的頂點算同一點，連在一起的三角形是一個零件
  const ids = new Map(); const up = []; const top = (i) => (up[i] === i ? i : (up[i] = top(up[i])));
  const id = (p) => { const k = p.POSITION.map((x) => Math.round(x * 1000)).join(); if (!ids.has(k)) { ids.set(k, up.length); up.push(up.length); } return ids.get(k); };
  const tv = tris.map(({ t }) => t.map(id)); for (const [a, b, c] of tv) { up[top(a)] = top(b); up[top(b)] = top(c); }
  const groups = new Map(); tris.forEach((x, i) => { const k = top(tv[i][0]); (groups.get(k) || groups.set(k, []).get(k)).push(x); });
  const AX = { x: 0, y: 1, z: 2 }; const out = Object.fromEntries(Object.keys(boxes).map((k) => [k, { list: [], caps: [] }])); let open = 0;
  const inside = (p, slabs, tol) => slabs.every((s) => (s.min === undefined || p[AX[s.axis]] >= s.min - tol) && (s.max === undefined || p[AX[s.axis]] <= s.max + tol));
  for (const g of groups.values()) {
    const lo = [1e9, 1e9, 1e9]; const hi = [-1e9, -1e9, -1e9]; for (const { t } of g) for (const p of t) p.POSITION.forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
    const mid = lo.map((v, k) => (v + hi[k]) / 2);
    let piece = assign({ lo, hi, mid, n: g.length });
    if (!piece) piece = Object.keys(boxes).find((k) => inside(mid, boxes[k], 0) && inside(lo, boxes[k], slack) && inside(hi, boxes[k], slack)) || null;
    if (piece) { out[piece].list.push(...g); continue; }
    if (seam) { open += bySeam(g, boxes, out, inside); continue; }
    for (const [name, slabs] of Object.entries(boxes)) { // 一刀一刀切，切完馬上封口再切下一刀
      let list = g; let caps = [];
      for (const c of slabs) {
        const edges = { min: [], max: [] }; const cut = (t) => { const q = slab([t], c.axis, c.min, c.max); for (const k of ['min', 'max']) edges[k].push(...q.edges[k]); return q.tris; };
        list = list.flatMap((x) => cut(x.t).map((t) => ({ ...x, t }))); caps = caps.flatMap(cut);
        for (const k of ['min', 'max']) if (edges[k].length) { const q = cap(edges[k], c.axis, k); open += q.open; for (let i = 0; i < q.p.length; i += 9) caps.push([0, 3, 6].map((o) => ({ POSITION: q.p.slice(i + o, i + o + 3) }))); }
      }
      out[name].list.push(...list); out[name].caps.push(...caps);
    }
  }
  const buf = d.getRoot().listBuffers()[0];
  const prim = (list, names, mat) => { const at = new Map(); const v = []; const idx = []; for (const t of list) for (const p of t) { const k = names.map((s) => p[s].map((x) => x.toFixed(5)).join()).join('|'); let i = at.get(k); if (i === undefined) { i = v.length; at.set(k, i); v.push(p); } idx.push(i); }
    const q = d.createPrimitive().setMaterial(mat); for (const s of names) { const z = v[0][s].length; q.setAttribute(s, d.createAccessor().setType(z === 1 ? 'SCALAR' : `VEC${z}`).setArray(new Float32Array(v.flatMap((p) => p[s]))).setBuffer(buf)); }
    return q.setIndices(d.createAccessor().setType('SCALAR').setArray(v.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)).setBuffer(buf)); };
  let metal = null;
  for (const [name, { list, caps }] of Object.entries(out)) {
    if (!list.length) throw new Error(`切塊 ${name} 是空的`);
    const mesh = d.createMesh(name); const by = new Map(); for (const x of list) { const k = `${d.getRoot().listMaterials().indexOf(x.mat)}|${x.names.join()}`; (by.get(k) || by.set(k, []).get(k)).push(x); }
    for (const l of by.values()) mesh.addPrimitive(prim(l.map((x) => x.t), l[0].names, l[0].mat));
    if (caps.length) {
      const g = shade(caps.flatMap((t) => t.flatMap((p) => p.POSITION))); const { names } = list[0]; const ref = list[0].t[0]; const tr = [];
      for (let i = 0; i < g.idx.length; i += 3) tr.push([0, 1, 2].map((k) => { const v = g.idx[i + k]; return Object.fromEntries(names.map((s) => [s, s === 'POSITION' ? g.pos.slice(v * 3, v * 3 + 3) : s === 'NORMAL' ? g.nrm.slice(v * 3, v * 3 + 3) : new Array(ref[s].length).fill(s.startsWith('COLOR') ? 1 : 0.5)])); }));
      metal ||= material(d, 'metal', 'metal-bare'); mesh.addPrimitive(prim(tr, names, metal));
    }
    par.addChild(d.createNode(name).setMesh(mesh).setExtras({ piece: true }));
  }
  n.setName('intact'); n.getMesh().setName('intact');
  const count = (list) => list.reduce((t, x) => t + x.list.length + x.caps.length, 0);
  return { total: tris.length, pieces: count(Object.values(out)), open };
}

// 照現成的接縫拆：每個三角形照重心歸到一塊（不切開），各塊新露出來的邊串成圈補起來。補面的頂點就是原來的頂點，接得起來
function bySeam(g, boxes, out, inside) {
  const key = (p) => p.POSITION.map((x) => Math.round(x * 1000)).join(); const count = new Map(); const E = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const { t } of g) for (let i = 0; i < 3; i++) { const k = E(key(t[i]), key(t[(i + 1) % 3])); count.set(k, (count.get(k) || 0) + 1); }
  const mine = new Map();
  for (const x of g) { const mid = [0, 1, 2].map((k) => (x.t[0].POSITION[k] + x.t[1].POSITION[k] + x.t[2].POSITION[k]) / 3); const name = Object.keys(boxes).find((k) => inside(mid, boxes[k], 0)) || 'body'; (mine.get(name) || mine.set(name, []).get(name)).push(x); }
  let open = 0;
  for (const [name, list] of mine) {
    out[name].list.push(...list); const inn = new Map();
    for (const { t } of list) for (let i = 0; i < 3; i++) { const k = E(key(t[i]), key(t[(i + 1) % 3])); inn.set(k, (inn.get(k) || 0) + 1); }
    // 切出來的邊＝整個零件裡有兩邊、這一塊只拿到一邊的；方向反過來走，補面才朝外
    const next = new Map(); const pos = new Map();
    for (const { t } of list) for (let i = 0; i < 3; i++) { const [p, q] = [t[i], t[(i + 1) % 3]]; const [a, b] = [key(p), key(q)]; const k = E(a, b); if (inn.get(k) === 1 && count.get(k) > 1) { pos.set(a, p.POSITION); pos.set(b, q.POSITION); (next.get(b) || next.set(b, []).get(b)).push(a); } }
    for (const start of [...next.keys()]) while (next.get(start)?.length) {
      const loop = [start]; let at = next.get(start).pop(); while (at !== start && next.get(at)?.length) { loop.push(at); at = next.get(at).pop(); }
      if (at !== start || loop.length < 3) { open++; continue; }
      const P = loop.map((k) => pos.get(k)); const nrm = [0, 0, 0]; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; nrm[0] += (a[1] - b[1]) * (a[2] + b[2]); nrm[1] += (a[2] - b[2]) * (a[0] + b[0]); nrm[2] += (a[0] - b[0]) * (a[1] + b[1]); });
      const k = [0, 1, 2].reduce((m, i) => (Math.abs(nrm[i]) > Math.abs(nrm[m]) ? i : m), 0); const flat = P.map((a) => new Vector2(a[(k + 1) % 3], a[(k + 2) % 3])); const way = Math.sign(ShapeUtils.area(flat));
      for (const f of ShapeUtils.triangulateShape(flat, [])) { const s = Math.sign(ShapeUtils.area(f.map((i) => flat[i]))); out[name].caps.push((s && s !== way ? [f[0], f[2], f[1]] : f).map((i) => ({ POSITION: P[i] }))); }
    }
  }
  return open;
}

// 五塊的範圍：x＝左右分界、z0＝機鼻分界、z1＝機尾分界（主翼在 z1 之前）
export const five = (x, z0, z1) => ({
  body: [{ axis: 'x', min: -x, max: x }, { axis: 'z', min: z0, max: z1 }], wingL: [{ axis: 'x', max: -x }, { axis: 'z', max: z1 }], wingR: [{ axis: 'x', min: x }, { axis: 'z', max: z1 }],
  tail: [{ axis: 'z', min: z1 }], nose: [{ axis: 'x', min: -x, max: x }, { axis: 'z', max: z0 }],
});

// 把 from 節點上的某些三角形搬到別的節點（跟著那個舵面或座艙罩動）。
// group＝true 照連在一起的整個零件挑，false 一個三角形一個三角形挑；pick(三角形陣列) 回傳目標節點名或 null。
export function moveParts(d, from, pick, group = true) {
  const src = find(d, from); const own = (n) => (n.getMesh() ? n : n.listChildren().find((c) => c.getMesh()));
  const a = own(src); const buf = d.getRoot().listBuffers()[0]; const moved = new Map();
  for (const p of a.getMesh().listPrimitives()) {
    const tris = flatten(p, a.getWorldMatrix()); const ids = new Map(); const up = []; const top = (i) => (up[i] === i ? i : (up[i] = top(up[i])));
    const id = (v) => { const k = v.POSITION.map((x) => Math.round(x * 1000)).join(); if (!ids.has(k)) { ids.set(k, up.length); up.push(up.length); } return ids.get(k); };
    const tv = tris.map((t) => t.map(id)); for (const [x, y, z] of tv) { up[top(x)] = top(y); up[top(y)] = top(z); }
    const groups = new Map(); tv.forEach((v, i) => { const k = group ? top(v[0]) : i; (groups.get(k) || groups.set(k, []).get(k)).push(i); });
    const gone = new Set();
    for (const g of groups.values()) {
      const to = pick(g.map((i) => tris[i])); if (!to) continue;
      for (const i of g) gone.add(i); const key = `${to}|${d.getRoot().listMaterials().indexOf(p.getMaterial())}|${p.listSemantics().join()}`;
      const e = moved.get(key) || moved.set(key, { to, mat: p.getMaterial(), names: p.listSemantics(), tris: [] }).get(key); e.tris.push(...g.map((i) => tris[i]));
    }
    if (!gone.size) continue;
    const ix = p.getIndices(); const keep = []; tris.forEach((_, i) => { if (!gone.has(i)) for (let k = 0; k < 3; k++) keep.push(ix ? ix.getScalar(i * 3 + k) : i * 3 + k); });
    p.setIndices(d.createAccessor().setType('SCALAR').setArray(Uint32Array.from(keep)).setBuffer(buf));
  }
  for (const { to, mat, names, tris } of moved.values()) {
    const n = own(find(d, to)); const m = n.getWorldMatrix(); const at = [m[12], m[13], m[14]]; const size = m[0];
    if (Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[4]) > 1e-6) throw new Error(`${to} 有旋轉，搬不進去`);
    const v = tris.flat(); const q = d.createPrimitive().setMaterial(mat);
    for (const s of names) { const z = v[0][s].length; q.setAttribute(s, d.createAccessor().setType(z === 1 ? 'SCALAR' : `VEC${z}`).setArray(new Float32Array(v.flatMap((p) => (s === 'POSITION' ? p[s].map((c, k) => (c - at[k]) / size) : p[s])))).setBuffer(buf)); }
    n.getMesh().addPrimitive(q.setIndices(d.createAccessor().setType('SCALAR').setArray(Uint16Array.from(v.keys())).setBuffer(buf)));
  }
  return new Set([...moved.values()].map((x) => x.to));
}
// 原檔裡差一點沒貼上的小零件：整個零件平移到同一個網格最近的面上（多壓進去 1 公分）。
// pick({ lo, hi }) 挑哪些零件；回傳搬了幾個。
export function snap(d, pick) {
  let done = 0;
  for (const n of d.getRoot().listNodes()) {
    if (!n.getMesh()) continue; const m = n.getWorldMatrix(); const parts = []; const rest = [];
    for (const p of n.getMesh().listPrimitives()) {
      const tris = flatten(p, m); const ids = new Map(); const up = []; const top = (i) => (up[i] === i ? i : (up[i] = top(up[i])));
      const id = (v) => { const k = v.POSITION.map((x) => Math.round(x * 1000)).join(); if (!ids.has(k)) { ids.set(k, up.length); up.push(up.length); } return ids.get(k); };
      const tv = tris.map((t) => t.map(id)); for (const [x, y, z] of tv) { up[top(x)] = top(y); up[top(y)] = top(z); }
      const groups = new Map(); tv.forEach((v, i) => (groups.get(top(v[0])) || groups.set(top(v[0]), []).get(top(v[0]))).push(i));
      for (const g of groups.values()) {
        const pts = g.flatMap((i) => tris[i].map((v) => v.POSITION));
        const lo = [0, 1, 2].map((k) => Math.min(...pts.map((q) => q[k]))); const hi = [0, 1, 2].map((k) => Math.max(...pts.map((q) => q[k])));
        if (pick({ lo, hi })) parts.push({ p, verts: g.flatMap((i) => [0, 1, 2].map((k) => (p.getIndices() ? p.getIndices().getScalar(i * 3 + k) : i * 3 + k))), pts });
        else for (const i of g) rest.push(new Triangle(...tris[i].map((v) => new Vector3(...v.POSITION))));
      }
    }
    for (const { p, verts, pts } of parts) {
      let best = null; const at = new Vector3(); const q = new Vector3();
      for (const v of pts) { at.set(...v); for (const t of rest) { t.closestPointToPoint(at, q); const len = at.distanceTo(q); if (!best || len < best.len) best = { len, move: q.clone().sub(at) }; } }
      if (!best) throw new Error(`${n.getName()} 沒有別的面可以貼`);
      const step = best.move.multiplyScalar(1 + 0.01 / (best.len || 1)).divideScalar(m[0]); const pos = p.getAttribute('POSITION');
      for (const i of new Set(verts)) { const x = pos.getElement(i, []); pos.setElement(i, [x[0] + step.x, x[1] + step.y, x[2] + step.z]); }
      done++;
    }
  }
  return done;
}
// 放電刷（細桿）：原檔烘在機身上，舵面一轉就留在原地。用後緣那一端的位置認
const WICKS = [[5.6, 3.85, 'ail'], [4.4, 4.1, 'flap'], [3.65, 8.68, 'stab']]; // [離中線的距離, 前端 z, 哪一種舵面]
function wick(tris) {
  const p = tris.flat().map((v) => v.POSITION); const lo = [0, 1, 2].map((k) => Math.min(...p.map((q) => q[k]))); const hi = [0, 1, 2].map((k) => Math.max(...p.map((q) => q[k])));
  if (hi[0] - lo[0] > 0.05 || hi[1] - lo[1] > 0.05) return null; const x = (lo[0] + hi[0]) / 2;
  const w = WICKS.find(([ax, z]) => Math.abs(Math.abs(x) - ax) < 0.05 && Math.abs(lo[2] - z) < 0.05);
  return w ? `${w[2]}${x < 0 ? 'L' : 'R'}` : null;
}
export default function (d) {
  const got = moveParts(d, 'airframe', wick); if (got.size !== 6) throw new Error(`放電刷只找到 ${[...got]}`);
  // 放電刷在原檔裡離後緣 12～29 公分，貼回去（翼尖兩支跟著機翼）
  const rods = snap(d, ({ lo, hi }) => hi[0] - lo[0] < 0.05 && hi[1] - lo[1] < 0.05 && Math.abs(hi[2] - lo[2] - 0.28) < 0.02 && Math.abs(lo[0] + hi[0]) / 2 > 3);
  if (rods !== 16) throw new Error(`放電刷要貼 16 支（近層與 LOD1 各 8 支），找到 ${rods}`);
  // 兩片垂尾上的長條燈離垂尾 26 公分，貼回去
  const strips = snap(d, ({ lo, hi }) => Math.abs(hi[2] - lo[2] - 0.85) < 0.02 && hi[0] - lo[0] < 0.05 && lo[1] > 2);
  if (strips !== 8) throw new Error(`垂尾長條燈要貼 8 條（近層與 LOD1 各 4 條），找到 ${strips}`);
  splitPieces(d, { node: 'airframe', boxes: five(1.55, -6.6, 5), assign: ({ lo, hi, mid, n }) => {
    if (hi[1] > 2 && lo[2] > 1.5) return 'body'; // 兩片垂直尾翼的根部接在 z=5 之前的機身上，整片跟著機身
    if (Math.abs(mid[0]) > 0.5 && hi[1] < 0.45 && lo[1] > 0.15 && hi[2] < 0) return 'body'; // 翼前緣延伸面跟著機身
    if (n < 1000 && Math.abs(mid[0]) > 2) return mid[0] < 0 ? 'wingL' : 'wingR'; // 掛架、翼尖的小零件
    return null;
  } });
}
