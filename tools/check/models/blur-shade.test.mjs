// 轉盤（附加資料 blur）不擋光：烤接觸陰影時，旁邊的機身與槳葉和沒有它時一樣，它自己沒有陰影
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { bakeColor } from '../../models/lib/mesh.mjs';

const quad = (x, y, z, r) => [[x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y - r, z], [x + r, y + r, z], [x - r, y + r, z]].flat();
/** 機首一面牆朝前（−Z），前面 20 公分一片轉盤。disc：none＝沒有、flag＝寫了 blur、child＝寫在上一層、plain＝沒寫（一般零件） */
function nose(disc) {
  const d = new Document(); const b = d.createBuffer(); const m = d.createMaterial('paint'); const acc = (a, t) => d.createAccessor().setBuffer(b).setType(t).setArray(new Float32Array(a)); const mesh = (p) => d.createMesh().addPrimitive(d.createPrimitive().setMaterial(m).setAttribute('POSITION', acc(p, 'VEC3')).setAttribute('NORMAL', acc(p.map((_, i) => (i % 3 === 2 ? -1 : 0)), 'VEC3')));
  const root = d.createNode('LOD0'); d.createScene().addChild(root); root.addChild(d.createNode('intact').setMesh(mesh(quad(0, 0, 0, 0.3)))); const blur = { of: 'prop', from: 20, full: 60 };
  if (disc !== 'none') { const n = d.createNode('disc').setMesh(mesh(quad(0, 0, -0.2, 2))); if (disc === 'flag') n.setExtras({ blur }); root.addChild(disc === 'child' ? d.createNode('hold').setExtras({ blur }).addChild(n) : n); }
  bakeColor(d, root, { rays: 24, reach: 1 }); return (name) => [...d.getRoot().listNodes().find((n) => n.getName() === name).getMesh().listPrimitives()[0].getAttribute('COLOR_0').getArray()];
}
test('轉盤不擋光：機首和沒有它時一樣，自己沒有陰影；沒寫 blur 的同一片照樣擋', () => {
  const bare = nose('none')('intact'); for (const how of ['flag', 'child']) { const at = nose(how); assert.deepEqual(at('intact'), bare, how); const own = at('disc'); for (let i = 0; i < own.length; i += 4) assert.deepEqual(own.slice(i, i + 4), [255, 0, 0, 255], how); }
  const plain = nose('plain')('intact'); assert.ok(plain[0] < bare[0] - 20, `一般零件要擋光：${plain[0]} 對 ${bare[0]}`);
});
