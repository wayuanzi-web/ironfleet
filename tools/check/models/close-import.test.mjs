// 匯入的近景（source-close.glb）：修補程式的 close 也能改它
import assert from 'node:assert/strict';
import test from 'node:test';
import { ship } from './helper.mjs';
import { ADD, BOX, open, own, program } from './close-helper.mjs';
import { find } from '../../models/lib/doc.mjs';
import { runClose } from '../../models/lib/close.mjs';
test('有近景檔：同一個 close 拿到匯入的近景，平常版不變，砲衣各自留著', async (t) => {
  const { s, build } = await ship(t, [], { close: true }); const old = await build(); program(s, ADD); const r = await build(); assert.equal(globalThis.closeFrom, 'import'); const [a, b] = [await open(s, old.index.layers.close[0]), await open(s, r.index.layers.close[0])];
  assert.equal(own(find(b, 'CLOSE')), own(find(a, 'CLOSE')) + 2 * BOX); assert.ok(find(b, 'S1g0b'), '砲衣各自留著'); assert.equal(r.index.layers.near.file, old.index.layers.near.file);
  const go = (close, from) => runClose(b, [{ ref: 'big', close }], { from }, () => {}); await assert.rejects(go(() => { throw new Error('壞了'); }, 'copy'), /big 的 close（平常版的複本）：壞了/); await assert.rejects(go(() => { throw new Error('壞了'); }, 'import'), /匯入的近景/);
  await assert.rejects(go((d) => { d.createMaterial('gold2'); }), /不認得的材質 gold2/); await assert.rejects(go((d) => { find(d, 'hull').addChild(d.createNode('x').setMesh(find(d, 'hull').getMesh())); }), /只能掛在 CLOSE 或會動的零件底下/);
});
