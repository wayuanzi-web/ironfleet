// F/A-18E 的修補程式：照三視圖重做整架（最下面 default；外形數字在 fa18e-form.mjs）。
// 前半是別架飛機也在用的工具：splitPieces 把機身切成五塊（空中解體用）、moveParts、snap。
// 切法：先照原來的接縫分（網格本來就是很多個各自封閉的零件，整個零件歸給它所在的那一塊，一個三角形都不多），
// 只有跨過分界的大零件（機身、整片主翼）才切：放樣出來的（一圈一圈的）照現成的那一圈拆開（seam），一個三角形都不切開，只補斷口；
// 其他的用平面切、封口。整片用平面切會多約 12% 三角形。
// 注意：建置的快取鑰匙只算 <模型代號>.mjs；改這個函式要連另外幾個修補檔一起重建（npm run models -- write）。
import { ShapeUtils, Triangle, Vector2, Vector3 } from 'three';
import { find } from '../lib/doc.mjs';
import { remake } from '../lib/far.mjs';
import { flatten, slab, cap } from '../lib/cut.mjs';
import { material } from '../lib/mesh.mjs';
import { shade } from '../lib/geom.mjs';
import { Part, meshOfPart } from './fa18e-kit.mjs';
import { JOINT } from './fa18e-form.mjs';
import * as hull from './fa18e-hull.mjs';
import * as gear from './fa18e-gear.mjs';
import { cockpit, pilot, radar } from './fa18e-cockpit.mjs';
import { paint } from './fa18e-paint.mjs';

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

// ---------- F/A-18E：網格整套換掉 ----------
const SKIN = 'fa18e-skin';
async function skinOf(d) {
  const t = await paint(); const m = d.createMaterial('paint').setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(1).setRoughnessFactor(1).setExtras({ from: SKIN }); const tex = (n, b) => d.createTexture(`${SKIN}-${n}`).setImage(b).setMimeType('image/webp');
  m.setBaseColorTexture(tex('col', t.col)).setNormalTexture(tex('nrm', t.nrm)).setMetallicRoughnessTexture(tex('orm', t.orm)); m.setOcclusionTexture(m.getMetallicRoughnessTexture()); for (const i of [m.getBaseColorTextureInfo(), m.getNormalTextureInfo(), m.getMetallicRoughnessTextureInfo(), m.getOcclusionTextureInfo()]) i.setTexCoord(1); return m;
}
// 每一塊斷開以後，哪些會動的跟著它走
const OWNS = { nose: [], body: ['canopy', 'cockpit', 'gearN', 'gearML', 'gearMR', 'doorNL', 'doorNR', 'doorML', 'doorMR', 'lexSpL', 'lexSpR', 'hook'], wingL: ['lefIL', 'lefOL', 'flapL', 'ailL'], wingR: ['lefIR', 'lefOR', 'flapR', 'ailR'], tail: ['rudL', 'rudR', 'stabL', 'stabR', 'nozPetL', 'nozPetR'] };
export function shapes() { // 全部零件：{ fixed: 五塊各自的外殼, ends: 五塊的斷面, moving: 會動的 }
  const fixed = Object.fromEntries(Object.keys(OWNS).map((k) => [k, new Part()])); const ends = Object.fromEntries(Object.keys(OWNS).map((k) => [k, new Part()])); const moving = {};
  hull.body(fixed); hull.clearDuct(fixed.body); for (const s of [1, -1]) { hull.intake(fixed.body, s); hull.strake(fixed.body, s); } const swing = { gearN: [JOINT.gearN[1], 1.75], gearMR: [JOINT.gearMR[1], -1.55], gearML: [JOINT.gearML[1], 1.55] }; Object.assign(moving, gear.bays([fixed.body], swing)); // 先割輪艙門，再加別的
  fixed.body.take(gear.wells()); gear.belly1(fixed.tail, fixed.body); fixed.body.take(gear.nacelleRails()); hull.bits(fixed); fixed.nose.take(radar()); const main = gear.mainGear(); moving.gearN.take(gear.noseGear()); moving.gearMR.take(main); moving.gearML.mirror(main);
  for (const [s, k] of [[1, 'R'], [-1, 'L']]) { const { wing, stub, ...rest } = hull.wing(s); fixed[`wing${k}`].take(wing).take(gear.wingPylons(s)); fixed.body.take(stub); for (const n in rest) moving[`${n}${k}`] = rest[n]; const t = hull.tail(s); fixed.tail.take(t.fin); moving[`rud${k}`] = t.rud; moving[`stab${k}`] = t.stab; const z = hull.nozzle(s); fixed.tail.take(z.fix); moving[`nozPet${k}`] = z.pet; moving[`lexSp${k}`] = hull.spoiler(s); hull.rib(ends.body, s, 1); hull.rib(ends[`wing${k}`], s, -1); }
  const g = hull.glazing(); fixed.body.take(g.shield); moving.canopy = g.lid; moving.hook = gear.hook(); moving.cockpit = cockpit().take(pilot()); hull.frame(ends.body, hull.CUTS.nose, -1); hull.frame(ends.nose, hull.CUTS.nose, 1); hull.frame(ends.body, hull.CUTS.tail, 1); hull.frame(ends.tail, hull.CUTS.tail, -1); return { fixed, ends, moving };
}
// 遠距層由最細那一層減出來。LOD1 也要有五塊（僚機平常畫 LOD1，斷開時要換得過去）；patch.json 的 far 只做整架，所以在這裡做，做法和 plane/make.mjs 一樣。
// LOD1 沒有關節，舵面、起落架、座艙先併進它所在的那一塊再減。節點名稱全檔不能重複，只有網格層（〈名字〉_m）可以
const FAR = { lods: [16000, 7000, 4500], piece: 0.2 };
async function distant(d, L0, { fixed, ends, moving }, mesh) {
  const scene = d.getRoot().listScenes()[0]; const held = [];
  for (const k in fixed) {
    const all = new Part().take(fixed[k]).take(ends[k]); for (const n of OWNS[k]) all.take(moving[n]); const own = mesh(`far-${k}`, all); const n = d.createNode(`cut-${k}`).setMesh(own); scene.addChild(n); const tris = own.listPrimitives().reduce((t, p) => t + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0);
    await remake(d, [Math.round(tris * FAR.piece)], { root: `cut-${k}` }); n.dispose(); own.listPrimitives().forEach((p) => p.dispose()); own.dispose(); held.push([k, find(d, 'LOD1').setName(`far-${k}`)]);
  }
  await remake(d, FAR.lods, { one: true }); const L1 = find(d, 'LOD1'); const whole = L1.getMesh().setName('intact_m'); L1.setMesh(null).addChild(d.createNode('intact_m').setMesh(whole));
  for (const [k, n] of held) { scene.removeChild(n); n.getMesh().setName(`${k}_m`); L1.addChild(n.setName(`${k}_m`).setExtras({ piece: true })); }
  // 這時還沒烤接觸陰影與髒污，減面工具會先填滿白色；拿掉，讓管線對每一層重新烤
  for (const r of scene.listChildren()) if (/^LOD[1-9]$/.test(r.getName())) r.traverse((n) => { for (const p of n.getMesh()?.listPrimitives() || []) p.setAttribute('COLOR_0', null); });
}
export default async function (d) {
  const L0 = find(d, 'LOD0'); const { fixed, ends, moving } = shapes(); const old = { mat: d.getRoot().listMaterials(), tex: d.getRoot().listTextures(), mesh: d.getRoot().listMeshes() }; const skin = await skinOf(d); const mesh = (name, part, at) => meshOfPart(d, name, part, { at, skin });
  for (const n of d.getRoot().listNodes()) if (/^LOD[1-9]$/.test(n.getName())) n.dispose(); // 遠距層最後照新外形重做（distant）
  for (const [k, part] of Object.entries(moving)) {
    const n = find(d, k); if (!n) throw new Error(`原檔沒有 ${k}`); const J = JOINT[k]; const x = n.getExtras(); if (J && [['pivot', 0], ['axis', 1]].some(([e, i]) => !x[e] || x[e].some((v, q) => Math.abs(v - J[i][q]) > 2e-4))) throw new Error(`${k} 的轉軸和 fa18e-form.mjs 不一樣：patch.json 的 joint 要寫 at ${JSON.stringify(J[0])}、axis ${JSON.stringify(J[1])}，現在是 ${JSON.stringify([x.pivot, x.axis])}`);
    n.setTranslation(J ? J[0] : [0, 0, 0]).setMesh(mesh(k, part, J ? J[0] : [0, 0, 0]));
  }
  const whole = new Part(); for (const k in fixed) whole.take(fixed[k]); find(d, 'airframe').setName('intact').setMesh(mesh('intact', whole)); for (const k in fixed) L0.addChild(d.createNode(k).setMesh(mesh(k, new Part().take(fixed[k]).take(ends[k]))).setExtras({ piece: true, parts: OWNS[k] }));
  for (const m of old.mesh) m.dispose(); for (const m of old.mat) m.dispose(); for (const t of old.tex) t.dispose();
  await distant(d, L0, { fixed, ends, moving }, mesh);
}
