// 匯入的近景：接點、轉軸、砲座表照平常版；closeSteps 切改近景自己的網格
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT, ship } from './helper.mjs';
import { open, own } from './close-helper.mjs';
import { accept } from '../../models/import-classic.mjs';
import { find } from '../../models/lib/doc.mjs';
import { joints } from '../../models/lib/meta.mjs';
import { state } from '../../models/lib/classic.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
const real = () => readJson(`${ROOT}/packs/pacific/models/sea/yamato-1945/patch.json`).steps.filter((s) => s.do !== 'far'); const patch = (s, fn) => { const v = readJson(`${s.d}/patch.json`); fn(v); writeJson(`${s.d}/patch.json`, v); };
const PROP = { x: [8.6, 13.3], y: [-10.3, -5.8], z: [98.3, 100.9] }; const RUD = { x: [-1, 1], y: [-9, -2], z: [121.6, 127.4] }; const cut = (into) => ({ do: 'split', node: 'hull', by: 'lump', into, why: '舵與螺旋槳要會動' });
const turn = (node, at, axis) => ({ do: 'joint', node, at, axis, min: -0.6, max: 0.6, rate: 0.06, why: '會動' });
// 位置、轉軸、射界、掛在哪裡，不含量出來的長度（兩邊的網格本來就不一樣細）
const where = (d, root) => Object.fromEntries(Object.entries(joints(d, root)).map(([k, { size, lenM, ...j }]) => [k, { ...j, parent: j.parent === root ? 'ROOT' : j.parent }]));
test('大和：平常版的修補清單做完，近景的接點、轉軸、砲座表逐字相同；舵與螺旋槳從近景的船身切出來', async (t) => {
  const x = await ship(t, [cut({ prop1: [PROP], rud1: [RUD] }), turn('prop1', [10.8, -7.6, 99.6], [0, 0, 1]), turn('rud1', [0, -5.5, 123.5], [0, 1, 0]), ...real()], { close: true }); await accept(x.s.repo(), x.s.repo().models.get('_fake.big')); // 第一次量的時候還沒有 closeSteps
  await assert.rejects(x.build(), (e) => /近景和平常版對不上/.test(e.message) && /近景少了會動的 prop1/.test(e.message) && /近景少了會動的 rud1/.test(e.message));
  patch(x, (v) => { v.closeSteps = [cut({ prop1: [PROP], rud1: [RUD] })]; }); await assert.rejects(x.build(), /closeSteps 第 1 步.*expect/s); assert.deepEqual(await accept(x.s.repo(), x.s.repo().models.get('_fake.big')), ['closeSteps 第 1 步 split hull']);
  const { index, log } = await x.build(); const [a, b] = [await open(x.s, index.layers.near), await open(x.s, index.layers.close[0])]; const [p, q] = [where(a, 'LOD0'), where(b, 'CLOSE')]; assert.ok(Object.keys(p).length > 60 && p.cut_1 && p.rud1); assert.equal(JSON.stringify(q), JSON.stringify(p), '一個字都不差');
  assert.deepEqual(find(b, 'CLOSE').getExtras().mounts, find(a, 'LOD0').getExtras().mounts); for (const n of ['prop1', 'rud1', 'T1']) assert.deepEqual(find(b, n).getExtras(), find(a, n).getExtras(), n); assert.ok(own(find(b, 'rud1')) > 0, '舵的網格是近景自己的'); assert.ok(log);
  for (const n of ['rud1', 'prop1', 'T1g0']) { const [v, w] = [state(a, n), state(b, n)]; assert.ok([0, 1].every((i) => Math.abs(v.box[i][2] - w.box[i][2]) < 0.15), `${n} 換了轉軸，網格還在原地`); }
});
test('closeSteps：挑出一塊搬開、拿掉一塊，平常版不變', async (t) => {
  const x = await ship(t, [], { close: true }); const old = await x.build(); const repo = () => x.s.repo(); const E = '_fake.big';
  patch(x, (v) => { v.closeSteps = [cut({ blade: [PROP], plate: [RUD] }), { do: 'move', node: 'blade', by: [0, 0, -0.5], why: '往前半公尺' }, { do: 'drop', node: 'plate', why: '懸空' }]; }); await accept(repo(), repo().models.get(E));
  const r = await x.build(); const [a, b] = [await open(x.s, old.index.layers.close[0]), await open(x.s, r.index.layers.close[0])]; assert.equal(r.index.layers.near.file, old.index.layers.near.file, '平常版不變'); assert.ok(own(find(b, 'CLOSE')) < own(find(a, 'CLOSE'))); const want = readJson(`${x.d}/patch.json`).closeSteps; assert.equal(own(find(a, 'CLOSE')) - own(find(b, 'CLOSE')), want[2].expect.tris, '只少拿掉的那一塊');
  assert.ok(Math.abs(want[1].expect.box[0][2] - 98.4) < 0.05); patch(x, (v) => { v.closeSteps[1].node = 'T1'; }); await accept(repo(), repo().models.get(E)).then(() => assert.fail('要停'), (e) => assert.match(e.message, /T1/));
});
test('closeSteps 寫錯：沒有近景檔、寫了換砲的步驟，都停下來講清楚', async (t) => {
  const x = await ship(t, []); patch(x, (v) => { v.closeSteps = [{ do: 'drop', node: 'fine', why: 'x' }]; }); await assert.rejects(x.build(), /沒有匯入的近景（source-close\.glb）/);
  const y = await ship(t, [], { close: true }); patch(y, (v) => { v.closeSteps = [{ do: 'part', part: 'fake-gun', swap: 'aa25', why: 'x' }]; }); await assert.rejects(y.build(), /換砲與接點寫在 steps/);
});
