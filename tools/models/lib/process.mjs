// 建好或匯入的模型 → 成品：合併、補座標、拆貼圖、分層、壓縮（網格壓縮永遠最後一步）。每一步前後的清單都要相同。
import { cloneDocument, dequantize, meshopt, prune } from '@gltf-transform/functions';
import { Logger } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { compareInventory, inventory, io, jsonOf, MeshoptEncoder, nodes, primTris, roots } from './doc.mjs';
import { mergeStatic, swatch } from './mesh.mjs';
import { extract, lossless } from './textures.mjs';
import { placesOf } from './mounts.mjs';
import { cm, sha } from './util.mjs';
import { arrange, segments, splitNear } from './segment.mjs';
import { sinking } from './sinking.mjs';
import { wreckSegments } from './wreck.mjs';

// 名稱與材質定案之後的整理。回傳 { merged, before }
export async function tidy(doc, { moving } = {}) {
  const before = inventory(doc); await swatch(doc, lossless); const merged = mergeStatic(doc, { moving }); const bad = compareInventory(before, inventory(doc), { merged, tol: 0.001 });
  if (bad.length) throw new Error(`合併之後清單變了：\n${bad.join('\n')}`); return { merged, before };
}
export const LAYER = { far: (n) => /^LOD[1-9]$/.test(n), near: (n) => n === 'LOD0' || n.startsWith('part_'), close: (n) => n === 'CLOSE' || n.startsWith('part_') };
const QUIET = new Logger(Logger.Verbosity.ERROR);
async function pack(doc) { // 自己組 .glb：貼圖留在外面，網址是代稱
  if (doc.getRoot().listTextures().length) doc.createExtension(EXTTextureWebP).setRequired(true);
  const { json, resources } = await io().writeJSON(doc, { basename: 'x' }); const main = json.buffers.findIndex((b) => b.uri); let bin = Buffer.alloc(0);
  json.buffers.forEach((b, i) => { if (!b.uri) return; if (i !== main) throw new Error('模型檔裡有兩塊資料'); bin = Buffer.from(resources[b.uri]); delete b.uri; });
  if (main > 0) throw new Error('資料塊的順序不對'); const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]); const J = pad(Buffer.from(JSON.stringify(json)), 0x20); const B = pad(bin, 0);
  const h = Buffer.alloc(20); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + J.length + B.length, 8); h.writeUInt32LE(J.length, 12); h.writeUInt32LE(0x4e4f534a, 16); const k = Buffer.alloc(8); k.writeUInt32LE(B.length, 0); k.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, J, k, B]);
}
export async function read(glb) { // 讀回成品（貼圖不在裡面）
  const json = jsonOf(glb); const at = 20 + Buffer.from(glb).readUInt32LE(12); const resources = { '@glb.bin': new Uint8Array(glb.subarray(at + 8)) }; for (const i of json.images || []) if (i.uri) resources[i.uri] = new Uint8Array([0]);
  return io().readJSON({ json, resources });
}
export async function layer(doc, keep, { big = false, cuts = null } = {}) {
  const d = cloneDocument(doc).setLogger(QUIET); let any = false; for (const n of roots(d)) if (keep(n.getName())) any = true; else dispose(n); if (!any) return null;
  await d.transform(prune({ propertyTypes: ['Mesh', 'Primitive', 'PrimitiveTarget', 'Accessor', 'Material', 'Texture'], keepAttributes: true, keepIndices: true, keepLeaves: true, keepExtras: false, keepSolidTextures: true }));
  const want = inventory(d); await d.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: big ? 16 : 14, quantizeTexcoord: 14 })); if (cuts) { arrange(d, cuts); await d.transform(prune({ propertyTypes: ['Accessor'], keepAttributes: true, keepIndices: true })); } const glb = await pack(d);
  const bad = compareInventory(want, inventory(await read(glb)), { tol: 0.01 }); if (bad.length) throw new Error(`壓縮之後清單變了：\n${bad.slice(0, 20).join('\n')}`);
  if (!jsonOf(glb).extensionsUsed?.includes('EXT_meshopt_compression')) throw new Error('成品沒有網格壓縮');
  return { glb, stats: stats(d) };
}
const dispose = (n) => { n.listChildren().forEach(dispose); n.dispose(); };
export function stats(doc) {
  const tris = {}; const draws = {}; const parts = {}; for (const n of roots(doc)) if (n.getName().startsWith('part_')) parts[n.getExtras().part || n.getName().slice(5)] = count(n);
  for (const n of roots(doc)) { const name = n.getName(); if (name.startsWith('part_')) continue; const c = count(n); const x = n.getExtras(); let t = c.tris; let dr = c.draws; const use = placements(x); for (const [p, k] of Object.entries(use)) if (parts[p]) { t += parts[p].tris * k; dr += parts[p].draws; } tris[name] = t; draws[name] = dr; if (t !== c.tris) tris[`${name}-own`] = c.tris; }
  return { tris, draws, nodes: [...nodes(doc)].length, materials: doc.getRoot().listMaterials().length };
}
// 一份擺放表裡，每種零件擺了幾個
export function placements(x) { const out = {}; for (const [p] of placesOf(x)) out[p] = (out[p] || 0) + 1; return out; }
// 切好的塊平常不畫，不算進平常的面數
const count = (n) => { let tris = 0; let draws = 0; const go = (x) => { if (x.getExtras().piece) return; for (const p of x.getMesh()?.listPrimitives() || []) { tris += primTris(p); draws++; } x.listChildren().forEach(go); }; go(n); return { tris, draws }; };

// 成品：near、far、close 各一個 .glb，貼圖兩份尺寸
export async function finish(doc, { closeDoc = null, wreckDoc = null, closeCuts = [], big = false, box = null, sink = false } = {}) {
  const files = new Map(); const put = (buf, ext, add = {}) => { const f = `${sha(buf, 20)}.${ext}`; files.set(f, Buffer.from(buf)); return { file: f, bytes: buf.length, ...add }; };
  const tex = [...await extract(doc)]; // 近景、殘骸和平常版同名又同像素的共用一張；同名不同圖的加前綴
  for (const [x, pre] of [[closeDoc, 'close'], [wreckDoc, 'wreck']]) if (x) for (const t of await extract(x)) { const same = tex.find((q) => q.name === t.name); if (same?.pixelHash === t.pixelHash) continue; if (same) { for (const y of x.getRoot().listTextures()) if (y.getName() === t.name) y.setName(`${pre}-${t.name}`).setURI(`tex/${pre}-${t.name}.webp`); t.name = `${pre}-${t.name}`; } tex.push(t); }
  const far = await layer(doc, LAYER.far, { big }); const cuts = closeDoc && closeCuts.length ? closeCuts : null; const near = await layer(cuts ? splitNear(doc, cuts) : doc, LAYER.near, { big, cuts }); if (!near) throw new Error('沒有 LOD0'); const close = []; for (const x of cuts ? segments(closeDoc, cuts) : closeDoc ? [closeDoc] : []) close.push(await layer(x, LAYER.close, { big })); const wreck = wreckDoc ? await layer(wreckDoc, () => true, { big }) : null;
  const ends = box ? [cm(box.lo[2]), cm(box.hi[2])] : [null, null];
  const one = (l) => (l ? put(l.glb, 'glb', { tris: Object.entries(l.stats.tris).filter(([k]) => !k.endsWith('-own')).reduce((t, [, v]) => t + v, 0) }) : null);
  const index = { layers: { far: one(far), near: one(near), close: close.map((l, i) => ({ ...one(l), z0: cuts ? cuts[i - 1] ?? ends[0] : null, z1: cuts ? cuts[i] ?? ends[1] : null })), wreck: one(wreck), seat: {} }, tex: { half: {}, full: {} } };
  if (sink) { index.layers.sinking = []; for (const [x, root, of] of [[doc, 'LOD0', 'near'], [closeDoc, 'CLOSE', 'close']]) if (x) { const l = await layer(sinking(x, root), LAYER[of], { big }); index.layers.sinking.push({ of, ...one(l), draws: l.stats.draws[root] }); } } // 沉沒時材質合併版，一筆對一層
  const segs = wreckDoc && wreckSegments(wreckDoc); if (segs) { index.layers.wreckSegs = []; for (const { doc: x, ...q } of segs) index.layers.wreckSegs.push({ seg: q.seg, ...one(await layer(x, () => true, { big })), z0: q.z0, z1: q.z1 }); } // 殘骸一段一個檔；整份的 wreck 先照留
  for (const t of tex) { index.tex.half[t.name] = put(t.half, 'webp'); index.tex.full[t.name] = put(t.full, 'webp'); } if (!tex.length) index.tex.full = null;
  return { index, files, tex, stats: { near: near.stats, far: far?.stats || null, close: total(close.map((l) => l.stats)) } };
}
// 分段的近景：登記檔記整艘的合計，每一段自己的在產物清單
const total = (l) => { if (l.length < 2) return l[0] || null; const add = (k) => l.reduce((t, s) => { for (const [n, v] of Object.entries(s[k])) t[n] = (t[n] || 0) + v; return t; }, {}); return { tris: add('tris'), draws: add('draws'), nodes: l.reduce((t, s) => t + s.nodes, 0), materials: Math.max(...l.map((s) => s.materials)) }; };
export { dequantize };
