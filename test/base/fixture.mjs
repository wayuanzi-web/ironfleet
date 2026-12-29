// 測試用的假模型：和模型管線產生的同一種格式（分層的 glb、共用貼圖、雜湊檔名），小到幾毫秒就做得完。
import { createHash } from 'node:crypto';
import { Document, Logger, NodeIO, Verbosity } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
/** 切成 n×n 格的盒子 */
function box([w, h, l], n, [x, y, z] = [0, 0, 0]) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [a, b, c, s] of [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]]) {
    const k = pos.length / 3, d = [w, h, l], o = [x, y, z];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p = [0, 0, 0], q = [0, 0, 0]; p[a] = (i / n - 0.5) * d[a] + o[a]; p[b] = (j / n - 0.5) * d[b] * s + o[b]; p[c] = s * d[c] / 2 + o[c]; q[c] = s; pos.push(...p); nor.push(...q); uv.push(i / n, j / n); }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = k + i * (n + 1) + j; idx.push(v, v + n + 1, v + 1, v + 1, v + n + 1, v + n + 2); }
  }
  return { pos, nor, uv, idx };
}
async function glb(roots) {
  const d = new Document().setLogger(new Logger(Verbosity.SILENT)), buf = d.createBuffer(), scene = d.createScene(), tex = d.createTexture('hull-col').setURI('tex/hull-col.webp').setMimeType('image/webp').setImage(new Uint8Array([1]));
  const mat = d.createMaterial('hull').setBaseColorTexture(tex).setRoughnessFactor(0.8).setMetallicFactor(0);
  const mesh = m => { const a = (t, v, A = Float32Array) => d.createAccessor().setType(t).setArray(new A(v)).setBuffer(buf); return d.createMesh().addPrimitive(d.createPrimitive().setMaterial(mat).setAttribute('POSITION', a('VEC3', m.pos)).setAttribute('NORMAL', a('VEC3', m.nor)).setAttribute('TEXCOORD_0', a('VEC2', m.uv)).setIndices(a('SCALAR', m.idx, Uint32Array))); };
  const node = r => { const n = d.createNode(r.name).setTranslation(r.at || [0, 0, 0]); if (r.extras) n.setExtras(r.extras); if (r.mesh) n.setMesh(mesh(r.mesh)); for (const k of r.kids || []) n.addChild(node(k)); return n; };
  for (const r of roots) scene.addChild(node(r));
  await d.transform(meshopt({ encoder: MeshoptEncoder }));
  const out = await io.writeJSON(d, {}); // 圖不放進模型檔，只留名字
  const J = out.json; J.images = [{ uri: 'tex/hull-col.webp', mimeType: 'image/webp' }]; delete out.resources['tex/hull-col.webp'];
  return pack(J, Object.values(out.resources)[0]);
}
function pack(J, bin) {
  J.buffers = J.buffers.map((b, i) => (i ? b : { byteLength: bin.length })); const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, c)]), j = pad(Buffer.from(JSON.stringify(J)), 0x20), b = pad(Buffer.from(bin), 0), h = Buffer.alloc(12), c = (n, t) => { const x = Buffer.alloc(8); x.writeUInt32LE(n, 0); x.writeUInt32LE(t, 4); return x; };
  h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8); return Buffer.concat([h, c(j.length, 0x4e4f534a), j, c(b.length, 0x004e4942), b]);
}
const S = [20, 16, 120], turret = n => ({ name: 'turret_1', at: [0, 10, -30], extras: { axis: [0, 1, 0], min: -3, max: 3 }, mesh: box([8, 4, 10], n), kids: [{ name: 'gun_1', at: [0, 0, -5], extras: { axis: [1, 0, 0], min: 0, max: 1 }, mesh: box([1, 1, 14], n, [0, 0, -7]), kids: [{ name: 'muzzle_1', at: [0, 0, -14] }] }] });
/** `n` 種外形一樣、檔案不同的模型。回傳：檔名 → 內容、代號 → 清單 */
export async function fixture(n = 3) {
  const files = new Map(), rows = {}, put = (b, ext) => { const f = `${createHash('sha256').update(b).digest('hex').slice(0, 20)}.${ext}`; files.set(f, b); return { file: f, bytes: b.length }; };
  const pic = async (px, c) => put(await sharp({ create: { width: px, height: px, channels: 3, background: c } }).webp({ lossless: true }).toBuffer(), 'webp');
  const half = await pic(64, '#a08060'), full = await pic(128, '#a08061');
  for (let i = 0; i < n; i++) {
    const s = [S[0] + i * 0.01, S[1], S[2]], rail = { rail: [[8, 9, 10, 0, 1], [-8, 9, 10, 0, 1]] };
    const far = await glb([{ name: 'LOD1', mesh: box(s, 6), kids: [turret(1)] }, { name: 'LOD2', mesh: box(s, 1) }]);
    const near = await glb([{ name: 'LOD0', mesh: box(s, 16), extras: { placed: JSON.stringify(rail) }, kids: [turret(4)] }, { name: 'part_rail', extras: { part: 'rail' }, mesh: box([1, 2, 8], 2) }]);
    const seg = async (z0, z1) => ({ ...put(await glb([{ name: 'CLOSE', mesh: box([s[0], s[1], z1 - z0], 24, [0, 0, (z0 + z1) / 2]) }]), 'glb'), z0, z1 });
    rows[`m${i}`] = { id: `m${i}`, key: `k${i}`, layers: { far: put(far, 'glb'), near: put(near, 'glb'), close: [await seg(-60, 0), await seg(0, 60)], wreck: put(await glb([{ name: 'WRECK', mesh: box([s[0], 3, s[2]], 2) }]), 'glb'), seat: null }, tex: { half: { 'hull-col': half }, full: { 'hull-col': full } } };
  }
  return { files, rows };
}
