// 近景由修補程式產生（tools/models/patches/<代號>.mjs 匯出的 close），匯入船用 detail/3～5.json
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { ship } from './helper.mjs';
import { ADD, BOX, level5, open, own, program } from './close-helper.mjs';
import { find, primTris, roots } from '../../models/lib/doc.mjs';
import { jointDiff } from '../../models/lib/inspect/checks.mjs';
import { joints } from '../../models/lib/meta.mjs';
import { mountsOf, placesOf } from '../../models/lib/mounts.mjs';
import { writeJson } from '../../models/lib/util.mjs';
const DET = { why: 'x', src: 'x', conf: '高' };

test('沒有近景檔：close 拿到平常版的複本，加的東西只在近景，接點逐字相同，新加的有陰影', async (t) => {
  const { s, build } = await ship(t); const old = await build(); assert.deepEqual(old.index.layers.close, []); program(s, ADD); const r = await build(); assert.equal(globalThis.closeFrom, 'copy'); assert.deepEqual(r.rules.bad, []); assert.equal(r.index.layers.near.file, old.index.layers.near.file, '平常版不變'); assert.equal(r.index.layers.far.file, old.index.layers.far.file);
  const [near, close] = [await open(s, r.index.layers.near), await open(s, r.index.layers.close[0])]; assert.deepEqual(jointDiff(joints(close, 'CLOSE', r.meta.flags), joints(near, 'LOD0', r.meta.flags)), []); assert.equal(own(find(close, 'CLOSE')), own(find(near, 'LOD0')) + 2 * BOX); assert.equal(own(find(close, 'T1')), own(find(near, 'T1')) + BOX, '加在砲塔上的跟著砲塔'); assert.equal(find(close, 'ladder'), null); assert.ok(!roots(close).some((n) => /^LOD/.test(n.getName())));
  const added = find(close, 'fine').getMesh().listPrimitives().find((p) => primTris(p) === BOX); const c = added.getAttribute('COLOR_0'); const shade = Array.from({ length: c.getCount() }, (_, i) => c.getElement(i, [])); assert.ok(shade.every(([x, y, z]) => x === y && y === z), '漆色烤在頂點顏色的模型，陰影是灰階'); assert.ok(Math.min(...shade.map(([x]) => x)) < 0.9, '底下有甲板擋光');
});
test('匯入船用 detail/3～5.json：第 4 級平常版與近景都有，第 5 級只在近景，同代號的換成細的；近景的零件用比較細的那一份', async (t) => {
  const { s, d, build } = await ship(t); level5(d); fs.mkdirSync(`${d}/detail`, { recursive: true }); const put = (l, list) => writeJson(`${d}/detail/${l}.json`, list); put(4, [{ id: 'a', part: 'fake-gun', at: [2, 'deck', -100], ...DET }]); const n4 = await build(); assert.equal(find(await open(s, n4.index.layers.near), 'LOD0').getExtras().placed['fake-gun'].length, 1);
  put(5, [{ id: 'a', part: 'fake-gun', at: [2, 'deck', -100], yaw: 1, ...DET }, { id: 'b', part: 'fake-gun', at: [-2, 'deck', -100], ...DET }]); await assert.rejects(build(), /第 5 級的細節（a、b），母檔沒有近景可以放/); program(s, 'export function close() {}'); const r = await build(); assert.deepEqual(r.rules.bad, []);
  const [near, close] = [await open(s, r.index.layers.near), await open(s, r.index.layers.close[0])]; const at = (x, root) => placesOf(find(x, root).getExtras()).filter(([id]) => id === 'fake-gun').map(([, p, yaw]) => [p[0], yaw]); assert.deepEqual(at(near, 'LOD0'), [[2, 0]]); assert.deepEqual(at(close, 'CLOSE'), [[2, 1], [-2, 0]]); assert.ok(find(near, 'LOD0').getExtras().placed['fake-gun'][0][1] > 5, '落在甲板上');
  assert.deepEqual(mountsOf(find(close, 'CLOSE').getExtras()), mountsOf(find(near, 'LOD0').getExtras())); put(5, [{ id: 'aa1', part: 'fake-gun', at: [2, 'deck', -100], ...DET }]); await assert.rejects(build(), /aa1 和砲座或節點同代號/);
});
