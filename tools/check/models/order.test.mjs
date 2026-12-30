// 小色票同時壓、先壓完的先回來：寫進檔案的順序要照分組，不照誰先壓完。不然同一份來源每次建出來的檔不一樣。
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { swatch } from '../../models/lib/mesh.mjs';

// 四組質感、每組兩色：會做出四張小色票
function plate() {
  const d = new Document(); const b = d.createBuffer(); const root = d.createNode('LOD0'); d.createScene().addChild(root); const mesh = d.createMesh('hull');
  for (let g = 0; g < 4; g++) for (let c = 0; c < 2; c++) {
    const m = d.createMaterial('paint').setRoughnessFactor(0.2 + g * 0.2).setMetallicFactor(0).setBaseColorFactor([0.1 + g * 0.2, c * 0.5, 0.3, 1]); const at = (n) => new Float32Array([g, c, 0, g + 1, c, 0, g, c + 1, 0].slice(0, n));
    mesh.addPrimitive(d.createPrimitive().setMaterial(m).setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(at(9)).setBuffer(b)).setAttribute('NORMAL', d.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1])).setBuffer(b)).setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint16Array([0, 1, 2])).setBuffer(b)));
  }
  root.addChild(d.createNode('hull').setMesh(mesh)); return d;
}
// 第 n 張要等幾毫秒才壓好
const slow = (ms) => { let n = 0; return (data) => { const wait = ms[n++]; return new Promise((ok) => { setTimeout(() => ok(new Uint8Array(data)), wait); }); }; };
const seen = async (ms) => { const d = plate(); await swatch(d, slow(ms)); return { tex: d.getRoot().listTextures().map((t) => t.getName()), acc: d.getRoot().listAccessors().length, uv: d.getRoot().listMeshes()[0].listPrimitives().map((p) => [p.getMaterial().getRoughnessFactor().toFixed(1), ...p.getAttribute('TEXCOORD_1').getArray()]), img: d.getRoot().listTextures().map((t) => Buffer.from(t.getImage()).toString('hex').slice(0, 32)) }; };

test('四張小色票，不管誰先壓完，檔案裡的順序都一樣', async () => {
  const a = await seen([1, 10, 20, 30]); assert.equal(a.tex.length, 4); assert.deepEqual(a.tex, ['swatch-paint-0', 'swatch-paint-1', 'swatch-paint-2', 'swatch-paint-3']);
  for (const ms of [[30, 20, 10, 1], [10, 30, 1, 20], [1, 1, 1, 1]]) assert.deepEqual(await seen(ms), a);
});
