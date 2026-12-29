// 展示頁與截圖：真的用瀏覽器打開，看得到東西、沒有錯誤；改共用機砲一處，用到它的船截圖都變。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { git, sand } from './helper.mjs';
import { buildBefore, buildGallery } from '../../models/lib/gallery/build.mjs';
import { camera, differ, shoot } from '../../models/lib/gallery/shots.mjs';
import { publish } from '../../models/lib/gallery/publish.mjs';
import { readJson } from '../../models/lib/util.mjs';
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
