// 湯 → glTF 網格、貼圖座標、頂點顏色、管線自己的合併、遠距層。
import { Rays, shade } from './geom.mjs';
import { kindOf } from './names.mjs';
import { apply, nodes, triangles } from './doc.mjs';

export const UV0 = { ship: 0.25, sub: 0.25, land: 1, air: 1, fixed: 0.25 }; // 1 公尺＝幾個單位
// 顏色寫 sRGB（0–1），放進模型檔時換成線性
export const linear = (c) => c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
const LOOK = { hull: [[0.42, 0.45, 0.47], 0.63, 0], deck: [[0.55, 0.48, 0.38], 0.87, 0], paint: [[0.42, 0.45, 0.47], 0.63, 0], metal: [[0.55, 0.55, 0.55], 0.4, 1],
  glass: [[0.05, 0.06, 0.07], 0.07, 0], rubber: [[0.05, 0.05, 0.05], 0.9, 0], canvas: [[0.6, 0.57, 0.48], 0.9, 0], emissive: [[1, 1, 1], 0.6, 0] };
// 同一種材質換一個底色（船底漆、水線帶）：先各自一份，整理時 swatch 併回同一種
const TINT = new WeakMap();
function tinted(doc, kind, lib, tint) {
  if (!tint) return material(doc, kind, lib); const have = doc.getRoot().listMaterials().find((m) => m.getName() === kind && (m.getExtras().lib || null) === lib && TINT.get(m) === tint.id); if (have) return have;
  const base = material(doc, kind, lib); const m = base.clone().setBaseColorFactor([...linear(tint.srgb.map((x) => x / 255)), 1]); TINT.set(m, tint.id); return m;
}
export function material(doc, kind, lib = null) {
  const have = doc.getRoot().listMaterials().find((m) => m.getName() === kind && (m.getExtras().lib || null) === lib && !m.getBaseColorTexture() && !TINT.has(m)); if (have) return have;
  const [c, ro, me] = LOOK[kind]; const m = doc.createMaterial(kind).setBaseColorFactor([...linear(c), 1]).setRoughnessFactor(ro).setMetallicFactor(me);
  if (kind === 'emissive') m.setEmissiveFactor([1, 1, 1]); if (lib) m.setExtras({ lib }); return m;
}
const buf = (doc) => doc.getRoot().listBuffers()[0] || doc.createBuffer();
const acc = (doc, type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf(doc));

// UV0：照最貼近的軸平鋪，公尺制；朝上的面 U 沿著船身，木甲板才會順著鋪。UV1：整個模型一張，六面固定公式投影（左、右、上、下、前、後），同一個外框就一定同一組座標
export const uv0At = (p, n, k) => { const [a, b, c] = n.map(Math.abs); return a >= b && a >= c ? [p[2] * k, p[1] * k] : b >= c ? [p[2] * k, p[0] * k] : [p[0] * k, p[1] * k]; };
const CELL = { px: [0, 0, 1, 0.25], nx: [0, 0.25, 1, 0.25], py: [0, 0.5, 1, 0.25], ny: [0, 0.75, 0.6, 0.25], pz: [0.6, 0.75, 0.2, 0.25], nz: [0.8, 0.75, 0.2, 0.25] };
export function uv1At(p, n, box) {
  const [a, b, c] = n.map(Math.abs); const f = [0, 1, 2].map((k) => (p[k] - box.lo[k]) / (box.size[k] || 1));
  const [cell, u, v] = a >= b && a >= c ? [n[0] > 0 ? 'px' : 'nx', f[2], 1 - f[1]] : b >= c ? [n[1] > 0 ? 'py' : 'ny', f[2], f[0]] : [n[2] > 0 ? 'pz' : 'nz', f[0], 1 - f[1]];
  const [x, y, w, h] = CELL[cell]; const pad = 0.004; const cl = (t) => Math.min(1, Math.max(0, t));
  return [x + pad + cl(u) * (w - 2 * pad), y + pad + cl(v) * (h - 2 * pad)];
}
export function primitive(doc, s, crease = 40) {
  const g = shade(s.p, crease); const n = g.pos.length / 3;
  return doc.createPrimitive().setMaterial(material(doc, s.kind, s.lib)).setAttribute('POSITION', acc(doc, 'VEC3', new Float32Array(g.pos))).setAttribute('NORMAL', acc(doc, 'VEC3', new Float32Array(g.nrm)))
    .setIndices(acc(doc, 'SCALAR', n > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx)));
}
export function meshOf(doc, name, list, crease) {
  const m = doc.createMesh(name); for (const s of list) if (s.p.length) for (const p of s.paint ? painted(doc, s, crease) : [primitive(doc, s, crease)]) m.addPrimitive(p); return m;
}
// 一片裡有好幾種漆：法線照整片算，再照顏色拆開，接縫才不會看起來有一道折線
function painted(doc, s, crease = 40) {
  const g = shade(s.p, crease);
  return s.tints.flatMap((tint, c) => {
    const at = new Map(); const pos = []; const nrm = []; const idx = []; s.paint.forEach((x, t) => { if (x !== c) return; for (let k = 0; k < 3; k++) { const i = g.idx[t * 3 + k]; let v = at.get(i); if (v === undefined) { v = pos.length / 3; at.set(i, v); for (let q = 0; q < 3; q++) { pos.push(g.pos[i * 3 + q]); nrm.push(g.nrm[i * 3 + q]); } } idx.push(v); } }); if (!idx.length) return [];
    return [doc.createPrimitive().setMaterial(tinted(doc, s.kind, s.lib, tint)).setAttribute('POSITION', acc(doc, 'VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc(doc, 'VEC3', new Float32Array(nrm))).setIndices(acc(doc, 'SCALAR', pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)))];
  });
}

// 補上 UV0、UV1（已經有的不動）
export function fillUv(doc, box, scale, { only = null } = {}) {
  const seen = new Set();
  for (const { node } of nodes(doc)) {
    const mesh = node.getMesh(); if (!mesh || seen.has(mesh) || (only && !only(node))) continue; seen.add(mesh);
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION'); const N = prim.getAttribute('NORMAL'); const cnt = P.getCount(); const p = []; const nn = [];
      const need0 = !prim.getAttribute('TEXCOORD_0'); const need1 = !prim.getAttribute('TEXCOORD_1'); if (!need0 && !need1) continue;
      const a = new Float32Array(cnt * 2); const b = new Float32Array(cnt * 2);
      for (let i = 0; i < cnt; i++) {
        P.getElement(i, p); N.getElement(i, nn); const w = apply(m, p); const o = apply(m, [0, 0, 0]); const d = apply(m, nn).map((x, k) => x - o[k]);
        a.set(uv0At(p, nn, scale), i * 2); b.set(uv1At(w, d, box), i * 2);
      }
      if (need0) prim.setAttribute('TEXCOORD_0', acc(doc, 'VEC2', a)); if (need1) prim.setAttribute('TEXCOORD_1', acc(doc, 'VEC2', b));
    }
  }
}
// 頂點顏色 R＝接觸陰影、G＝髒污、B＝磨損。同一個根底下的東西互相遮
// only＝只補這幾片（其餘的照樣擋光）
export function bakeColor(doc, root, { rays = 24, reach = 4, only = null } = {}) {
  if (only && ![...nodes(doc, [root])].some(({ node }) => node.getMesh()?.listPrimitives().some((p) => only.has(p)))) return; const tree = new Rays(triangles(root)); const dirs = Array.from({ length: rays }, (_, i) => { const y = (i + 0.5) / rays; const s = Math.sqrt(1 - y * y); const t = i * 2.399963229728653; return [Math.cos(t) * s, y, Math.sin(t) * s]; });
  const done = new Set();
  const go = (node) => {
    const mesh = node.getMesh(); const m = node.getWorldMatrix();
    if (mesh && !done.has(mesh)) {
      done.add(mesh);
      for (const prim of mesh.listPrimitives()) {
        if (only && !only.has(prim)) continue;
        const P = prim.getAttribute('POSITION'); const N = prim.getAttribute('NORMAL'); const cnt = P.getCount(); const c = new Uint8Array(cnt * 4); const p = []; const nn = []; const cache = new Map(); const edge = new Map();
        for (let i = 0; i < cnt; i++) { P.getElement(i, p); const k = p.map((x) => x.toFixed(3)).join(); edge.set(k, (edge.get(k) || 0) + 1); }
        for (let i = 0; i < cnt; i++) {
          P.getElement(i, p); N.getElement(i, nn); const k = p.map((x) => x.toFixed(3)).join(); const kk = `${k}|${nn.map((x) => x.toFixed(2)).join()}`; let ao = cache.get(kk);
          if (ao === undefined) {
            const w = apply(m, p); const o = apply(m, [0, 0, 0]); const d = apply(m, nn).map((x, j) => x - o[j]); const from = w.map((x, j) => x + d[j] * 0.02); let open = 0; let sum = 0;
            for (const q of dirs) { const f = [0, 1, 2].map((j) => q[j]); const c0 = f[0] * d[0] + f[1] * d[1] + f[2] * d[2]; const dir = c0 < 0 ? f.map((x, j) => x - 2 * c0 * d[j]) : f; const cw = Math.abs(c0); sum += cw; if (!tree.hit(from, dir, reach)) open += cw; }
            ao = sum ? open / sum : 1; cache.set(kk, ao);
          }
          c.set([Math.round(255 * (0.35 + 0.65 * ao)), Math.round(255 * Math.min(1, (1 - ao) * 0.7 + (nn[1] > 0.7 ? 0.15 : 0.05))), Math.round(255 * Math.min(1, (edge.get(k) > 1 ? 0.75 : 0.3) * ao)), 255], i * 4);
        }
        prim.setAttribute('COLOR_0', acc(doc, 'VEC4', c).setNormalized(true));
      }
    }
    node.listChildren().forEach(go);
  };
  go(root);
}

// ---------- 管線自己的合併（不用 gltf-transform join：它會弄丟空節點與附加資料，而且不報錯） ----------
const DFLT = { NORMAL: [0, 1, 0], TEXCOORD_0: [0, 0], TEXCOORD_1: [0, 0], COLOR_0: [1, 1, 1, 1] }; const TYPE = { 2: 'VEC2', 3: 'VEC3', 4: 'VEC4' };
export function weld(doc, list, mats) { // list：同材質的 primitive；mats：各自要先乘的矩陣（null＝不用）
  const names = [...new Set(list.flatMap((p) => p.listSemantics()))]; const total = list.reduce((t, p) => t + p.getAttribute('POSITION').getCount(), 0); const out = doc.createPrimitive().setMaterial(list[0].getMaterial());
  for (const a of names) {
    const size = Math.max(...list.map((p) => p.getAttribute(a)?.getElementSize() || 0)); const arr = new Float32Array(total * size); let at = 0; const v = [];
    list.forEach((p, k) => {
      const s = p.getAttribute(a); const n = p.getAttribute('POSITION').getCount(); const m = mats[k];
      for (let i = 0; i < n; i++, at += size) {
        if (!s) { arr.set((DFLT[a] || new Array(size).fill(0)).slice(0, size), at); continue; }
        s.getElement(i, v); let w = v.slice(0, s.getElementSize()); if (s.getElementSize() < size) w = [...w, 1];
        if (m && a === 'POSITION') w = apply(m, w); if (m && a === 'NORMAL') { const o = apply(m, [0, 0, 0]); const q = apply(m, w).map((x, j) => x - o[j]); const l = Math.hypot(...q) || 1; w = q.map((x) => x / l); }
        arr.set(w, at);
      }
    });
    out.setAttribute(a, acc(doc, TYPE[size], arr));
  }
  const idx = []; let base = 0;
  for (const p of list) { const ix = p.getIndices(); const n = p.getAttribute('POSITION').getCount(); const c = ix ? ix.getCount() : n; for (let i = 0; i < c; i++) idx.push(base + (ix ? ix.getScalar(i) : i)); base += n; }
  return out.setIndices(acc(doc, 'SCALAR', total > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
}
// 顏色不同、質感相同、沒有貼圖的材質 → 一個材質加一張小色票，UV1 指到自己那一格
// 圖可以同時壓，寫進檔案要照分組的順序：先壓完的先寫，同一份來源每次的檔就不一樣
export async function swatch(doc, png) {
  const groups = new Map();
  for (const m of doc.getRoot().listMaterials()) {
    if (m.getBaseColorTexture() || m.getNormalTexture() || m.getAlphaMode() !== 'OPAQUE' || m.getName() === 'emissive' || m.getName() === 'glass') continue;
    const k = [m.getName(), m.getExtras().lib || '', m.getRoughnessFactor().toFixed(2), m.getMetallicFactor().toFixed(2), m.getDoubleSided()].join('|'); (groups.get(k) || groups.set(k, []).get(k)).push(m);
  }
  const jobs = []; let no = 0;
  for (const g of groups.values()) {
    if (g.length < 2) continue; const n = g.length; const px = 4; const data = Buffer.alloc(n * px * px * 4);
    g.forEach((m, i) => { const c = m.getBaseColorFactor(); const e = c.slice(0, 3).map((x) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)));
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) data.set([...e, 255], (y * n * px + i * px + x) * 4); });
    const keep = g[0]; const from = g.map((m) => m.getExtras().from).filter(Boolean);
    const id = no++; const pending = png(data, n * px, px);
    jobs.push([pending, (image) => {
      const t = doc.createTexture(`swatch-${keep.getName()}-${id}`).setImage(image).setMimeType('image/webp');
      for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
        const i = g.indexOf(p.getMaterial()); if (i < 0) continue; const c = p.getAttribute('POSITION').getCount(); const uv = new Float32Array(c * 2); for (let k = 0; k < c; k++) uv.set([(i + 0.5) / n, 0.5], k * 2);
        p.setAttribute('TEXCOORD_1', acc(doc, 'VEC2', uv)).setMaterial(keep);
      }
      keep.setBaseColorFactor([1, 1, 1, 1]).setBaseColorTexture(t).setExtras({ ...keep.getExtras(), ...(from.length && { from: from.join('+') }) }); keep.getBaseColorTextureInfo().setTexCoord(1);
      g.slice(1).forEach((m) => m.dispose());
    }]);
  }
  const images = await Promise.all(jobs.map(([p]) => p)); jobs.forEach(([, put], i) => put(images[i]));
}
export function mergeStatic(doc, { moving = new Set() } = {}) {
  const merged = {};
  const byMaterial = (list, mats) => { const g = new Map(); list.forEach((p, i) => { const k = p.getMaterial(); (g.get(k) || g.set(k, []).get(k)).push([p, mats[i]]); }); return [...g.values()].map((x) => (x.length === 1 && !x[0][1] ? x[0][0] : weld(doc, x.map((y) => y[0]), x.map((y) => y[1])))); };
  // 一、同一個節點裡同材質的併成一片
  for (const mesh of doc.getRoot().listMeshes()) {
    const list = mesh.listPrimitives(); if (list.some((p) => p.listTargets().length)) continue; const out = byMaterial(list, list.map(() => null));
    if (out.length < list.length) { list.forEach((p) => mesh.removePrimitive(p)); out.forEach((p) => mesh.addPrimitive(p)); }
  }
  // 二、同一個父節點底下，沒有登記名稱、沒有附加資料、沒有子節點、不會動的網格 → 併進 fine
  for (const { node: parent } of [...nodes(doc)]) {
    const loose = parent.listChildren().filter((n) => n.getMesh() && !kindOf(n.getName()) && !n.listChildren().length && !Object.keys(n.getExtras()).length && !moving.has(n.getName()));
    if (!loose.length) continue; let fine = parent.listChildren().find((n) => n.getName() === 'fine');
    if (!fine) { fine = doc.createNode('fine').setMesh(doc.createMesh('fine')); parent.addChild(fine); }
    const base = fine.getMesh().listPrimitives(); const src = [...base.map((p) => [p, null]), ...loose.flatMap((n) => n.getMesh().listPrimitives().map((p) => [p, n.getMatrix()]))];
    const out = byMaterial(src.map((x) => x[0]), src.map((x) => x[1])); base.forEach((p) => fine.getMesh().removePrimitive(p)); out.forEach((p) => fine.getMesh().addPrimitive(p));
    for (const n of loose) { merged[n.getName()] = 'fine'; n.dispose(); }
  }
  return merged;
}
