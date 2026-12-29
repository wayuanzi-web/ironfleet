// 預算加總：下載、面數、繪製次數、貼圖、記憶體估算。超過預設預算只列出，不擋；只有記憶體估算超過門檻才擋（規定 22）。
// 用法：node tools/check/budget.js <資料夾或 .glb …>
// 直接讀 .glb 與圖檔本身，不管內容包格式。哪一場用到哪些檔、各擺幾份，格式定了以後由 1-2 組成 items 交給 total()。
// 還沒算進去的：畫面緩衝、聲音、模擬與存檔，要等引擎能記帳（1-9）。
'use strict';
const fs = require('fs');
const path = require('path');
const { walk, json } = require('./lib.js');
const MB = 1024 * 1024;

function glb(buf) {
  if (buf.toString('latin1', 0, 4) !== 'glTF') throw new Error('不是 .glb');
  const n = buf.readUInt32LE(12);
  const at = 20 + n + 8;
  return { json: JSON.parse(buf.toString('utf8', 20, 20 + n)), bin: at <= buf.length ? buf.subarray(at) : Buffer.alloc(0) };
}
function imageSize(b) {
  const tag = b.toString('latin1', 0, 4);
  if (tag === '\x89PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (tag === '\xabKTX') return [b.readUInt32LE(20), b.readUInt32LE(24)];
  if (tag === 'RIFF') {
    const k = b.toString('latin1', 12, 16);
    if (k === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (k === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
    if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let o = 2; o + 9 < b.length;) {
      const m = b[o + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(o + 7), b.readUInt16BE(o + 5)];
      o += 2 + b.readUInt16BE(o + 2);
    }
  }
  return null;
}
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const texBytes = ([w, h]) => Math.ceil(w * h * 4 * 4 / 3); // 未壓縮加縮小版

// 一個 .glb：畫面上算最細那一層（LOD0 加上不分層的），記憶體算全部
function measure(buf) {
  const { json: g, bin } = glb(buf);
  const acc = g.accessors || [];
  const prims = (m) => (g.meshes[m].primitives || []).map((p) => {
    const n = p.indices !== undefined ? acc[p.indices].count : acc[p.attributes.POSITION]?.count || 0;
    return p.mode === undefined || p.mode === 4 ? n / 3 : p.mode === 5 || p.mode === 6 ? Math.max(0, n - 2) : 0;
  });
  let tris = 0;
  let draws = 0;
  const lods = new Set((g.nodes || []).map((n) => /^LOD(\d)/i.exec(n.name || '')?.[1]).filter(Boolean).map(Number));
  const top = Math.min(...lods);
  const go = (i) => {
    const n = g.nodes[i];
    const lod = /^LOD(\d)/i.exec(n.name || '');
    if (lod && Number(lod[1]) !== top) return;
    if (n.mesh !== undefined) {
      const inst = n.extensions?.EXT_mesh_gpu_instancing?.attributes;
      const many = inst ? acc[Object.values(inst)[0]].count : 1;
      for (const t of prims(n.mesh)) { tris += t * many; draws++; }
    }
    (n.children || []).forEach(go);
  };
  for (const s of g.scenes || []) (s.nodes || []).forEach(go);
  const geometry = acc.reduce((s, a) => s + a.count * SIZE[a.componentType] * WIDE[a.type], 0);
  let texture = 0;
  const unread = [];
  (g.images || []).forEach((im, i) => {
    const v = im.bufferView === undefined ? null : g.bufferViews[im.bufferView];
    const size = v && imageSize(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
    if (size) texture += texBytes(size); else unread.push(im.name || `第 ${i + 1} 張圖`);
  });
  return { bytes: buf.length, tris: Math.round(tris), draws, texture, geometry, unread };
}
// items：[{ name, bytes, tris, draws, texture, geometry, times（擺幾份）, first（開打前就要下載） }]
function total(items, budget = json(__dirname, 'budget.json')) {
  const sum = (f) => items.reduce((s, x) => s + (f(x) || 0), 0);
  const t = {
    tris: sum((x) => x.tris * (x.times ?? 1)), draws: sum((x) => x.draws * (x.times ?? 1)),
    textureMB: sum((x) => x.texture) / MB,
    firstMB: sum((x) => (x.first === false ? 0 : x.bytes)) / MB, backgroundMB: sum((x) => (x.first === false ? x.bytes : 0)) / MB,
    memoryMB: (sum((x) => x.texture) + sum((x) => x.geometry)) / MB,
  };
  const label = { tris: '三角形', draws: '繪製次數', textureMB: '貼圖記憶體 MB', firstMB: '開打前下載 MB', backgroundMB: '背景下載 MB', memoryMB: '記憶體估算 MB' };
  const round = (v) => Math.round(v * 10) / 10;
  const over = (k, max) => (t[k] > max ? `${label[k]} ${round(t[k])}，預設 ${max}，超過 ${Math.round((t[k] / max - 1) * 100)}%` : '');
  const notes = Object.entries(budget.view).map(([k, m]) => over(k, m)).filter(Boolean).map((s) => `預算（只列出）：${s}`);
  const bad = Object.entries(budget.guard).map(([k, m]) => over(k, m)).filter(Boolean).map((s) => `硬保護：${s}`);
  for (const x of items) for (const u of x.unread || []) notes.push(`預算：${x.name} 的 ${u} 讀不出尺寸，沒算進貼圖`);
  return { total: t, bad, notes };
}
function items(files) {
  return files.map((f) => {
    const buf = fs.readFileSync(f);
    if (f.endsWith('.glb')) return { name: f, ...measure(buf) };
    const size = /\.(png|jpe?g|webp|ktx2)$/i.test(f) ? imageSize(buf) : null;
    return { name: f, bytes: buf.length, tris: 0, draws: 0, texture: size ? texBytes(size) : 0, geometry: 0 };
  });
}
module.exports = { glb, imageSize, measure, total, items };

if (require.main === module) {
  const files = process.argv.slice(2).flatMap((a) => (fs.statSync(a).isDirectory() ? walk(a).map((f) => path.join(a, f)) : [a]));
  if (!files.length) { console.error('用法：node tools/check/budget.js <資料夾或 .glb …>'); process.exit(1); }
  const r = total(items(files));
  console.log(Object.entries(r.total).map(([k, v]) => `${k} ${Math.round(v * 10) / 10}`).join('　'));
  if (r.notes.length) console.log(r.notes.join('\n'));
  if (r.bad.length) { console.error(r.bad.join('\n')); process.exit(1); }
}
