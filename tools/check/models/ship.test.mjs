// 重建一艘船的比對工具：差一點就要抓到、講得出是哪一片。有裝 Blender（MODELS_PYTHON）才真的重建。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Document, io } from '../../models/lib/doc.mjs';
import { build, differ, look } from '../../models/ship-compare.mjs';
import { readJson } from '../../models/lib/util.mjs';
const ROOT = path.resolve(import.meta.dirname, '../../..'); const BASE = readJson(path.join(ROOT, 'tools/models/baseline/yamato-1945.json'));
async function glb(fn = () => {}) {
  const d = new Document(); const b = d.createBuffer(); const s = d.createScene(); for (const name of ['hull', 'wreck_A_tear']) { const p = d.createPrimitive().setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(b)).setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint16Array([0, 1, 2])).setBuffer(b)).setMaterial(d.createMaterial('vc')); s.addChild(d.createNode(name).setMesh(d.createMesh(name).addPrimitive(p)).setExtras({ pivot: [0, 1, 2] })); }
  fn(d); return look(Buffer.from(await io().writeBinary(d)));
}
const node = (d, n) => d.getRoot().listNodes().find((x) => x.getName() === n); const move = (n) => (d) => { node(d, n).getMesh().listPrimitives()[0].getAttribute('POSITION').setElement(1, [1.001, 0, 0]); };
test('比對：一樣就沒話說；移 1 公厘、搬轉軸、換材質、少一片都講得出是哪一個', async () => {
  const a = await glb(); assert.deepEqual(differ(a, await glb()), []);
  assert.match(differ(a, await glb(move('hull'))).join(), /hull 的三角形數一樣，內容不同/); assert.match(differ(a, await glb((d) => node(d, 'hull').setExtras({ pivot: [0, 1, 3] }))).join(), /節點 hull 不同/);
  assert.match(differ(a, await glb((d) => d.getRoot().listMaterials()[0].setName('deck'))).join(), /hull 的材質/); assert.match(differ(a, await glb((d) => node(d, 'hull').getMesh().dispose())).join(), /網格 hull 不見了/);
});
test('只有寫明「本來就會變」的那幾片可以內容不同，三角形數還是要一樣', async () => {
  const a = await glb(); assert.deepEqual(differ(a, await glb(move('wreck_A_tear')), BASE.soft), []); assert.match(differ(a, await glb(move('wreck_A_tear'))).join(), /wreck_A_tear/); assert.match(differ(a, await glb(move('hull')), BASE.soft).join(), /hull/);
  for (const n of Object.keys(BASE.files.game.meshes)) assert.ok(!BASE.soft.some((s) => new RegExp(s).test(n)), `${n} 不可以放寬`); assert.equal(Object.keys(BASE.files.wreck.meshes).filter((n) => BASE.soft.some((s) => new RegExp(s).test(n))).length, 6);
});
test('大和三個檔重建後和基準相同', { skip: process.env.MODELS_PYTHON ? false : '沒有裝 Blender（MODELS_PYTHON），改建模腳本的人要在自己的機器跑' }, async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-')); const dir = path.join(ROOT, 'packs/pacific/models/sea/yamato-1945');
  try { await Promise.all(Object.keys(BASE.files).map(async (k) => assert.deepEqual(differ(BASE.files[k], look(fs.readFileSync(await build(dir, out, k))), BASE.soft), [], k))); } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
