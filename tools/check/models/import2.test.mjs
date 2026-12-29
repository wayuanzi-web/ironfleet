// 匯入器「1-4 補」的五件：整塊挑、換砲後高度自動對齊、--accept 遇到 include 與修補程式、停在地面的高度、會滑動的零件。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sand, ship } from './helper.mjs';
import { classicFile } from './classic/fetch.mjs';
import { accept } from '../../models/import-classic.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { buildClassic, state } from '../../models/lib/classic.mjs';
import { classify } from '../../models/lib/classify.mjs';
import { extra, find, triangles } from '../../models/lib/doc.mjs';
import { validate } from '../../models/lib/format.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { camera, differ } from '../../models/lib/gallery/shots.mjs';
import { makeHull } from '../../models/lib/hull.mjs';
import { lumpsOf } from '../../models/lib/lumps.mjs';
import { mountsOf } from '../../models/lib/mounts.mjs';
import { read } from '../../models/lib/process.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
const patch = (n) => readJson(new URL(`./classic/${n}.patch.json`, import.meta.url).pathname); const Z0 = () => classicFile('b9f92d4', 'assets/a6m5.glb');
const DD = { file: 'kagero', flags: { vertexPaint: true, bakedParts: true, bakedMounts: true, noHull: true } }; const put = (d, steps) => writeJson(`${d}/patch.json`, { ...readJson(`${d}/patch.json`), steps }); const near = (s, r) => read(fs.readFileSync(path.join(s.out, 'assets', r.index.layers.near.file)));
// 陽炎艦首主砲：砲管、砲口套、帆布在前半，砲塔在後半；兩台絞盤就在砲管下面，不可以挑進來
const T1 = [{ x: [-1.95, 1.95], y: [7.6, 12], z: [-49.2, -38.1] }, { x: [-1.95, 1.95], y: [7, 12], z: [-43.2, -38.1] }]; const AA5 = [{ x: [-1.3, 1.3], y: [8.8, 10.2], z: [-34.8, -30.2] }]; const lump = (into, why = '整塊挑') => ({ do: 'split', node: 'LOD0_m', by: 'lump', into, why });

test('整塊挑：陽炎主砲一個三角形都不多，絞盤留在原地；會轉、有砲口、舊砲座拿掉，其餘砲座代號不變', async (t) => {
  const { s, d, build } = await ship(t, [], DD); const whole = (await build()).meta.tris.LOD0; put(d, [lump({ T1 }), { do: 'joint', node: 'T1', at: [0, 7.02, -40.5], axis: [0, 1, 0], min: -2.6, max: 2.6, rate: 0.1, why: '會轉' }, { do: 'anchors', muzzles: { T1_0: { at: [-0.5, 0.95, -8.5], joint: 'T1' }, T1_1: { at: [0.5, 0.95, -8.5], joint: 'T1' } }, why: '砲口' }, { do: 'unmount', ids: ['ha1'], why: '主砲自己會轉了' }]); const R = s.repo(); await accept(R, R.models.get('_fake.big')); const r = await build(); assert.deepEqual(r.rules.bad, []);
  assert.equal(r.meta.tris.LOD0, whole, '三角形總數不變'); const g = await near(s, r); const cut = state(g, 'T1'); assert.equal(cut.tris, 76 * 2 + 44 * 2 + 28 + 12 * 5); assert.ok(cut.box[0][2] > -49.01 && cut.box[1][2] < -38.19, '砲管到砲塔後緣');
  const winch = (n) => lumpsOf(find(g, n)).filter((l) => l.tris.length === 28 && l.lo[2] > -48.2 && l.hi[2] < -46.8 && Math.abs(l.lo[0]) < 1.3 && l.lo[1] > 6.9); assert.equal(winch('LOD0_m').length, 2, '兩台絞盤還在船身那一片'); assert.equal(winch('T1_m').length, 0);
  const hull = makeHull(g, { schema: 1, zones: [] }, { ref: 'x', type: 'air' }); assert.deepEqual(hull.mounts.map((m) => m.id), ['aa1', 'aa2', 'aa3', 'aa4', 'aa5', 'ha2']); assert.equal(hull.muzzles.T1_0.joint, 'T1'); assert.deepEqual(hull.muzzles.T1_0.at, [-0.5, 7.97, -49]); assert.deepEqual(hull.joints.T1.at, [0, 7.02, -40.5]);
});
test('整塊挑寫錯：沒挑到、同一塊挑兩次、方塊寫反、多寫 keep、拿掉沒有的砲座，都停下來講清楚', async (t) => {
  const { d, build } = await ship(t, [], DD); const tris = { tris: 21204 }; for (const [step, want] of [[lump({ T1: [{ y: [7.6, 7.7], z: [-49, -48] }] }), /T1 一塊都沒挑到：整塊都在方塊裡才算。用 look <檔> --lumps LOD0_m/], [lump({ T1, T2: T1 }), /T1 和 T2 挑到同一塊/], [lump({ T1: [{ x: [2, -2] }] }), /要寫方塊清單/], [lump({ T1: {} }), /要寫方塊清單/], [{ ...lump({ T1 }), keep: 'rest' }, /整塊挑不用寫 keep/], [{ do: 'unmount', ids: ['ha9'], why: 'x' }, /沒有砲座 ha9；現有的是 aa1、aa2/]]) { put(d, [step.do === 'split' ? { ...step, expect: tris } : step]); await assert.rejects(build(), want); }
});
test('換零件庫的砲，高度自動坐在甲板上：陽炎不再浮起來，大和 66 座都在甲板上，近景和平常版同一個高度', async (t) => {
  const a = await ship(t, [], DD); put(a.d, [lump({ old: AA5 }), { do: 'part', part: 'fake-gun', mounts: [{ id: 'aa5' }], nodes: ['old'], why: '換成零件庫那一份' }]); const R = a.s.repo(); await accept(R, R.models.get('_fake.big')); const r = await a.build(); assert.deepEqual(r.meta.joints['mount:aa5'].at, [0, 8.82, -31.6], '原檔記的是 9.22（耳軸），砲座的頂在 8.82');
  const swap = ['aa25', 'aa25s', 'aa25t', 'ha127', 'ha127o'].map((x) => ({ do: 'part', part: 'fake-gun', swap: x, why: '全換' })); const b = await ship(t, swap, { close: true }); const q = await b.build(); const G = await near(b.s, q); const list = mountsOf(find(G, 'LOD0').getExtras()); assert.equal(list.length, 66); const t0 = Array.from(triangles(find(G, 'LOD0')));
  const gap = (at) => { let best = Infinity; for (let i = 0; i < t0.length; i += 9) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = t0.slice(i, i + 9); const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-9) continue; const u = ((bz - cz) * (at[0] - cx) + (cx - bx) * (at[2] - cz)) / det; const v = ((cz - az) * (at[0] - cx) + (ax - cx) * (at[2] - cz)) / det; if (u < 0 || v < 0 || u + v > 1) continue; best = Math.min(best, Math.abs(u * ay + v * by + (1 - u - v) * cy - at[1])); } return best; }; for (const m of list) assert.ok(gap(m.at) < 0.07, `${m.id} 離甲板 ${gap(m.at)}`);
  const c = q.index.layers.close[0]; const C = extra(find(await read(fs.readFileSync(path.join(b.s.out, 'assets', c.file))), 'CLOSE'), 'mounts'); assert.deepEqual(C.map((m) => [m.id, m.at]), list.map((m) => [m.id, m.at]));
});
test('換砲高度對不上就停：底下沒有甲板、找不到舊砲、零件原點不在座底；自己寫了 at 就照寫的', async (t) => {
  const { s, d, build } = await ship(t); const far = (more = {}) => put(d, [{ do: 'extras', node: 'LOD0', set: { mounts: { aa: [[0, 40, 0, 0]], ha: [] } }, expect: state0, why: 'x' }, { do: 'part', part: 'fake-gun', mounts: [{ id: 'aa1', ...more }], why: 'x' }]); const { doc } = await buildClassic(s.repo(), s.repo().models.get('_fake.big'), { quick: true }); const state0 = state(doc, 'LOD0');
  far(); await assert.rejects(build(), /換砲後高度對不上：aa1：舊砲從 39\.1 到 40，(那裡沒有甲板|最近的甲板在 .*差超過 0\.5 公尺)。看圖確認後，在 mounts 裡替它寫 at/); far({ at: [0, 40, 0] }); assert.deepEqual((await build()).meta.joints['mount:aa1'].at, [0, 40, 0]);
  put(d, [{ do: 'part', part: 'fake-gun', mounts: [{ id: 'aa1' }], why: 'x' }]); s.edit('models/parts/fake-gun/params.json', (p) => { p.shapes[0].from[1] = 0.3; p.shapes[0].to[1] = 1; }); await assert.rejects(build(), /aa1：零件最低的地方比自己的原點高 0\.3 公尺，原點不在座底/);
  const k = await ship(t, [], DD); put(k.d, [{ ...lump({ old: [{ x: [-1.3, 1.3], y: [7.6, 12], z: [-49.2, -42] }] }), expect: { tris: 21204 } }, { do: 'part', part: 'fake-gun', mounts: [{ id: 'aa1' }], nodes: ['old'], why: '拿掉的不是它', expect: { tris: 240 } }]); await assert.rejects(k.build(), /aa1：找不到它的舊砲，量不出原來的座底/);
});
test('--accept：有 include 步驟、有修補程式的都量得完；修補程式只在全部步驟套完後跑', async (t) => {
  const s = await sand(t); const make = (id, type, file, steps) => { const d = s.at(`models/air/${id}`); fs.mkdirSync(d, { recursive: true }); writeJson(`${d}/spec.json`, { id, schema: 1, level: 3, origin: 'classic', template: null, flags: {} }); writeJson(`${d}/refs.json`, { source: { author: 'x', license: '自己做的', classic: { file: 'x', commit: '0'.repeat(40) } } }); writeJson(`${d}/patch.json`, { schema: 1, from: { file: 'x', commit: 'b9f92d4' }, type, steps }); fs.copyFileSync(file, `${d}/source.glb`); return d; };
  make('lender', 'air', Z0(), patch('zero').steps); const d = make('borrower', 'ship', classicFile('00fc1f2', 'assets/yamato.glb'), [{ do: 'include', model: 'lender', nodes: ['gearT'], under: 'LOD0', why: '借' }, { do: 'rename', node: 'gearT', to: 'gearX', why: '改借來的' }]); const prog = path.join(s.dir, 'tools/models/patches'); fs.mkdirSync(prog, { recursive: true }); fs.writeFileSync(path.join(prog, 'borrower.mjs'), "export default (d, { find }) => { const n = find(d, 'gearX'); if (!n) throw new Error('太早跑了'); n.setName('gearT'); };\n");
  const R = s.repo(); const e = R.models.get('_fake.borrower'); assert.deepEqual(await accept(R, e), ['第 2 步 rename gearT']); const p = readJson(`${d}/patch.json`); assert.equal(p.steps[0].expect, undefined); assert.ok(p.steps[1].expect.tris > 0); const r = await buildAny(s.repo(), s.repo().models.get('_fake.borrower'), { out: s.out }); assert.ok(r.meta.joints.gearT, '修補程式最後有跑');
});
test('停在地面的高度：patch.json 寫了就進 meta.json，沒寫是 0', async (t) => {
  const { d, build } = await ship(t); assert.equal((await build()).meta.groundY, 0); writeJson(`${d}/patch.json`, { ...readJson(`${d}/patch.json`), groundY: 2.1 }); assert.equal((await build()).meta.groundY, 2.1); assert.match(validate('patch', { ...readJson(`${d}/patch.json`), groundY: '2' }).join(), /groundY 要是數字/);
});
test('會滑動的零件：零戰座艙罩往後滑，單位是公尺；沒寫方向、大小寫反會停', async () => {
  const p = patch('zero'); const step = p.steps.find((x) => x.node === 'canopy'); const run = (more) => { Object.assign(step, { min: 0, max: 0.9, rate: 0.6, slide: true, axis: [0, 0, 2] }, more); return buildClassic({ root: '/none', json: () => null }, { ref: 'zero', id: 'zero', dir: '/none', spec: {} }, { patch: p, files: { source: Z0() }, quick: true }); };
  const b = await run(); const plain = await buildClassic({ root: '/none', json: () => null }, { ref: 'zero', id: 'zero', dir: '/none', spec: {} }, { patch: patch('zero'), files: { source: Z0() }, quick: true }); assert.deepEqual(state(b.doc, 'canopy').box, state(plain.doc, 'canopy').box, '收著的時候在原位'); const j = makeHull(b.doc, { schema: 1, zones: patch('zero').steps[0].zones.map((z) => ({ zone: z.zone, kind: 'hull', hp: 1 })) }, { ref: 'x', type: 'air' }).joints; assert.deepEqual([j.canopy.axis, j.canopy.min, j.canopy.max, j.canopy.rate, j.canopy.slide], [[0, 0, 1], 0, 0.9, 0.6, true]); assert.ok(Object.entries(j).every(([n, x]) => n === 'canopy' || !('slide' in x)), '其他照舊');
  await assert.rejects(run({ axis: undefined, min: 1 }), /會滑動的要寫 axis/); await assert.rejects(run({ min: 1, max: 0 }), /min 比 max 小/);
});
test('會滑動的零件：自己做的也能用，展示頁真的往那個方向移；滑動改成轉動是約定變更', async (t) => {
  const s = await sand(t); const file = 'models/sea/fake-ship-a/params.json'; s.edit(file, (p) => { p.joints.push({ id: 'canopy', at: [0, 14, 0], axis: [0, 0, 3], min: 0, max: 20, rate: 1, slide: true, shapes: [{ shape: 'cylinder', mat: 'paint', lib: 'steel-hull', from: [0, 0, -2], to: [0, 0, 2], r: 3, seg: 24 }] }); }); const make = async () => { const R = s.repo(); return buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); }; const r = await make(); const j = r.meta.joints.canopy; assert.deepEqual([j.slide, j.axis, j.min, j.max], [true, [0, 0, 1], 0, 20]);
  const g = await buildGallery(s.repo(), { out: s.out }); const c = await camera(g.dir, { w: 480, h: 300, scale: 1 }); t.after(() => c.close()); const at = (turn) => c.shot({ ref: '_fake.fake-ship-a', az: 90, joint: 'canopy', turn }); const [a, b] = [await at(0), await at(1)]; assert.equal((await differ(a.png, (await c.shot({ ref: '_fake.fake-ship-a', az: 90 })).png)).frac, 0, '0 的時候在原位'); const moved = (await differ(a.png, b.png)).frac; assert.ok(moved > 0.008, `只在原地轉的話，最多只會變圓筒自己那一塊（約 0.007）：${moved}`); assert.equal((await differ(a.png, (await at(0)).png)).frac, 0, '滑回來');
  s.edit(file, (p) => { delete p.joints.at(-1).slide; p.joints.at(-1).axis = [0, 0, 1]; }); const back = await make(); const k = classify({ meta: r.meta }, { meta: back.meta }); assert.ok(k.items.some((x) => x.kind === 'contract' && /canopy 的 slide/.test(x.text)), JSON.stringify(k.items));
});
