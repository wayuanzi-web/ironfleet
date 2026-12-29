// 航艦升降機（elev1…）切出來以後，甲板高度圖不破洞；放平的無線電桅（mast1…）是認得的可動零件。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { find, triangles } from '../../models/lib/doc.mjs';
import { subset } from '../../models/lib/lumps.mjs';
import { kindOf } from '../../models/lib/names.mjs';
import { read } from '../../models/lib/process.mjs';
import { deckMap } from '../../models/lib/section.mjs';
import { skin } from '../../models/lib/sink.mjs';
const SHIP = new URL('../../../packs/pacific/models/sea/shokaku-1944-06/source.glb', import.meta.url).pathname; const TOP = ['hull', 'deck', 'super', 'elev'];

// 把翔鶴飛行甲板前段那一塊切成 name，掛在自己的轉軸底下（和匯入器切出來的樣子一樣：轉軸＋<名字>_m）
async function cut(name) {
  const d = await read(fs.readFileSync(SHIP)); const hull = find(d, 'hull'); const before = deckMap(skin(d, TOP), 2); const pivot = [0, 12, -45]; let n = 0;
  const joint = d.createNode(name).setTranslation(pivot).setExtras({ slide: [0, 1, 0], min: -6, max: 0 }); const mesh = d.createMesh(`${name}_m`); const W = hull.getWorldMatrix(); hull.getParentNode().addChild(joint); joint.addChild(d.createNode(`${name}_m`).setMesh(mesh).setMatrix(W.map((v, i) => (i >= 12 && i < 15 ? v - pivot[i - 12] : v))));
  for (const p of hull.getMesh().listPrimitives()) {
    const ix = p.getIndices(); const pos = p.getAttribute('POSITION'); const go = []; const stay = [];
    for (let i = 0; i < ix.getCount() / 3; i++) { const c = [0, 0, 0]; for (let k = 0; k < 3; k++) { const v = pos.getElement(ix.getScalar(i * 3 + k), []); for (let q = 0; q < 3; q++) c[q] += (W[q] * v[0] + W[4 + q] * v[1] + W[8 + q] * v[2] + W[12 + q]) / 3; } (c[1] > 9 && Math.abs(c[0]) < 10 && c[2] > -70 && c[2] < -20 ? go : stay).push(i); }
    if (!go.length) continue; n += go.length; mesh.addPrimitive(subset(d, p, go)); hull.getMesh().removePrimitive(p); if (stay.length) hull.getMesh().addPrimitive(subset(d, p, stay));
  }
  assert.ok(n > 0); assert.ok(triangles(joint).length); return { d, before };
}
test('升降機切出來：甲板高度圖和切之前一格不差；不是升降機的可動零件不算進去', async () => {
  const a = await cut('elev1'); assert.deepEqual(deckMap(skin(a.d, TOP), 2), a.before);
  const b = await cut('mast1'); const after = deckMap(skin(b.d, TOP), 2); const lower = after.y.flat().filter((v, i) => v !== b.before.y.flat()[i]).length; assert.ok(lower > 20, `${lower} 格變了`); // 沒算進去就會破洞，表示上面那一條真的有量到
});
test('每一座升降機都算；只量船殼的地方不把升降機算進去', async () => {
  const { d, before } = await cut('elev2'); assert.deepEqual(deckMap(skin(d, TOP), 2), before); assert.ok(skin(d, ['hull']).length < skin(d, TOP).length);
});
test('船的可動零件認得 mast1、mast12', () => {
  for (const n of ['mast1', 'mast12', 'elev1']) assert.equal(kindOf(n), 'joint'); for (const n of ['mast', 'mast1a', 'mastx']) assert.equal(kindOf(n), null); assert.equal(kindOf('mast1_m'), 'mesh');
});
