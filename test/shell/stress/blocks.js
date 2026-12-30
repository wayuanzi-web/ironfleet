// 還沒做的模型：照預算表的三角形數做一塊有起伏的方塊，兩層。只為了讓顯示卡真的畫那麼多，不好看。在頁面裡現做，不放進公開的檔。
import { BLOCKS } from './field.js';
/** 六面各切成 n×n 格，格點往外推一點，才有明暗 @param {readonly number[]} size @param {number} tris */
function lump([w, h, l], tris) {
  const n = Math.max(1, Math.round(Math.sqrt(tris / 12))), pos = /** @type {number[]} */ ([]), nor = /** @type {number[]} */ ([]), idx = /** @type {number[]} */ ([]), half = [w / 2, h / 2, l / 2];
  for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [-1, 1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = i / n * 2 - 1, v = j / n * 2 - 1, edge = (1 - u * u) * (1 - v * v), k = 1 + 0.12 * edge * Math.sin(i * 1.7) * Math.cos(j * 1.3), p = [0, 0, 0], q = [0, 0, 0]; p[a] = s * half[a] * k; p[b] = u * half[b]; p[c] = v * half[c]; p[1] += half[1]; q[a] = s; q[b] = 0.3 * Math.sin(i * 1.7) * edge; q[c] = 0.3 * Math.cos(j * 1.3) * edge;
      const m = Math.hypot(...q); pos.push(...p); nor.push(...q.map((x) => x / m));
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = base + j * (n + 1) + i, r = o + n + 1; idx.push(...(s > 0 ? [o, o + 1, r + 1, o, r + 1, r] : [o, r + 1, o + 1, o, r, r + 1])); }
  }
  return { pos, nor, idx };
}
/** 自己寫的最小模型檔：一個節點、一片網格、一種漆 @param {string} name 層的名字 @param {ReturnType<typeof lump>} m @returns {Uint8Array<ArrayBuffer>} */
function glb(name, m) {
  const pos = new Float32Array(m.pos), nor = new Float32Array(m.nor), idx = new Uint32Array(m.idx), parts = [pos, nor, idx], lo = [0, 1, 2].map((k) => m.pos.reduce((a, v, i) => (i % 3 === k ? Math.min(a, v) : a), Infinity)), hi = [0, 1, 2].map((k) => m.pos.reduce((a, v, i) => (i % 3 === k ? Math.max(a, v) : a), -Infinity));
  let at = 0; const views = parts.map((p, i) => { const v = { buffer: 0, byteOffset: at, byteLength: p.byteLength, target: i < 2 ? 34962 : 34963 }; at += p.byteLength; return v; });
  const json = new TextEncoder().encode(JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, children: [1] }, { name: 'body', mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ name: 'paint', pbrMetallicRoughness: { baseColorFactor: [0.36, 0.38, 0.3, 1], metallicFactor: 0, roughnessFactor: 0.85 } }], buffers: [{ byteLength: at }], bufferViews: views,
    accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: lo.map(Math.fround), max: hi.map(Math.fround) }, { bufferView: 1, componentType: 5126, count: nor.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5125, count: idx.length, type: 'SCALAR' }],
  })), pad = (4 - json.length % 4) % 4, size = 12 + 8 + json.length + pad + 8 + at, out = new Uint8Array(size), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, size, true); dv.setUint32(12, json.length + pad, true); dv.setUint32(16, 0x4e4f534a, true); out.set(json, 20); out.fill(32, 20 + json.length, 20 + json.length + pad);
  let k = 20 + json.length + pad; dv.setUint32(k, at, true); dv.setUint32(k + 4, 0x004e4942, true); k += 8; for (const p of parts) { out.set(new Uint8Array(p.buffer), k); k += p.byteLength; } return out;
}
/** 底座要的清單與檔。檔名只是代號，不是真的檔 @returns {{ files: Map<string, Uint8Array<ArrayBuffer>>, rows: Record<string, any>, small: string }} */
export function blocks() {
  const files = new Map(), rows = /** @type {Record<string, any>} */ ({});
  for (const [id, b] of Object.entries(BLOCKS)) {
    const layer = (/** @type {number} */ i) => { const m = lump(b.size, b.tris[i]), g = glb(`LOD${i}`, m), file = `block-${id}-${i}.glb`; files.set(file, g); return { file, bytes: g.length, tris: m.idx.length / 3 }; };
    rows[`_stress.${id}`] = { id: `_stress.${id}`, flags: {}, layers: { near: layer(0), far: layer(1), close: [], wreck: null, seat: null }, tex: { half: {}, full: {} } };
  }
  return { files, rows, small: Object.keys(rows).at(-1) ?? '' };
}
