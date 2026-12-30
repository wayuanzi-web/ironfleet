// 殘骸跟著平常版修：wreckSteps、move 的 pick、修補程式的 wreck。不寫就和原檔一模一樣
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { now, ship } from './helper.mjs';
import { open, program } from './close-helper.mjs';
import { accept } from '../../models/import-classic.mjs';
import { state } from '../../models/lib/classic.mjs';
import { bbox, find, nodes, triangles } from '../../models/lib/doc.mjs';
import { validate } from '../../models/lib/format.mjs';
import { lumpsOf } from '../../models/lib/lumps.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';

const E = '_fake.big'; const HULL = 'wreck_D_hull'; const AFT = [0, 0, 9];
const PROPS = [1, -1].map((s) => ({ x: s > 0 ? [7.8, 13.8] : [-13.8, -7.8], y: [-10.3, -4.9], z: [98.3, 100.9] })); // 大和外側的兩具螺旋槳
const shift = (more = {}) => ({ do: 'move', node: HULL, pick: PROPS, by: AFT, why: '和平常版一樣往後移 9 公尺', ...more });
const patch = (x, fn) => { const v = readJson(`${x.d}/patch.json`); fn(v); writeJson(`${x.d}/patch.json`, v); };
const wreck = async (t, steps = []) => { const x = await ship(t, steps); fs.copyFileSync(now('yamato_wreck'), `${x.d}/source-wreck.glb`); x.accept = () => accept(x.s.repo(), x.s.repo().models.get(E)); return x; };
const table = (d, skip) => Object.fromEntries([...nodes(d)].filter(({ name }) => name && name !== skip).map(({ name }) => [name, state(d, name)]));
const props = (d) => lumpsOf(find(d, HULL)).filter((l) => l.hi[1] < -4.8 && l.lo[2] > 97 && l.hi[2] < 111 && Math.abs(l.lo[0] + l.hi[0]) / 2 > 9 && l.hi[2] - l.lo[2] < 3);

test('大和殘骸：兩具外側螺旋槳往後移 9 公尺，三角形、節點、片數與其他東西都沒動；平常版逐位元不變', async (t) => {
  const x = await wreck(t); const a = await x.build(); const was = await open(x.s, a.index.layers.wreck);
  patch(x, (v) => { v.wreckSteps = [shift()]; }); await assert.rejects(x.build(), /wreckSteps 第 1 步.*沒寫 expect/s); assert.deepEqual(await x.accept(), [`wreckSteps 第 1 步 move ${HULL}`]); assert.deepEqual(await x.accept(), []);
  const b = await x.build(); const is = await open(x.s, b.index.layers.wreck); assert.equal(b.index.layers.near.file, a.index.layers.near.file); assert.equal(b.index.layers.far.file, a.index.layers.far.file); assert.notEqual(b.index.layers.wreck.file, a.index.layers.wreck.file);
  assert.deepEqual(table(is, HULL), table(was, HULL), '別的節點都沒動'); assert.equal(find(is, HULL).getMesh().listPrimitives().length, find(was, HULL).getMesh().listPrimitives().length); const [p, q] = [was, is].map((d) => props(d)); assert.ok(p.length >= 2); assert.equal(q.length, p.length);
  const mid = (l) => bbox(l.flatMap((o) => o.p)); const [m, n] = [mid(p), mid(q)]; for (const k of [0, 1, 2]) for (const e of ['lo', 'hi']) assert.ok(Math.abs(n[e][k] - m[e][k] - AFT[k]) < 0.02, `${e}${k}：${m[e][k]} → ${n[e][k]}`);
  const rest = (d) => { const own = new Set(props(d).flatMap((l) => l.tris.map(String))); return lumpsOf(find(d, HULL)).filter((l) => !own.has(String(l.tris[0]))).map((l) => [l.tris.length, l.lo.map((v) => v.toFixed(2)), l.hi.map((v) => v.toFixed(2))].join()).sort(); }; assert.deepEqual(rest(is), rest(was), '船尾其他的塊都在原地');
});
test('殘骸也能切、搬、拿掉、改名；寫了接點或換砲就停，沒有殘骸檔也停', async (t) => {
  const x = await wreck(t); const cut = { do: 'split', node: HULL, by: 'lump', into: { blade: PROPS }, why: '挑出來' };
  patch(x, (v) => { v.wreckSteps = [cut, { do: 'drop', node: 'blade', why: '掉了' }]; }); await x.accept(); const { index } = await x.build(); const d = await open(x.s, index.layers.wreck); assert.equal(find(d, 'blade'), null); assert.equal(props(d).length, 0);
  patch(x, (v) => { v.wreckSteps = [{ do: 'joint', node: 'T1', axis: [0, 1, 0], min: -1, max: 1, why: 'x' }]; }); await assert.rejects(x.build(), /wreckSteps 不能寫 joint：殘骸沒有接點/);
  patch(x, (v) => { v.wreckSteps = [shift({ expect: { tris: 1 } })]; }); await assert.rejects(x.build(), /wreckSteps 第 1 步.*差超過 2%/s); fs.rmSync(`${x.d}/source-wreck.glb`); await assert.rejects(x.build(), /沒有殘骸檔（source-wreck\.glb）/);
});
test('平常版搬過零件、殘骸沒交代：提醒一句；寫了 wreckSteps（空的也算）就不提醒', async (t) => {
  const { buildClassic } = await import('../../models/lib/classic.mjs'); const x = await wreck(t, [{ do: 'move', node: 'fine', by: [0, 0, 0.5], why: 'x' }]); await x.accept(); const warn = async () => { const R = x.s.repo(); return (await buildClassic(R, R.models.get(E), { quick: true, noFar: true })).warn.join('\n'); };
  assert.match(await warn(), /殘骸沒有跟著搬/); patch(x, (v) => { v.wreckSteps = []; }); assert.doesNotMatch(await warn(), /殘骸/);
});
test('修補程式的 wreck：在 wreckSteps 之後跑，拿得到搬好的零件；近景與平常版不會拿到它加的東西', async (t) => {
  const x = await wreck(t); program(x.s, `export function wreck(d, { find, state }) { globalThis.wreckAt = state(d, '${HULL}').tris; cube(d, find(d, 'wreck_D'), [10.8, -7.6, 104], 'shaft'); }`); patch(x, (v) => { v.wreckSteps = [shift()]; }); await x.accept();
  const { index } = await x.build(); const d = await open(x.s, index.layers.wreck); assert.ok(find(d, 'shaft')); assert.ok(globalThis.wreckAt > 1000); assert.equal(props(d).length > 0, true); assert.equal(find(await open(x.s, index.layers.near), 'shaft'), null);
});
test('move 的 pick：平常版也能用，只搬挑到的；一塊都沒挑到、格式寫錯都停', async (t) => {
  const x = await wreck(t); const d0 = await open(x.s, (await x.build()).index.layers.near); const L = lumpsOf(find(d0, 'fine')).at(-1); const box = Object.fromEntries(['x', 'y', 'z'].map((a, k) => [a, [L.lo[k] - 0.02, L.hi[k] + 0.02]]));
  patch(x, (v) => { v.steps = [{ do: 'move', node: 'fine', pick: [box], by: [0, 1, 0], why: 'x' }]; }); await x.accept(); const d1 = await open(x.s, (await x.build()).index.layers.near); assert.equal(triangles(find(d1, 'fine')).length, triangles(find(d0, 'fine')).length);
  patch(x, (v) => { v.steps[0].pick = [{ x: [500, 501] }]; }); await assert.rejects(x.build(), /一塊都沒挑到/); patch(x, (v) => { v.steps[0].pick = []; }); await assert.rejects(x.build(), /要寫方塊清單/); const bad = (pick) => validate('patch', { schema: 1, from: { file: 'x', commit: 'x' }, type: 'ship', steps: [], wreckSteps: [{ do: 'move', node: HULL, by: AFT, why: 'x', pick }] }, 'patch.json').join('\n'); assert.equal(bad(PROPS), ''); assert.match(bad('hull'), /wreckSteps 第 1 步（move）/);
});
