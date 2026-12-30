// 還沒做的模型：照預算表的三角形數做一塊有起伏的方塊，兩層。只為了讓顯示卡真的畫那麼多，不好看。
import { createHash } from 'node:crypto';
import { Document, Logger, NodeIO, Verbosity } from '@gltf-transform/core';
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
/** @param {string} name 層的名字 @param {ReturnType<typeof lump>} m */
async function glb(name, m) {
  const d = new Document().setLogger(new Logger(Verbosity.SILENT)), buf = d.createBuffer(), acc = (/** @type {'VEC3' | 'SCALAR'} */ t, /** @type {any} */ a) => d.createAccessor().setType(t).setArray(a).setBuffer(buf);
  const mesh = d.createMesh().addPrimitive(d.createPrimitive().setMaterial(d.createMaterial('paint').setBaseColorFactor([0.36, 0.38, 0.3, 1]).setMetallicFactor(0).setRoughnessFactor(0.85)).setAttribute('POSITION', acc('VEC3', new Float32Array(m.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(m.nor))).setIndices(acc('SCALAR', new Uint32Array(m.idx))));
  d.createScene().addChild(d.createNode(name).addChild(d.createNode('body').setMesh(mesh))); return Buffer.from(await new NodeIO().writeBinary(d));
}
/** 底座要的清單與檔 @returns {Promise<{ files: Map<string, Buffer>, rows: Record<string, any> }>} */
export async function blocks() {
  const files = new Map(), rows = /** @type {Record<string, any>} */ ({});
  for (const [id, b] of Object.entries(BLOCKS)) {
    const layer = async (/** @type {number} */ i) => { const m = lump(b.size, b.tris[i]), g = await glb(`LOD${i}`, m), file = `${createHash('sha256').update(g).digest('hex').slice(0, 20)}.glb`; files.set(file, g); return { file, bytes: g.length, tris: m.idx.length / 3 }; };
    rows[`_stress.${id}`] = { id: `_stress.${id}`, flags: {}, layers: { near: await layer(0), far: await layer(1), close: [], wreck: null, seat: null }, tex: { half: {}, full: {} } };
  }
  return { files, rows };
}
