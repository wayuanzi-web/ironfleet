// 遠距層照 LOD0 重做：不掉船身、不留懸空塊、細長的留得住、包在裡面的不佔面數、最遠一層可以只留一種材質。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { sand, ship } from './helper.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { differ, shoot } from '../../models/lib/gallery/shots.mjs';
import { bbox, find, primTris, triangles } from '../../models/lib/doc.mjs';
import { bar, remake, settle, shrink, thin, visible } from '../../models/lib/far.mjs';
import { open, state } from '../../models/lib/classic.mjs';
import { read } from '../../models/lib/process.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { validate } from '../../models/lib/format.mjs';
import { contacts, lumpIds, Sets } from '../../models/lib/inspect/touch.mjs';
import { Mask, overlap } from '../../models/lib/inspect/outline.mjs';
const CORNER = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]; const FACE = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];
const box = (c, s) => FACE.flatMap((i) => CORNER[i].map((v, k) => c[k] + (v * s[k]) / 2)); // 12 個三角形
// 躺著的圓管：n 角、前後 m 段
const tube = ([x, y, z], rad, len, n = 24, m = 12) => { const at = (i, j) => [x + Math.cos((i / n) * Math.PI * 2) * rad, y + Math.sin((i / n) * Math.PI * 2) * rad, z - len / 2 + (len * j) / m]; const p = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) p.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1)); return p; };
const all = (p) => Array.from({ length: p.length / 9 }, (_, i) => i); const loose = (p, tol) => { const l = lumpIds(p); const n = Math.max(...l) + 1; const U = new Sets(n); for (const [a, b] of contacts(p, l, tol)) U.join(a, b); return new Set(Array.from({ length: n }, (_, i) => U.top(i))).size - 1; };
const side = (p, q) => { const b = bbox(p); const f = [[b.lo[2] - 1, b.lo[1] - 1], [b.hi[2] + 1, b.hi[1] + 1]]; const c = b.size[2] / 700; return overlap(new Mask(...f, c).soup(p), new Mask(...f, c).soup(q)); };
const HULL = tube([0, 0, 0], 5, 100, 48, 40);

test('丟小零件：大零件靠著的小墩子留下，沒人靠的小零件丟掉', () => {
  const p = [...HULL, ...box([0, 5.25, 0], [0.5, 1, 0.5]), ...box([0, 7.75, 0], [4, 4, 4]), ...box([0, 5.25, 20], [0.5, 1, 0.5])]; const n = HULL.length / 9; const on = new Set(thin(p, { dropM: 2, tol: 0.05 }));
  assert.ok(on.has(n), '墩子不見了，上面的箱子就懸空'); assert.ok(on.has(n + 12)); assert.ok(!on.has(n + 24)); assert.equal(loose(p.filter((_, i) => on.has(Math.floor(i / 9))), 0.05), 0);
});
test('離開船身的：差一點的貼回去，差太多的拿掉', () => {
  const p = [...HULL, ...box([0, 6.3, 0], [2, 2, 2]), ...box([0, 20, 0], [2, 2, 2])]; const n = HULL.length / 9; const on = settle(p, { tol: 0.05, move: 0.5 }); assert.equal(on.moved, 1); assert.equal(on.length, n + 12); assert.equal(loose(on.flatMap((t) => p.slice(t * 9, t * 9 + 9)), 0.05), 0);
});
test('細長的換成柱子：長度不變、粗細差不多；彎的天線、寬的箱子不換', () => {
  const p = tube([1, 2, 3], 0.4, 20); const b = bar(p, all(p)); assert.equal(b.p.length / 9, 12); const s = bbox(b.p).size; assert.ok(Math.abs(s[2] - 20) < 0.01); assert.ok(s[0] > 0.6 && s[0] < 1, `寬 ${s[0]}`); assert.equal(bar(p, all(p), { sides: 3 }).p.length / 9, 6);
  const wire = []; for (let i = 0; i < 20; i++) { const y = (k) => ((k - 10) / 10) ** 2 * 1.2; const [a, c] = [[0, y(i), i], [0, y(i + 1), i + 1]]; wire.push(...a, ...c, 0.02, c[1], c[2], ...a, 0.02, c[1], c[2], 0.02, a[1], a[2]); } assert.equal(bar(wire, all(wire)), null, '下垂的天線換成柱子會變成一根粗棍'); const q = box([0, 0, 0], [3, 3, 9]); assert.equal(bar(q, all(q)), null);
});
test('包在裡面看不到的不留；隔著玻璃的算看得到', () => {
  const shell = box([0, 0, 0], [10, 10, 10]); const p = [...shell, ...box([0, 0, 0], [2, 2, 2])]; assert.deepEqual(visible(p), all(shell)); assert.equal(visible(p, { clear: (t) => t < 12 }).length, 24);
});
test('自己做的船：兩層的側影都對得上、沒有懸空塊、砲管還在', async () => {
  const list = [{ kind: 'hull', p: HULL }, { kind: 'paint', p: [...box([0, 5.25, 0], [0.5, 1, 0.5]), ...box([0, 8.7, 0], [6, 6, 12]), ...box([0, 5.1, 30], [0.3, 0.6, 0.3])] }, { kind: 'metal', p: [...box([0, 6, -25], [5, 3, 6]), ...tube([0, 6.5, -36], 0.3, 18)] }]; const p = list.flatMap((s) => s.p); const L = await shrink(list, [900, 260], 100);
  for (const [i, max] of [[0, 900], [1, 260]]) { const q = L[i].soups.flatMap((s) => s.p); assert.ok(q.length / 9 <= max + 12, `${q.length / 9} 個三角形`); assert.ok(side(p, q) > 0.95, `第 ${i + 1} 層側影 ${side(p, q)}`); assert.equal(loose(q, 0.2), 0); assert.ok(L[i].soups.find((s) => s.kind === 'metal').p.some((x, k) => k % 3 === 2 && x < -44), '砲管不見了'); }
});
const model = async () => {
  const doc = new Document(); const buf = doc.createBuffer(); const scene = doc.createScene(); const px = Buffer.alloc(16 * 16 * 3); for (let i = 0; i < 256; i++) px.set(i % 16 < 8 ? [200, 30, 30] : [30, 30, 200], i * 3); const img = await sharp(px, { raw: { width: 16, height: 16, channels: 3 } }).png().toBuffer();
  const skin = doc.createMaterial('hull').setBaseColorTexture(doc.createTexture('t').setImage(new Uint8Array(img)).setMimeType('image/png')); const paint = doc.createMaterial('paint').setBaseColorFactor([0.2, 0.2, 0.2, 1]); const acc = (type, a) => doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buf);
  const prim = (p, m) => { const q = doc.createPrimitive().setMaterial(m).setAttribute('POSITION', acc('VEC3', p)); if (m === skin) q.setAttribute('TEXCOORD_1', acc('VEC2', p.flatMap((_, i) => (i % 3 ? [] : [Math.min(0.999, Math.max(0, p[i + 2] / 100 + 0.5)), 0.5])))); return q; };
  const L0 = doc.createNode('LOD0').setExtras({ placed: { gun: [[0, 5, 30, 0, 1]] } }); scene.addChild(L0); L0.addChild(doc.createNode('hull').setMesh(doc.createMesh('hull').addPrimitive(prim(HULL, skin)))); L0.addChild(doc.createNode('super').setMesh(doc.createMesh('super').addPrimitive(prim(box([0, 7, 0], [6, 6, 12]), paint)))); L0.addChild(doc.createNode('cut').setExtras({ piece: true }).setMesh(doc.createMesh('cut').addPrimitive(prim(box([0, 40, 0], [6, 6, 12]), paint))));
  scene.addChild(doc.createNode('part_gun').setMesh(doc.createMesh('gun').addPrimitive(prim(box([0, 1.5, 0], [4, 4, 6]), paint)))); for (const n of ['LOD1', 'LOD2']) scene.addChild(doc.createNode(n).setMesh(doc.createMesh(n).addPrimitive(prim(box([0, 0, 0], [1, 1, 1]), paint)))); return { doc, skin };
};
const prims = (doc, n) => find(doc, n).getMesh().listPrimitives();
test('匯入的船：舊的遠距層換掉，擺上去的砲算進來，切塊不算，貼圖座標沒糊', async () => {
  const { doc, skin } = await model(); const log = await remake(doc, [900, 300]); assert.deepEqual(log.map((l) => l.name), ['LOD1', 'LOD2']); for (const n of ['LOD1', 'LOD2']) { const b = bbox(triangles(find(doc, n))); assert.ok(b.size[2] > 99, `${n} 長 ${b.size[2]}`); assert.ok(b.hi[1] < 11, '切塊混進來了'); assert.ok(b.hi[1] > 9.5); assert.equal(prims(doc, n).reduce((t, p) => t + primTris(p), 0), log[n === 'LOD1' ? 0 : 1].tris); }
  const gun = Array.from(triangles(find(doc, 'LOD2'))); assert.ok(gun.some((y, i) => i % 3 === 1 && y > 8 && gun[i + 1] > 26.5 && gun[i + 1] < 33.5), '擺上去的砲不見了');
  const q = prims(doc, 'LOD2').find((p) => p.getMaterial() === skin); const [P, U] = [q.getAttribute('POSITION'), q.getAttribute('TEXCOORD_1')]; for (let i = 0; i < P.getCount(); i++) assert.ok(Math.abs(P.getElement(i, [])[2] / 100 + 0.5 - U.getElement(i, [])[0]) < 0.03, '貼圖座標跑掉了');
});
test('只留一種材質：貼圖的顏色照位置留下來', async () => {
  const { doc } = await model(); await remake(doc, [900, 300], { one: true }); const list = prims(doc, 'LOD2'); assert.ok(list.every((p) => p.getMaterial().getName() === 'paint' && !p.getMaterial().getBaseColorTexture())); const [red, blue] = [[], []];
  for (const p of list) { const c = p.getMaterial().getBaseColorFactor(); const P = p.getAttribute('POSITION'); for (let i = 0; i < P.getCount(); i++) (c[0] > c[2] * 3 ? red : c[2] > c[0] * 3 ? blue : []).push(P.getElement(i, [])[2]); } const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length; assert.ok(red.length && blue.length); assert.ok(mean(red) < -10 && mean(blue) > 10, `紅 ${mean(red)}、藍 ${mean(blue)}`); assert.ok(prims(doc, 'LOD1').some((p) => p.getMaterial().getName() === 'hull'));
});
test('同一份做兩次，結果一模一樣', async () => { const run = async () => { const { doc } = await model(); await remake(doc, [900, 300], { one: true }); return ['LOD1', 'LOD2'].map((n) => Array.from(triangles(find(doc, n))).join()).join('|'); }; assert.equal(await run(), await run()); });
test('修補清單的 far：真的大和做得出來；寫兩次、順序寫反會停下來', async (t) => {
  const far = (lods) => ({ do: 'far', lods, why: '測試' }); const { d, build } = await ship(t, [far([12000, 3000])]); const r = await build(); assert.ok(r.meta.tris.LOD1 <= 12012 && r.meta.tris.LOD1 > 9000, `${r.meta.tris.LOD1}`); assert.ok(r.meta.tris.LOD2 <= 3012 && r.meta.tris.LOD2 > 2000); assert.ok(r.log.some((l) => /LOD2 重做/.test(l)));
  const p = readJson(`${d}/patch.json`); const put = (steps) => writeJson(`${d}/patch.json`, { ...p, steps }); put([far([3000, 12000])]); await assert.rejects(build(), /由多到少/); put([far([900]), far([800])]); await assert.rejects(build(), /只能寫一次/); assert.ok(validate('patch', { ...p, steps: [{ do: 'far', why: 'x' }] }, 'x').some((x) => /lods/.test(x)));
});
test('截圖：每一層並排的那一張拍得出來，層和層不一樣', async (t) => { const s = await sand(t); const only = new Set(['_fake.fake-ship-a']); const g = await buildGallery(s.repo(), { out: s.out, only }); const [r] = await shoot(g.dir, `${s.dir}/shots`, { only, scale: 1, w: 240, h: 150 }); assert.equal(r.layers.length, 1); const m = await sharp(r.layers[0]).metadata(); assert.equal(m.width, 3 * 240 + 12); assert.ok(m.height >= 2 * 150 + 6); const row = (top) => sharp(r.layers[0]).extract({ left: 0, top, width: 732, height: 150 }).png().toBuffer(); assert.ok((await differ(await row(0), await row(m.height - 150))).frac > 0.0005, '每一層拍起來一樣，層沒有換到'); });
test('差分：母檔寫了 far，遠距層照差分改過的樣子做；差分自己寫就用自己的面數', async (t) => {
  const { s, d } = await ship(t, [{ do: 'far', lods: [12000, 3000], why: '測試' }]); const v = s.at('models/sea/big-late'); fs.mkdirSync(v, { recursive: true }); const spec = readJson(`${d}/spec.json`); writeJson(`${v}/spec.json`, { ...spec, id: 'big-late', extends: 'big' }); fs.copyFileSync(`${d}/refs.json`, `${v}/refs.json`);
  const make = async (steps) => { writeJson(`${v}/variant.json`, { steps }); const R = s.repo(); return buildAny(R, R.models.get('_fake.big-late'), { out: s.out }); }; const drop = { do: 'drop', node: 'S2', why: '拿掉後副砲', expect: state(await open(`${d}/source.glb`), 'S2') };
  const over = async (r) => { const p = triangles(find(await read(fs.readFileSync(path.join(s.out, 'assets', r.index.layers.far.file))), 'LOD1')); const [lo, hi] = drop.expect.box; let n = 0; for (let i = 0; i < p.length; i += 3) if (p[i + 1] > (lo[1] + hi[1]) / 2 && p[i + 1] < hi[1] + 0.5 && p[i + 2] > lo[2] + 1 && p[i + 2] < hi[2] - 1 && Math.abs(p[i]) < hi[0]) n++; return n; };
  const R0 = s.repo(); const mother = await over(await buildAny(R0, R0.models.get('_fake.big'), { out: s.out })); const a = await make([drop]); const less = await over(a); assert.ok(mother > 30 && less < mother * 0.3, `母檔 ${mother}、差分 ${less}`); assert.ok(a.meta.tris.LOD1 > 9000 && a.meta.tris.LOD1 <= 12012, `${a.meta.tris.LOD1}`); const b = await make([drop, { do: 'far', lods: [6000, 1500], why: '測試' }]); assert.ok(b.meta.tris.LOD1 <= 6012 && b.meta.tris.LOD2 <= 1512, JSON.stringify(b.meta.tris));
});
