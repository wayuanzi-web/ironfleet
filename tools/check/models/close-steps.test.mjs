// 匯入的近景：接點、轉軸、砲座表照平常版；closeSteps 切改近景自己的網格
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROOT, ship } from './helper.mjs';
import { open, own } from './close-helper.mjs';
import { accept } from '../../models/import-classic.mjs';
import { bbox, find, triangles } from '../../models/lib/doc.mjs';
import { joints } from '../../models/lib/meta.mjs';
import { state } from '../../models/lib/classic.mjs';
import { mirror } from '../../models/lib/close.mjs';
import { shapes } from '../../models/lib/geom.mjs';
import { meshOf } from '../../models/lib/mesh.mjs';
import { Document } from '../../models/lib/doc.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
// 拿真的大和當樣本：模型自己切出來會動的（舵、螺旋槳）、破口、會掉的零件先拿掉，比的是「本來沒有、加上去」
const bare = (steps) => steps.filter((s) => s.do !== 'far' && ![s.node || '', ...Object.keys(s.into || {})].some((n) => /^(rud|prop)\d$/.test(n))).map(({ breaches, drops, ...s }) => s);
const real = () => bare(readJson(`${ROOT}/packs/pacific/models/sea/yamato-1945/patch.json`).steps); const patch = (s, fn) => { const v = readJson(`${s.d}/patch.json`); fn(v); writeJson(`${s.d}/patch.json`, v); };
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
  const y = await ship(t, [], { close: true }); patch(y, (v) => { v.closeSteps = [{ do: 'part', part: 'fake-gun', swap: 'aa25', why: 'x' }]; }); await assert.rejects(y.build(), /換砲、接點、轉軸寫在 steps/);
  patch(y, (v) => { v.closeSteps = [turn('S1', [0, 14, -12.7], [0, 1, 0])]; }); await assert.rejects(y.build(), /closeSteps 不能寫 joint/); patch(y, (v) => { v.closeSteps = [{ do: 'move', node: 'part_aa25', by: [0, 1, 0], why: 'x' }]; }); await assert.rejects(accept(y.s.repo(), y.s.repo().models.get('_fake.big')).then(() => y.build()), /part_aa25 是原型/);
});
test('倒塌分塊：從船身切的，近景少了會停、切了就過；用形狀做的，近景自動有一份', async (t) => {
  const mast = { mast: { zone: 'bridge', nodes: ['chunk_mast'], pivot: [0, -3, 122] } }; const x = await ship(t, [cut({ chunk_mast: [RUD] }), ...real().map((s) => (s.do === 'anchors' ? { ...s, chunks: mast } : s))], { close: true }); const go = () => accept(x.s.repo(), x.s.repo().models.get('_fake.big')); await go();
  await assert.rejects(x.build(), (e) => /近景和平常版對不上/.test(e.message) && /近景少了倒塌分塊 chunk_mast/.test(e.message)); patch(x, (v) => { v.closeSteps = [cut({ chunk_mast: [RUD] })]; }); await go(); let r = await x.build(); let b = await open(x.s, r.index.layers.close[0]); assert.ok(own(find(b, 'chunk_mast')) > 0); assert.ok(find(b, 'CLOSE').getExtras().chunks.mast); assert.deepEqual(find(b, 'CLOSE').getExtras().chunks, find(await open(x.s, r.index.layers.near), 'LOD0').getExtras().chunks); assert.deepEqual(r.rules.warn.filter((w) => /closeSteps/.test(w)), []);
  const box = [{ shape: 'box', mat: 'paint', lib: 'steel-deck', at: [0, 20, 30], size: [2, 3, 2] }]; patch(x, (v) => { v.steps = v.steps.slice(1).map((s) => (s.chunks ? { ...s, chunks: { mast: { ...mast.mast, shapes: box } } } : s)); delete v.closeSteps; }); await go(); r = await x.build(); b = await open(x.s, r.index.layers.close[0]); assert.ok(own(find(b, 'chunk_mast')) > 0); assert.equal(own(find(b, 'chunk_mast')), own(find(await open(x.s, r.index.layers.near), 'chunk_mast'))); assert.match(r.rules.warn.join('\n'), /近景沒有跟著改：要改寫在 closeSteps/);
});
// 小模型：平常版 T1 底下一根砲管；近景每次弄錯一種
const toy = (root, { T = [0, 5, 0], G = [0, 1, -2], gun = 'T1', ids = [1], proto = true, more } = {}) => {
  const d = new Document(); d.createBuffer(); const s = d.createScene(); const L = d.createNode(root); s.addChild(L); d.getRoot().setDefaultScene(s); const box = (name, at) => d.createNode(name).setMesh(meshOf(d, name, [...shapes([{ shape: 'box', mat: 'paint', lib: 'steel-deck', at, size: [1, 1, 4] }]).values()])); const spin = { axis: [0, 1, 0], min: -1, max: 1 };
  L.addChild(box('hull', [0, 0, 0])); const t = d.createNode('T1').setTranslation(T).setExtras({ ...spin }); L.addChild(t); t.addChild(box('T1_m', [-T[0], 5 - T[1], -T[2]])); const g = d.createNode('T1g0').setTranslation(G).setExtras({ ...spin, axis: [1, 0, 0] }); (gun === 'T1' ? t : L).addChild(g); const o = gun === 'T1' ? T : [0, 0, 0]; g.addChild(box('T1g0_m', [-G[0] - o[0], 6 - G[1] - o[1], -4 - G[2] - o[2]])); if (more) L.addChild(box(more, [0, 9, 0]).setExtras({ ...spin })); L.setExtras({ mounts: ids.map((i) => ({ id: `aa${i}`, part: 'gun', at: [0, 3, i], yaw: 0 })) }); if (proto) s.addChild(box('part_gun', [0, 0, 0])); return d;
};
test('近景和平常版不一樣的各種樣子：多了、掛錯地方、少砲座、少原型、切錯塊，各自講清楚', () => {
  const no = (o, want) => assert.throws(() => mirror(toy('LOD0'), toy('CLOSE', o)), want); mirror(toy('LOD0'), toy('CLOSE')); no({ more: 'rud1' }, /近景多了會動的 rud1/); no({ gun: 'CLOSE' }, /近景的 T1g0 掛在 CLOSE 底下，平常版掛在 T1 底下/); no({ ids: [] }, /近景沒有砲座 aa1/); no({ proto: false }, /近景沒有砲的原型 part_gun/);
  const far = toy('CLOSE'); find(far, 'T1g0_m').setTranslation([20, 0, 0]); assert.throws(() => mirror(toy('LOD0'), far), /近景的 T1g0 和平常版那一塊的中心差 .* 公尺，可能切錯塊/);
});
test('兩邊的轉軸位置不同，上一層也不同：轉軸照平常版，網格全部留在原地', () => {
  const c = toy('CLOSE', { T: [0, 7, 1], G: [0, 0, -1] }); const at = (n) => bbox(triangles(find(c, n))); const was = ['T1_m', 'T1g0_m'].map(at); const n = toy('LOD0'); mirror(n, c); ['T1_m', 'T1g0_m'].forEach((k, i) => { for (const e of ['lo', 'hi']) at(k)[e].forEach((v, j) => assert.ok(Math.abs(v - was[i][e][j]) < 1e-5, k)); }); for (const k of ['T1', 'T1g0']) assert.deepEqual(find(c, k).getWorldTranslation(), find(n, k).getWorldTranslation());
});
test('closeSteps 和會掉的零件一起寫：切出來的舵、螺旋槳還在，煙囪平常版與近景都搬走，三角形一個不差', async (t) => {
  const steps = (drops) => [cut({ prop1: [PROP], rud1: [RUD] }), turn('prop1', [10.8, -7.6, 99.6], [0, 0, 1]), turn('rud1', [0, -5.5, 123.5], [0, 1, 0]), ...real().map((s) => (s.do === 'anchors' && drops ? { ...s, drops } : s))]; const FUNNEL = { funnel: { zone: 'mid', pick: [{ x: [-5, 5], y: [16.4, 31.5], z: [14, 31] }], pivot: [0, 17, 22], fall: [1, 0, 0] } };
  const go = async (drops) => { const x = await ship(t, steps(drops), { close: true }); patch(x, (v) => { v.closeSteps = [cut({ prop1: [PROP], rud1: [RUD] })]; }); await accept(x.s.repo(), x.s.repo().models.get('_fake.big')); const r = await x.build(); return [await open(x.s, r.index.layers.near), await open(x.s, r.index.layers.close[0])]; };
  const [a, b] = [await go(null), await go(FUNNEL)]; const size = (d, n) => bbox(triangles(find(d, n))); const all = (d, i) => triangles(find(d, i ? 'CLOSE' : 'LOD0')).length;
  for (const i of [0, 1]) { const name = i ? '近景' : '平常版'; assert.equal(find(a[i], 'drop_funnel'), null); assert.ok(own(find(b[i], 'drop_funnel')) > 1000, `${name}的煙囪沒有搬走`); assert.equal(all(b[i], i), all(a[i], i), `${name}的三角形數變了`); for (const n of ['prop1', 'rud1']) { assert.equal(triangles(find(b[i], n)).length, triangles(find(a[i], n)).length); assert.deepEqual(size(b[i], n), size(a[i], n), `${name}的 ${n}`); } }
});
