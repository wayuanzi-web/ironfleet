// 零件庫的零件自己指定漆色的，放在哪一種船上都要是那個顏色：匯入的船以前會變成船的灰色
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { find, nodes } from '../../models/lib/doc.mjs';
import { writeJson } from '../../models/lib/util.mjs';
import { open } from './close-helper.mjs';
import { ROOT, ship } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';

test('水偵放在自己做的船和匯入的船上，底色一樣，近景也一樣；船自己的材質不變', async (t) => {
  const w = await ship(t, [], { close: true }); const { s, d } = w; for (const p of ['materials', 'models/parts/jp-e13a']) fs.cpSync(path.join(ROOT, 'packs/pacific', p), path.join(s.dir, 'packs/pacific', p), { recursive: true });
  const plain = await w.build(); const plane = [{ id: 'plane', part: 'pacific.jp-e13a', at: [0, 20, 60], why: '測試', src: '測試', conf: '測試' }]; fs.mkdirSync(`${d}/detail`, { recursive: true }); writeJson(`${d}/detail/3.json`, plane);
  s.edit('models/sea/fake-ship-a/detail/3.json', (l) => [...l, ...plane]); const R = s.repo(); const own = await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); const big = await w.build();
  const paint = (doc) => { const o = {}; for (const { node } of nodes(doc, [find(doc, 'part_jp-e13a')])) for (const p of node.getMesh()?.listPrimitives() || []) { const m = p.getMaterial(); const { lib } = m.getExtras(); if (/^paint-jp/.test(lib)) o[lib] = m.getBaseColorFactor().map((v) => +v.toFixed(4)); } return o; };
  const a = paint(own.doc); assert.deepEqual(Object.keys(a).sort(), ['paint-jp-air-gray', 'paint-jp-air-green', 'paint-jp-red']); assert.equal(new Set(Object.values(a).map(String)).size, 3); assert.deepEqual(paint(big.doc), a); assert.deepEqual(paint(await open(s, big.index.layers.near)), a); assert.deepEqual(paint(await open(s, big.index.layers.close[0])), a);
  const rest = (doc) => doc.getRoot().listMaterials().filter((m) => !/^paint-jp/.test(m.getExtras().lib)).map((m) => [m.getName(), m.getExtras().lib, ...m.getBaseColorFactor()].join()).sort(); const was = rest(plain.doc); const now = rest(big.doc); assert.ok(was.every((x) => now.includes(x)));
});
