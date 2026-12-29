// 展示頁與截圖：真的用瀏覽器打開，看得到東西、沒有錯誤；改共用機砲一處，用到它的船截圖都變。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { git, sand, ship } from './helper.mjs';
import { bbox, find, roots, triangles } from '../../models/lib/doc.mjs';
import { placesOf } from '../../models/lib/mounts.mjs';
import { read } from '../../models/lib/process.mjs';
import { buildBefore, buildGallery } from '../../models/lib/gallery/build.mjs';
import { camera, differ, shoot } from '../../models/lib/gallery/shots.mjs';
import { publish } from '../../models/lib/gallery/publish.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { accept } from '../../models/import-classic.mjs';
const small = { w: 240, h: 150, scale: 1 };
test('展示頁：三種距離、三級受損、兩種漆色、可動零件，每一樣畫面都真的會變', async (t) => {
  const s = await sand(t); const g = await buildGallery(s.repo(), { out: s.out }); assert.equal(g.models.length, 3); assert.ok(!fs.readFileSync(path.join(g.dir, 'gallery.json'), 'utf8').includes('fake-two'), '鎖住的場不可以出現在展示頁'); const c = await camera(g.dir, { w: 480, h: 300 }); t.after(() => c.close()); const ref = '_fake.fake-ship-a'; const mid = await c.shot({ ref, az: 125 }); assert.equal(mid.info.lod, 'LOD0'); const st = await sharp(mid.png).stats(); assert.ok(st.channels[0].stdev > 5, '畫面是空的'); assert.equal((await differ(mid.png, (await c.shot({ ref, az: 125 })).png)).frac, 0, '同一份設定要畫出一樣的圖');
  for (const [what, set, min] of [['受損 0.35', { hurt: 0.35 }, 0.002], ['受損 0.7', { hurt: 0.7 }, 0.01], ['受損 1', { hurt: 1 }, 0.02], ['換漆色', { paint: 'us-ship-navy-blue-5n' }, 0.03], ['轉動', { joint: 'T1', turn: 0 }, 0.0005], ['接點', { show: { zones: true, points: true } }, 0.005]]) { const d = (await differ(mid.png, (await c.shot({ ref, az: 125, ...set })).png)).frac; assert.ok(d > min, `${what} 只差 ${d}`); } const far = await c.shot({ ref, az: 125, view: 'far' }); assert.equal(far.info.lod, 'LOD2'); assert.equal((await c.shot({ ref, az: 125, view: 'near' })).info.lod, 'LOD0');
});
test('改共用機砲一處：用到它的船截圖都變；只改一艘的零件，別艘不必重拍', async (t) => {
  const s = await sand(t); s.edit('models/parts/fake-gun/params.json', (p) => { p.shapes[0].r *= 1.6; p.shapes[1].size = [2.4, 1.8, 2.2]; }); const before = await buildBefore(s.repo(), 'main', s.out); assert.deepEqual([...before.keys()].sort(), ['_fake.fake-ship-a', '_fake.fake-ship-a-late', '_fake.fake-ship-b']); const g = await buildGallery(s.repo(), { out: s.out, before }); const r = await shoot(g.dir, path.join(s.dir, 'shots'), small); for (const x of r) { assert.ok(x.diff > 0.001, `${x.ref} 的截圖沒有變：${x.diff}`); assert.equal(x.files.length, 4); }
  const s2 = await sand(t); s2.edit('models/sea/fake-ship-b/params.json', (p) => { p.blocks[0].size[1] += 1; }); const b2 = await buildBefore(s2.repo(), 'main', s2.out); assert.deepEqual([...b2.keys()], ['_fake.fake-ship-b']); assert.deepEqual((await buildGallery(s2.repo(), { out: s2.out, before: b2 })).changed, ['_fake.fake-ship-b']); assert.ok(readJson(path.join(s2.out, '25-gallery/gallery.json')).models.find((m) => m.before));
});
test('放上公開網站：沒有 check:publish 不推；不過不推；過了只新增，不覆寫也不刪別人的', async (t) => {
  const s = await sand(t); assert.match((await publish(s.repo(), { out: s.out })).note, /還沒有 check:publish/); const far = path.join(s.dir, '../', `${path.basename(s.dir)}-site`); t.after(() => fs.rmSync(far, { recursive: true, force: true })); git(s.dir, 'init', '-q', '--bare', far); git(s.dir, 'remote', 'add', 'origin', far); git(s.dir, 'checkout', '-q', '--orphan', 'gh-pages'); git(s.dir, 'rm', '-rfq', '--cached', '.'); fs.writeFileSync(path.join(s.dir, 'index.html'), 'home'); git(s.dir, 'add', 'index.html'); git(s.dir, 'commit', '-q', '-m', 'site'); git(s.dir, 'push', '-q', 'origin', 'gh-pages'); git(s.dir, 'checkout', '-qf', 'work');
  await assert.rejects(publish(s.repo(), { out: s.out, check: () => { throw new Error('掃到不該公開的'); } }), /掃到不該公開的/); assert.equal(git(far, 'rev-list', '--count', 'gh-pages'), '1'); const r = await publish(s.repo(), { out: s.out, check: () => {} }); assert.equal(r.changed, true); const list = git(far, 'ls-tree', '-r', '--name-only', 'gh-pages').split('\n'); assert.ok(list.includes('index.html') && list.includes('preview/25-gallery/index.html') && list.some((f) => /^assets\/[0-9a-f]{20}\.glb$/.test(f)) && list.some((f) => /^assets\/index\//.test(f))); assert.ok(!list.some((f) => f.startsWith('preview/25-gallery/assets/')), '產物只放一份'); assert.equal((await publish(s.repo(), { out: s.out, check: () => {} })).changed, false);
});
// 展示頁「畫出來」的每一座小砲、每一個細節零件，和成品檔裡那個零件比：長寬高、離擺放點多遠
const listed = (g) => readJson(path.join(g.dir, 'gallery.json')).models;
async function sizes(c, out, ref, m, meta, guns) {
  const near = (a, b, why) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.02, `${why}：畫出來 ${a.map((x) => x.toFixed(2))}，應該 ${b.map((x) => x.toFixed(2))}`)); let n = 0;
  for (const [view, layer, root] of [['mid', m.index.layers.near, 'LOD0'], ...(m.index.layers.close[0] ? [['near', m.index.layers.close[0], 'CLOSE']] : [])]) {
    assert.equal((await c.shot({ ref, view })).info.lod, root); const drawn = await c.page.evaluate(() => window.gallery.drawn()); const g = await read(fs.readFileSync(path.join(out, 'assets', layer.file))); const want = placesOf(roots(g).find((x) => x.getName() === root).getExtras()).filter(([id]) => find(g, `part_${id}`)); assert.equal(drawn.length, want.length, `${ref} ${view}：每一個都要畫`); assert.ok(want.length > 0); // 砲畫在船身裡的沒有原型，不用擺
    for (const [id, at, lo, hi] of drawn) { const w = want.find((q) => q[0] === id && q[1].every((v, i) => Math.abs(v - at[i]) < 1e-6)); const b = bbox(triangles(find(g, `part_${id}`))); near(lo, b.lo.map((v) => v * w[3]), `${ref} ${view} ${id} 低點`); near(hi, b.hi.map((v) => v * w[3]), `${ref} ${view} ${id} 高點`);
      if (view === 'mid') { const j = Object.entries(meta.joints).find(([k, q]) => k.startsWith('mount:') && q.at.every((v, i) => Math.abs(v - at[i]) < 0.006)); if (j) { n++; near(hi.map((v, i) => v - lo[i]), j[1].size, `${ref} ${j[0]} 和 meta.json 的 size`); } } }
  }
  if (guns === undefined) guns = Object.keys(meta.joints).filter((k) => k.startsWith('mount:')).length; assert.equal(n, guns, '每一座砲都要比到 meta.json');
}
test('展示頁畫出來的小砲、細節零件，大小與位置等於成品與 meta.json：自己做的', async (t) => {
  const s = await sand(t); const g = await buildGallery(s.repo(), { out: s.out }); const c = await camera(g.dir, small); t.after(() => c.close()); for (const m of listed(g)) await sizes(c, s.out, m.ref, m, readJson(s.at(`models/sea/${m.ref.split('.')[1]}/meta.json`)));
});
test('展示頁畫出來的小砲大小等於成品與 meta.json：匯入的大和，平常版與近景 66 座都對', async (t) => {
  const { s, only, build } = await ship(t, [], { close: true }); const r = await build(); const g = await buildGallery(s.repo(), { out: s.out, only }); const c = await camera(g.dir, small); t.after(() => c.close()); await sizes(c, s.out, '_fake.big', listed(g).find((m) => m.ref === '_fake.big'), r.meta);
});
const slab = (axis, min, max) => ({ axis, ...(min !== null && { min }), ...(max !== null && { max }) }); // 從整艘一片裡切出一個方塊：其餘六塊叫 p1～p6
const carve = (name, [x0, x1], [y0, y1], [z0, z1]) => ({ p1: [slab('y', null, y0)], p2: [slab('y', y1, null)], p3: [slab('y', y0, y1), slab('z', null, z0)], p4: [slab('y', y0, y1), slab('z', z1, null)], p5: [slab('y', y0, y1), slab('z', z0, z1), slab('x', null, x0)], p6: [slab('y', y0, y1), slab('z', z0, z1), slab('x', x1, null)], [name]: [slab('y', y0, y1), slab('z', z0, z1), slab('x', x0, x1)] });
test('整艘一片網格的陽炎：切出主砲變成會轉的、切掉一座機砲換成零件庫的，展示頁畫出來的大小位置都對', async (t) => {
  const { s, d, only, build } = await ship(t, [], { file: 'kagero', flags: { vertexPaint: true, bakedParts: true, bakedMounts: true, noHull: true } }); const c0 = await camera((await buildGallery(s.repo(), { out: s.out, only })).dir, small); const plain = await c0.shot({ ref: '_fake.big', az: 60, view: 'near' }); assert.deepEqual(await c0.page.evaluate(() => window.gallery.drawn()), [], '砲已經畫在船身裡，不可以再擺一份'); await c0.close();
  const rest = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']; const steps = [{ do: 'split', node: 'LOD0_m', by: 'plane', into: carve('T1', [-1.95, 1.95], [7.3, 12], [-49.2, -38.1]), why: '切出艦首主砲' }, { do: 'merge', nodes: rest, to: 'super', why: '其餘併回一片' }, { do: 'joint', node: 'T1', at: [0, 7.3, -40.5], axis: [0, 1, 0], min: -2.6, max: 2.6, rate: 0.1, why: '主砲會轉' }, { do: 'split', node: 'super', by: 'plane', into: carve('chunk_old', [-1.3, 1.3], [8.33, 10.2], [-34.8, -30.2]), why: '切出舊機砲' }, { do: 'merge', nodes: rest, to: 'super2', why: '其餘併回一片' }, { do: 'rename', node: 'super2', to: 'super', why: '固定名稱' }, { do: 'part', part: 'fake-gun', mounts: [{ id: 'aa5' }], nodes: ['chunk_old'], why: '換成零件庫那一份' }];
  writeJson(`${d}/patch.json`, { ...readJson(`${d}/patch.json`), steps }); const R = s.repo(); await accept(R, R.models.get('_fake.big')); const r = await build(); assert.deepEqual(r.rules.bad, []); const seat = r.meta.joints['mount:aa5'].at; assert.deepEqual([seat[0], seat[2]], [0, -31.6]);
  assert.ok([9.22, 8.33].includes(seat[1]));
  assert.ok(r.meta.joints.T1.size[2] > 9);
  const g = await buildGallery(s.repo(), { out: s.out, only }); const c = await camera(g.dir, small); t.after(() => c.close()); await sizes(c, s.out, '_fake.big', listed(g)[0], r.meta, 1); const at = { ref: '_fake.big', az: 60, el: 30, zoom: 4, look: [0, 8, -42] }; const still = await c.shot({ ref: '_fake.big', az: 60, view: 'near' }); assert.ok((await differ(plain.png, still.png)).frac < 0.05, '其他地方不可以變'); assert.ok((await differ((await c.shot(at)).png, (await c.shot({ ...at, joint: 'T1', turn: 0.8 })).png)).frac > 0.02, '切出來的主砲看得到、會轉');
});
test('共用機砲整個放大（形狀比例不變）：用到它的船，對照圖要看得出來', async (t) => {
  const s = await sand(t); const k = (v) => (Array.isArray(v) ? v.map((x) => x * 3) : v * 3); s.edit('models/parts/fake-gun/params.json', (p) => { for (const q of [...p.shapes, ...p.guns.flatMap((x) => x.shapes)]) for (const f of ['from', 'to', 'at', 'size', 'r']) if (q[f] !== undefined) q[f] = k(q[f]); for (const x of p.guns) { x.at = k(x.at); x.muzzle = k(x.muzzle); } });
  const before = await buildBefore(s.repo(), 'main', s.out); const g = await buildGallery(s.repo(), { out: s.out, before }); const r = await shoot(g.dir, path.join(s.dir, 'shots'), small); assert.equal(r.length, 3); for (const x of r) assert.ok(x.diff > 0.02, `${x.ref} 的對照圖說差 ${x.diff}`);
});
