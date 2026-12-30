// 遠層的零件：附加資料寫了 of 的，照平常版那個名字轉、照那個名字收掉；沒寫的和以前一樣。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { makeReader, poseMovers } from '../../engine/base/draw/gltf.js';
globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class { };
const GEAR = { axis: [0, 0, 1], min: -1.5, max: 0 }, DOOR = { axis: [0, 0, 1], min: 0, max: 1 }, NOPE = new Matrix4();
/** 平常版一層、遠層三層：機身、會收的輪子（底下掛一扇門）、會掉的箱子。每個方塊 12 面。of＝遠層要不要寫 */
async function craft(root, of) {
  const d = new Document(), buf = d.createBuffer(), mat = d.createMaterial('paint'), P = [], I = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]; for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) P.push(x, y, z);
  const acc = (t, a) => d.createAccessor().setType(t).setArray(a).setBuffer(buf), mesh = () => d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(P))).setIndices(acc('SCALAR', new Uint16Array(I))).setMaterial(mat));
  const s = d.createScene(), far = root !== 'LOD0', name = (n) => (far ? `${n.replace(/^drop_/, '')}_m` : n), tag = (n, x = {}) => ({ ...(far && of && { of: n }), ...x }), node = (n, at, x) => d.createNode(n).setTranslation(at).setExtras(x ?? {});
  for (const r of far ? ['LOD1', 'LOD2', 'LOD3'] : ['LOD0']) {
    const door = node(name('doorMR'), [0, -2, 0], tag('doorMR', DOOR)).addChild(node('doorMR_m', [0, 0, 0]).setMesh(mesh())), gear = node(name('gearMR'), [5, -1, 0], tag('gearMR', GEAR)).addChild(node('gearMR_m', [0, -3, 0]).setMesh(mesh())).addChild(door);
    s.addChild(node(r, [0, 0, 0]).addChild(node(far ? 'intact_m' : 'intact', [0, 0, 0]).setMesh(mesh())).addChild(gear).addChild(node(name('drop_tank'), [0, -3, 0], tag('drop_tank')).setMesh(mesh())));
  }
  const b = await new NodeIO().writeBinary(d); return makeReader({ take: async () => null })(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), {});
}
/** 一層畫出來的每一片中心在哪，照名字收掉 off 裡的 */
const seen = (l, angles, off = new Set()) => { const m = poseMovers(l.movers, angles, []); return l.pieces.filter((p) => !p.names.some((n) => off.has(n))).map((p) => new Vector3().setFromMatrixPosition(p.mover < 0 ? p.local : NOPE.multiplyMatrices(m[p.mover], p.local)).toArray().map((v) => +v.toFixed(4)).join()).sort(); };

test('三個遠層都有輪子：給平常版的名字，角度收放和平常版一樣；掛在輪子底下的門跟著走', async () => {
  const [near] = await craft('LOD0', true), far = await craft('LOD1', true); assert.equal(far.length, 3); const down = seen(near, {});
  for (const l of far) for (const a of [{}, { gearMR: -0.7 }, { gearMR: -1.5, doorMR: 1 }]) { assert.deepEqual(l.movers.map((m) => m.name), ['gearMR', 'doorMR'], l.name); assert.deepEqual(seen(l, a), seen(near, a), l.name); if (a.gearMR) assert.notDeepEqual(seen(l, a), down); }
});
test('會掉的零件照平常版的名字收掉：三個遠層和平常版剩下的一樣', async () => {
  const [near] = await craft('LOD0', true), far = await craft('LOD1', true);
  for (const off of [['drop_tank'], ['gearMR'], ['doorMR'], ['drop_tank', 'gearMR']]) for (const l of far) { assert.deepEqual(seen(l, {}, new Set(off)), seen(near, {}, new Set(off)), `${l.name} ${off}`); assert.ok(seen(l, {}, new Set(off)).length < 4); }
});
test('沒寫 of：名字就是節點自己的，和以前一樣；整架那一片還是叫 intact', async () => {
  const [near] = await craft('LOD0', false), far = await craft('LOD1', false); assert.deepEqual(near.movers.map((m) => m.name), ['gearMR', 'doorMR']); assert.ok(near.points.has('gearMR') && near.hold.has('doorMR')); assert.deepEqual(near.pieces.map((p) => p.names[0]), ['intact', 'gearMR', 'gearMR', 'drop_tank']);
  assert.ok(far.every((l) => l.movers.every((m) => !['gearMR', 'doorMR'].includes(m.name))), '遠層沒寫 of，不會被當成平常版的零件'); assert.equal(far[0].pieces[0].names[0], 'intact_m');
});
