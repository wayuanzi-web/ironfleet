// 經典版匯入器：大和、零戰各兩個歷史版本重跑，修補都在、該報錯的有報錯；大和現行版建置前後清單相同。
// 會從經典版的公開 repo 抓檔（只讀）。有設 CLASSIC_DIR 就用那一份。
import assert from 'node:assert/strict';
import test from 'node:test';
import { classicFile } from './classic/fetch.mjs';
import { buildClassic, expect, open, state } from '../../models/lib/classic.mjs';
import { finish, read, tidy } from '../../models/lib/process.mjs';
import { compareInventory, extra, find, inventory, nodes, triangles, bbox } from '../../models/lib/doc.mjs';
import { NAMES, kindOf } from '../../models/lib/names.mjs';
import { openEdges, volume } from '../../models/lib/geom.mjs';
import { fromClassic, toClassic } from '../../models/lib/sink.mjs';
import { validate } from '../../models/lib/format.mjs';
import { readJson } from '../../models/lib/util.mjs';
const patch = (n) => readJson(new URL(`./classic/${n}.patch.json`, import.meta.url).pathname); const E = (id) => ({ ref: id, id, dir: '/none', spec: {} }); const none = { root: '/none', json: () => null }; const run = (id, p, file, more = {}) => buildClassic(none, E(id), { patch: p, files: { source: file }, ...more });
const Y0 = () => classicFile('00fc1f2', 'assets/yamato.glb'); const Y1 = () => classicFile('a2a4e7d', 'assets/yamato.glb'); const Z0 = () => classicFile('b9f92d4', 'assets/a6m5.glb'); const Z1 = () => classicFile('79e59fa', 'assets/a6m5.glb');
// 新版確認過之後，把每一步的 expect 換成新版量到的
async function accept(p, file) { const d = await open(file); const q = structuredClone(p); for (const s of q.steps) if (s.expect) s.expect = s.expect.tris !== undefined ? state(d, s.node || s.on[0]) : Object.fromEntries(Object.keys(s.expect).map((n) => [n, state(d, n)])); return q; }
const anchors = (d) => [...nodes(d)].map((n) => n.name).filter((n) => /^(zone|fire|smoke|blast|eye|cut|station)_/.test(n)).sort(); const errors = async (f) => { try { await f(); } catch (e) { return e.errors || [e.message]; } return []; };

test('大和 00fc1f2：修補全部套得上', async () => { const b = await run('yamato', patch('yamato'), Y0()); assert.equal(anchors(b.doc).length, 19); assert.equal(find(b.doc, 'hull').getMesh().listPrimitives().length, 1); assert.equal(find(b.doc, 'super').getMesh().listPrimitives().length, 2); assert.equal(b.log.length, 7); });
test('大和 00fc1f2 → a2a4e7d：動過的七處都報錯，沒動的副砲不報', async () => {
  const e = await errors(async () => run('yamato', patch('yamato'), Y1())); const t = e.join('\n'); for (const w of [/hull 的三角形 38754 → 39934/, /T1 的位置或外框差 2\.3/, /T2 的位置/, /T3 的位置或外框差 0\.5/, /S1 的位置或外框差 0\.6/]) assert.match(t, w); assert.doesNotMatch(t, /S2/); assert.equal(e.length, 8);
  const b = await run('yamato', await accept(patch('yamato'), Y1()), Y1()); assert.deepEqual(anchors(b.doc), anchors((await run('yamato', patch('yamato'), Y0())).doc)); assert.equal(find(b.doc, 'T3').getExtras().max, 2.6); // 確認過、換上新的數字之後，修補一條不少
});
test('零戰 b9f92d4：切五塊、每塊封口、體積加起來不變', async () => { const b = await run('zero', patch('zero'), Z0(), { quick: true }); pieces(b.doc); });
test('零戰 b9f92d4 → 79e59fa：七處都報錯；確認後修補一條不少，切塊照樣封得起來', async () => {
  const e = await errors(() => run('zero', patch('zero'), Z1(), { quick: true })); assert.equal(e.length, 7 + 1); for (const n of ['airframe', 'prop', 'gearML', 'gearMR', 'gearT', 'canopy', 'cockpit']) assert.match(e.join('\n'), new RegExp(n)); const b = await run('zero', await accept(patch('zero'), Z1()), Z1(), { quick: true }); pieces(b.doc); assert.deepEqual(anchors(b.doc), anchors((await run('zero', patch('zero'), Z0(), { quick: true })).doc)); assert.ok(find(b.doc, 'ailL').getExtras().axis);
});
function pieces(d) { const v = (n) => volume(triangles(find(d, n))); const whole = v('intact'); const sum = ['body', 'wingL', 'wingR', 'tail', 'nose'].reduce((t, n) => t + v(n), 0); assert.ok(Math.abs(sum - whole) < 0.005 * whole, `${sum} ${whole}`); assert.ok(openEdges(triangles(find(d, 'tail')), 2e-3) === 0); const b = bbox(triangles(find(d, 'intact'))); const lo = [9, 9, 9]; const hi = [-9, -9, -9]; for (const n of ['body', 'wingL', 'wingR', 'tail', 'nose']) { const c = bbox(triangles(find(d, n))); c.lo.forEach((x, i) => { lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], c.hi[i]); }); } assert.ok([...lo.map((x, i) => x - b.lo[i]), ...hi.map((x, i) => x - b.hi[i])].every((x) => Math.abs(x) < 0.001), '切開後外形變了'); }

test('零戰建成品：會轉的東西壓縮之後轉軸不跑掉，網格掛在下一層', async () => { const b = await run('zero', patch('zero'), Z0()); await tidy(b.doc); const out = await finish(b.doc, {}); const d = await read(out.files.get(out.index.layers.near.file)); const want = inventory(b.doc).joints; const got = inventory(d).joints; for (const n of ['prop', 'canopy', 'gearML', 'gearMR', 'gearT']) { assert.ok(!find(d, n).getMesh() && find(d, `${n}_m`).getMesh(), n); got[n].at.forEach((x, i) => assert.ok(Math.abs(x - want[n].at[i]) < 0.002, `${n} 的轉軸跑掉了`)); } });
test('大和現行版：建置前後的節點、掛點、可動零件、附加資料清單完全一致', async () => {
  const { sha } = readJson(new URL('../../build/classic.json', import.meta.url).pathname); const f = classicFile(sha, 'assets/yamato.glb'); const raw = inventory(await open(f)); const b = await run('yamato', { schema: 1, from: { file: 'x', commit: sha }, type: 'ship', steps: [] }, f); await tidy(b.doc); const out = await finish(b.doc, { big: true });
  const now = inventory(await read(out.files.get(out.index.layers.near.file))); const far = inventory(await read(out.files.get(out.index.layers.far.file))); const all = { ...now.nodes, ...far.nodes }; const to = (n) => NAMES.classicNodes[n] || (/^[TS]\d+(g\d)?m$/.test(n) ? `${n.slice(0, -1)}_m` : n);
  for (const [n, e] of Object.entries(raw.nodes)) { const g = all[to(n)]; assert.ok(g, `少了 ${n}`); assert.equal(g.parent, e.parent && to(e.parent), n); assert.equal(g.tris, e.tris, n); if (e.lo) [...e.lo, ...e.hi].forEach((x, i) => assert.ok(Math.abs(x - [...g.lo, ...g.hi][i]) <= 0.01, `${n} 外框差超過 1 公分`)); }
  const extraNodes = Object.keys(all).filter((n) => !Object.keys(raw.nodes).map(to).includes(n)); assert.ok(extraNodes.every((n) => /^muzzle_/.test(n)), `多出 ${extraNodes}`); assert.equal(extraNodes.length, 15);
  for (const [n, x] of Object.entries(raw.extras)) { const g = (now.extras[to(n)] || far.extras[to(n)]); for (const [k, v] of Object.entries(x)) assert.deepEqual(g[k], v, `${n} 的附加資料 ${k}`); } for (const [n, j] of Object.entries(raw.joints)) { assert.equal(now.joints[to(n)].parent, j.parent); j.at.forEach((x, i) => assert.ok(Math.abs(x - now.joints[to(n)].at[i]) < 0.002, `${n} 的轉軸`)); }
  assert.equal(Object.keys(raw.joints).length, 20); assert.deepEqual(now.materials, ['canvas', 'deck', 'glass', 'hull', 'metal', 'paint']); assert.equal(compareInventory(raw, raw).length, 0); assert.ok(extra(find(b.doc, 'LOD0'), 'layout').main.length === 3);
});
test('沒寫 expect 的修補不放行；找不到節點要報錯', async () => { const p = patch('yamato'); delete p.steps[1].expect; p.steps[2].node = 'T9'; const e = (await errors(() => run('yamato', p, Y0()))).join('\n'); assert.match(e, /沒寫 expect/); assert.match(e, /找不到節點 T9/); });
test('沒有對照的材質、不認得的節點都要報錯', async () => { const p = patch('zero'); p.steps.push({ do: 'rename', node: 'cockpit', to: 'mystery', why: 'x', expect: p.steps.find((s) => s.node === 'cockpit').expect }); assert.match((await errors(() => run('zero', p, Z0(), { quick: true }))).join(), /不認得的節點[^]*mystery/); assert.equal(kindOf('mystery'), null); });
test('經典版五份沉沒艦型檔轉進新格式再轉回去，一個欄位都沒掉', () => {
  const { sha } = readJson(new URL('../../build/classic.json', import.meta.url).pathname); const all = { cv: readJson(classicFile(sha, 'tools/phys/shokaku.json')), dd: readJson(classicFile(sha, 'tools/phys/kagero.json')), ...readJson(classicFile(sha, 'tools/phys/ships.json')) }; assert.equal(Object.keys(all).length, 6);
  for (const [k, D] of Object.entries(all)) { const want = Object.fromEntries(Object.entries(D).map(([a, v]) => [a, typeof v === 'string' && /^[[{]/.test(v) ? JSON.parse(v) : v])); const s = fromClassic(D, { clockScale: 30, counterFloodMaxM3: 2500, innerBreach: 0.2 }); assert.deepEqual(validate('sinkSrc', s, k), []); const back = toClassic(s); for (const q of Object.keys(want)) assert.deepEqual(back[q], want[q], `${k}.${q}`); }
});
