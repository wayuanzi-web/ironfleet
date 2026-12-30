// 掛載物（part_ 原型寫 store: true，例如副油箱）：不用搬進零件庫；可是不能拿來裝砲，也不能寫在別的地方
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { Document, NodeIO } from '@gltf-transform/core';
import { sand } from './helper.mjs';
import { each, sharedGuns } from '../../models/lib/inspect/checks.mjs';
const mesh = (d, n, w = 1) => n.setMesh(d.createMesh(n.getName()).addPrimitive(d.createPrimitive().setMaterial(d.createMaterial('hull')).setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, w, 0, 0, 0, 0, 2])).setBuffer(d.getRoot().listBuffers()[0]))));
// 一架只有機身的飛機，旁邊放一個副油箱原型
function plane({ lod0 = {}, store = true, w } = {}) { const d = new Document(); d.createBuffer(); const S = d.createScene(); const L = d.createNode('LOD0').setExtras(lod0); S.addChild(L); const body = mesh(d, d.createNode('intact')); L.addChild(body); const tank = mesh(d, d.createNode('part_drop-tank').setExtras({ part: 'drop-tank', ...(store !== undefined && { store }) }), w); S.addChild(tank); return { d, L, body, tank }; }
const HULL = { stations: { belly: { kinds: ['store'] } }, mounts: [] }; const look = (d, hull = HULL) => { const hits = []; each.guns({ parts: new Map() }, { spec: { origin: 'own' } }, d, (h) => hits.push(h), hull); assert.ok(hits.every((h) => h.bad)); return hits.map((h) => `${h.check} ${h.text}`).join('\n'); };
test('副油箱寫了 store 就過；沒寫照舊當成自己帶的砲擋下', () => { assert.equal(look(plane().d), ''); const p = plane(); p.tank.setExtras({ part: 'drop-tank' }); assert.match(look(p.d), /^guns drop-tank 不在零件庫/); });
test('拿 store 裝砲會擋：登記成砲座、底下有砲口、底下有會轉的', () => {
  assert.match(look(plane({ lod0: { mounts: [{ id: 'g1', part: 'drop-tank', at: [0, 0, 0] }] } }).d), /^store .*登記成砲座/); assert.match(look(plane().d, { ...HULL, mounts: [{ id: 'g1', part: 'drop-tank' }] }), /登記成砲座/); assert.match(look(plane({ lod0: { placed: { 'drop-tank': [[0, 0, 0, 0]] } } }).d), /固定擺在/);
  const a = plane(); a.tank.addChild(a.d.createNode('barrel').addChild(a.d.createNode('muzzle_g1'))); assert.match(look(a.d), /砲口 muzzle_g1/); const b = plane(); b.tank.addChild(b.d.createNode('ring').setExtras({ axis: [0, 1, 0], min: -1, max: 1 })); assert.match(look(b.d), /會轉的零件/);
});
test('只能寫在掛點底下的 part_ 原型：寫在機身、寫在裡層、沒有掛點、不是 true 都擋', () => {
  const a = plane(); a.body.setExtras({ store: true }); assert.match(look(a.d), /^store intact .*只有 part_ 開頭/); const b = plane(); b.L.addChild(b.d.createNode('part_gun').setExtras({ part: 'gun', store: true })); assert.match(look(b.d), /part_gun .*只有 part_ 開頭的原型/);
  assert.match(look(plane().d, { stations: { belly: { kinds: ['bomb'] } } }), /沒有掛得了它的掛點/); assert.match(look(plane({ store: 1 }).d), /只能寫 true/);
});
test('兩架的副油箱不一樣會擋，有一架是經典版搬來的也一樣', async (t) => {
  const s = await sand(t); fs.mkdirSync(`${s.out}/assets`, { recursive: true }); const list = async (...w) => Promise.all(w.map(async (x, i) => { fs.writeFileSync(`${s.out}/assets/p${i}.glb`, await new NodeIO().writeBinary(plane({ w: x }).d)); return { e: { ref: `p${i}`, spec: { origin: i ? 'classic' : 'own' } }, res: { index: { layers: { near: { file: `p${i}.glb` } } } } }; }));
  assert.match((await sharedGuns(null, await list(1, 1.5), { out: s.out })).bad.join(), /共用的掛載物：drop-tank 在 p0.*和 p1.*不是同一份/); assert.deepEqual((await sharedGuns(null, await list(1, 1), { out: s.out })).bad, []);
});
