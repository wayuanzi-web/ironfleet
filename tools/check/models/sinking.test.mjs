// 沉沒時材質合併版：外觀不變、繪製次數變少、換上那一刻砲塔不會彈回去
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { buildAny } from '../../models/lib/check.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { camera, differ } from '../../models/lib/gallery/shots.mjs';
import { Document, bbox, find, nodes, triangles } from '../../models/lib/doc.mjs';
import { shapes } from '../../models/lib/geom.mjs';
import { meshOf } from '../../models/lib/mesh.mjs';
import { jointDiff } from '../../models/lib/inspect/checks.mjs';
import { joints } from '../../models/lib/meta.mjs';
import { sinking } from '../../models/lib/sinking.mjs';
import { writeJson } from '../../models/lib/util.mjs';
import { sand, ship } from './helper.mjs';
import { level5, open, own } from './close-helper.mjs';
const near = (a, b, why) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.02, `${why}：${a} 和 ${b}`));
async function same(s, r, of, layer, root) { // 和原來那一層比：三角形、外框、接點、擺放表
  const l = r.index.layers.sinking.find((q) => q.of === of); const [a, b] = [await open(s, layer), await open(s, l)]; const [p, q] = [find(a, root), find(b, root)]; assert.equal(own(q), own(p), '三角形一個不少'); const [x, y] = [p, q].map((n) => bbox(triangles(n))); near(x.lo, y.lo, '外框'); near(x.hi, y.hi, '外框'); assert.deepEqual(jointDiff(joints(a, root), joints(b, root)), []); assert.deepEqual(q.getExtras(), p.getExtras());
  const skin = find(b, 'moving'); assert.ok(skin.getSkin() && skin.getMesh().listPrimitives().every((m) => m.getAttribute('JOINTS_0'))); assert.equal(skin.getSkin().listJoints().length, new Set(skin.getSkin().listJoints()).size); for (const n of ['fine', 'hull', 'moving']) { const m = find(b, n).getMesh().listPrimitives().map((z) => z.getMaterial()); assert.equal(new Set(m).size, m.length, `${n} 每種材質只有一片`); } return { l, a, b };
}
test('大和 5 級：平常版與近景各一份，剖成兩半約 45 次；砲塔轉到哪裡，換上的那一格都看不出差別', async (t) => {
  const x = await ship(t, [], { close: true }); const four = await x.build(); assert.equal('sinking' in four.index.layers, false, '不到 5 級的不做'); level5(x.d); const r = await x.build(); assert.deepEqual(r.rules.bad, []); assert.equal(r.index.layers.near.file, four.index.layers.near.file, '原來那一層不動'); assert.equal(r.index.layers.close[0].file, four.index.layers.close[0].file); assert.ok(r.meta.bytes.sinking > 0);
  const n = await same(x.s, r, 'near', r.index.layers.near, 'LOD0'); const c = await same(x.s, r, 'close', r.index.layers.close[0], 'CLOSE'); const bags = [...nodes(c.b)].filter((q) => /^[TS]\d+g\d+b$/.test(q.name) && q.node.getMesh()); assert.ok(bags.length > 0, '會變形的砲衣自己留著');
  assert.ok(n.l.draws * 2 <= 45, `平常版剖開 ${n.l.draws * 2} 次`); assert.ok((c.l.draws - bags.length) * 2 + bags.length <= 55, `近景剖開 ${(c.l.draws - bags.length) * 2 + bags.length} 次（砲衣只在一邊）`); assert.ok(n.l.draws < r.meta.draws.LOD0 / 2);
  const g = await buildGallery(x.s.repo(), { out: x.s.out, only: x.only }); const cam = await camera(g.dir, { w: 480, h: 300 }); t.after(() => cam.close()); const shot = async (o) => (await cam.shot({ ref: '_fake.big', joint: '*', turn: 0.8, ...o })).png; const V = [{ az: 60, zoom: 1.1 }, { az: 100, zoom: 4, look: [0, 10, -42] }, { az: 215, el: 24, zoom: 3, look: [0, 12, 50], hurt: 0.7 }];
  for (const v of V) for (const [a, b] of [['LOD0', 'SINK_NEAR'], ['CLOSE', 'SINK_CLOSE']]) { const [p, q] = [await shot({ ...v, lod: a }), await shot({ ...v, lod: b })]; const d = await differ(p, q); assert.ok(d.frac < 0.006, `${b} 差 ${d.frac}`); if (v.zoom === 4) assert.ok((await differ(p, await shot({ ...v, lod: b, turn: 0.5 }))).frac > 0.02, '砲塔真的有轉，才算比過'); }
});
test('自己做的 5 級船也有一份；網格直接掛在根節點上會停', async (t) => {
  const s = await sand(t); const d = s.at('models/sea/fake-ship-a'); level5(d); writeJson(`${d}/detail/5.json`, [{ id: 'locker-9', part: 'fake-locker', at: [2.2, 'deck', 6], yaw: 0, why: '多一個箱子', src: '測試', conf: '假設' }]); const R = s.repo(); const r = await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); assert.deepEqual(r.rules.bad, []); assert.deepEqual(r.index.layers.sinking.map((l) => l.of), ['near', 'close']); assert.ok(r.index.layers.sinking.every((l) => fs.existsSync(`${s.out}/assets/${l.file}`)));
  const { b } = await same(s, r, 'near', r.index.layers.near, 'LOD0'); await same(s, r, 'close', r.index.layers.close[0], 'CLOSE'); const T = find(b, 'T1'); assert.ok(find(b, 'moving').getSkin().listJoints().includes(T) || T.listChildren().length > 0); const whole = await open(s, r.index.layers.near); find(whole, 'LOD0').setMesh(find(whole, 'hull').getMesh()); assert.throws(() => sinking(whole, 'LOD0'), /自己帶著網格/);
});
test('會倒的分塊、會掉的零件：合併版留著同名的節點，搬走它，船上就真的少那一塊', () => {
  const d = new Document(); d.createBuffer(); const sc = d.createScene(); d.getRoot().setDefaultScene(sc); const L = d.createNode('LOD0'); sc.addChild(L); const mat = new Map(); const box = (name, at, up = L) => { const n = d.createNode(name).setMesh(meshOf(d, name, [...shapes([{ shape: 'box', mat: 'paint', lib: 'steel-deck', at, size: [2, 2, 2] }]).values()])); for (const p of n.getMesh().listPrimitives()) { const m = p.getMaterial(); if (!mat.has(m.getName())) mat.set(m.getName(), m); p.setMaterial(mat.get(m.getName())); } up.addChild(n); return n; };
  box('super', [0, 0, 0]); box('deck', [0, 0, 9]); box('chunk_mast', [0, 9, 0]); box('drop_funnel', [0, 5, 4]); const T = d.createNode('T1').setTranslation([0, 1, -9]).setExtras({ axis: [0, 1, 0], min: -1, max: 1 }); L.addChild(T); box('T1_m', [0, 0, 0], T); box('drop_hatch', [0, 2, 0], T); const s = sinking(d, 'LOD0'); const bones = find(s, 'moving').getSkin().listJoints().map((n) => n.getName()).sort(); assert.deepEqual(bones, ['T1', 'chunk_mast', 'drop_funnel', 'drop_hatch']); assert.equal(find(s, 'drop_hatch').getParentNode().getName(), 'T1');
  const top = () => bbox(triangles(find(s, 'LOD0'))).hi[1]; near([top()], [11], '桅杆還在'); find(s, 'chunk_mast').setScale([0, 0, 0]); near([top()], [7], '桅杆縮到 0，剩煙囪最高'); find(s, 'drop_funnel').setScale([0, 0, 0]); near([top()], [5], '煙囪也掉了，剩砲塔上的艙蓋'); find(s, 'T1').setScale([0, 0, 0]); near([top()], [2], '藏砲塔，上面的零件跟著不見');
});
