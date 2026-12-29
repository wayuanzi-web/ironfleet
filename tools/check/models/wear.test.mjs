// 破口樣板與會掉的零件：自己做的船、匯入的船（含近景）、匯入的飛機都用同一種寫法；寫錯會說是哪一格；沒寫的模型產物不變。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ROOT, sand, ship } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { differ, shoot } from '../../models/lib/gallery/shots.mjs';
import { classify } from '../../models/lib/classify.mjs';
import { find, primTris, triangles } from '../../models/lib/doc.mjs';
import { validate } from '../../models/lib/format.mjs';
import { dropping } from '../../models/lib/inspect/checks.mjs';
import { needs } from '../../models/lib/inspect/levels.mjs';
import { read } from '../../models/lib/process.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { closest } from '../../models/lib/wear.mjs';
const SHIP = 'models/sea/fake-ship-a/params.json'; const REF = '_fake.fake-ship-a'; const make = async (s, ref = REF) => { const R = s.repo(); return buildAny(R, R.models.get(ref), { out: s.out, force: true }); };
const BREACH = { bow_side: { zone: 'bow', at: [5, 1.5, -26], size: [2, 1.5] }, deck_mid: { zone: 'mid', at: [3, 'deck+0.5', 8], size: [1.5, 1.5], look: 'peel', when: 0.35 }, turret: { zone: 'turret-1', at: [0, 'deck+1.5', -30], dir: [0, 0, -1], size: [0.4, 0.4], deepM: 1 } };
const DROP = { mast: { zone: 'bridge', pick: [{ x: [-1, 1], y: [9.5, 19], z: [-8, -5] }], when: 0.7, pivot: [0, 10.4, -7.2], fall: [1, 0, 0], kg: 900 }, gun_1: { zone: 'mid', mounts: ['gun-1'] }, locker: { zone: 'bow', items: ['locker-1'], floats: true }, turret: { zone: 'turret-1', nodes: ['T1'] } };
const wear = (s, B = BREACH, D = DROP) => s.edit(SHIP, (p) => ({ ...p, ...(B && { breaches: B }), ...(D && { drops: D }) }));
const near = (r) => read(r.files.get(r.index.layers.near.file)); const all = (d) => [...d.getRoot().listScenes()[0].listChildren()].reduce((t, n) => t + triangles(n).length / 9, 0);

test('格式：代號、來源、支點要寫齊，錯的一格一格說出來', () => {
  const base = readJson(path.join(ROOT, 'tools/check/models/fixtures/packs/_fake', SHIP)); const say = (x) => validate('params', { ...base, ...x }).join('；'); assert.equal(say({ breaches: BREACH, drops: DROP }), '');
  for (const [x, why] of [[{ breaches: { 'Bow-1': BREACH.bow_side } }, /只准小寫/], [{ breaches: { a: { ...BREACH.bow_side, size: [2] } } }, /寬, 高/], [{ breaches: { a: { ...BREACH.bow_side, look: 'big' } } }, /hole、tear、peel、bullets/], [{ breaches: { a: { ...BREACH.bow_side, when: 0 } } }, /大於 0/], [{ drops: { a: { zone: 'mid' } } }, /至少一種/], [{ drops: { a: { ...DROP.mast, fall: undefined } } }, /一起寫/], [{ drops: { a: { zone: 'mid', nodes: ['T1'], on: ['super'] } } }, /沒寫 pick/], [{ drops: { a: { zone: 'mid', pick: [{}] } } }, /至少要寫一個方向/]]) assert.match(say(JSON.parse(JSON.stringify(x))), why);
  const patch = { schema: 1, from: { file: 'x', commit: 'x' }, type: 'ship', steps: [{ do: 'anchors', why: 'x', drops: { a: { zone: 'mid', items: ['b'] } } }] }; assert.deepEqual(validate('patch', patch), [], '匯入的也能寫 items');
});
test('最近的一點：面上、邊上、角上都對', () => {
  const t = [[0, 0, 0], [4, 0, 0], [0, 4, 0]]; assert.deepEqual(closest([1, 1, 3], ...t), [1, 1, 0]); assert.deepEqual(closest([-1, -1, 0], ...t), [0, 0, 0]); assert.deepEqual(closest([2, -5, 1], ...t), [2, 0, 0]); assert.deepEqual(closest([4, 4, 0], ...t), [2, 2, 0]); assert.deepEqual(closest([9, 0, 0], ...t), [4, 0, 0]);
});
test('自己做的船：破口貼到船身上、朝外；零件搬到自己的節點，三角形一個不少，別的不變', async (t) => {
  const s = await sand(t); const was = await make(s); wear(s); const r = await make(s); const h = r.units[0].hull; const [a, b] = [await near(was), await near(r)];
  const { breaches: B, drops: D } = h; assert.ok(B.bow_side.at[0] > 4 && B.bow_side.at[0] < 5, `在船舷 ${B.bow_side.at}`); assert.ok(B.bow_side.dir[0] > 0.9); assert.equal(B.bow_side.look, 'hole'); assert.equal(B.bow_side.when, 0.7); assert.ok(Math.abs(B.deck_mid.at[1] - 4) < 0.1); assert.ok(B.deck_mid.dir[1] > 0.99); assert.equal(B.deck_mid.when, 0.35); assert.equal(B.turret.joint, 'T1'); assert.equal(B.turret.deepM, 1); assert.equal(B.turret.drop, 'turret', '貼在會掉的零件上：一起收掉'); assert.equal(B.bow_side.drop, undefined); assert.equal(B.bow_side.joint, undefined);
  assert.deepEqual(D.mast.nodes, ['drop_mast']); assert.ok(D.mast.hi[1] > 18.3); assert.deepEqual([D.mast.when, D.mast.kg, D.mast.fall], [0.7, 900, [1, 0, 0]]); assert.deepEqual(D.gun_1.mounts, ['gun-1']); assert.ok(Math.abs(D.gun_1.at[0] - 3.2) < 1.5); assert.deepEqual(D.locker.nodes, ['drop_locker']); assert.equal(D.locker.floats, true); assert.equal(D.turret.when, 1);
  const L = (d) => triangles(find(d, 'LOD0')).length / 9; const locker = triangles(find(b, 'drop_locker')).length / 9; assert.equal(L(b), L(a) + locker, '只有細節零件從擺放表搬過來'); assert.ok(find(b, 'drop_mast')); for (const k of ['joints', 'size', 'groundY']) assert.deepEqual(r.meta[k], was.meta[k], k); assert.equal(r.meta.tris.LOD0, was.meta.tris.LOD0); assert.deepEqual(r.meta.tris.LOD1, was.meta.tris.LOD1);
  assert.deepEqual(r.rules.bad, []); const { breaches, drops, from, ...rest } = h; const { from: f2, ...old } = was.units[0].hull; assert.deepEqual(rest, old); assert.ok(!('breaches' in old) && !('drops' in old), '沒寫就沒有這一格');
});
test('第 5 級的近景：同一件也搬出來，節點同名', async (t) => {
  const s = await sand(t); s.edit('models/sea/fake-ship-a/spec.json', (x) => ({ ...x, level: 5 })); writeJson(s.at('models/sea/fake-ship-a/detail/5.json'), [{ id: 'locker-3', part: 'fake-locker', at: [1, 'deck', -14], why: 'x', src: 'x', conf: 'x' }]); wear(s); const r = await make(s); assert.deepEqual(r.rules.bad, []); const c = await read(r.files.get(r.index.layers.close[0].file)); for (const n of ['drop_mast', 'drop_locker', 'T1']) assert.ok(find(c, n), n);
});
test('寫錯的會停：沒有這一區、離表面太遠、寫錯區、懸在外面、挑不到、主體、重複、沒有的砲座', async (t) => {
  const s = await sand(t); const src = readJson(s.at(SHIP)); const bad = async (B, D, why) => { writeJson(s.at(SHIP), src); wear(s, B, D); await assert.rejects(make(s), why); }; const b = BREACH.bow_side; const d = DROP.mast;
  await bad({ a: { ...b, zone: 'nope' } }, null, /破口 a 屬於分區 nope/); await bad({ a: { ...b, at: [30, 2, -26] } }, null, /離表面超過 2 公尺，最近的表面在/); await bad({ a: { ...b, zone: 'stern' } }, null, /寫錯區/); await bad({ a: { ...b, at: [0, 18.4, -6.3], zone: 'bridge', size: [4, 4] } }, null, /懸在外面/);
  await bad(null, { a: { ...d, pick: [{ x: [40, 50] }] } }, /一塊都沒挑到/); await bad(null, { a: { zone: 'mid', nodes: ['hull'] } }, /寫了主體 hull/); await bad(null, { a: d, b: { ...d } }, /a 和 b 挑到同一塊/); await bad(null, { a: { zone: 'mid', mounts: ['gun-1'] }, b: { zone: 'mid', mounts: ['gun-1'] } }, /都寫了 mount:gun-1/); await bad(null, { a: { zone: 'mid', mounts: ['gun-9'] } }, /砲座 gun-9 不存在/); await bad(null, { a: { zone: 'mid', items: ['nope'] } }, /細節零件 nope 不存在/); await bad(null, { a: { zone: 'mid', nodes: ['T9'] } }, /節點 T9 不存在/);
});
test('差分可以拿掉母檔的破口與會掉的零件；少一件、換區算約定變更，加一件算小改', async (t) => {
  const s = await sand(t); wear(s); const h = (await make(s)).units[0].hull; s.edit('models/sea/fake-ship-a-late/variant.json', (v) => ({ ...v, remove: [...(v.remove || []), 'breach:bow_side', 'drop:mast'] })); const { resolve } = await import('../../models/lib/source.mjs'); const R = s.repo(); const P = resolve(R, R.models.get('_fake.fake-ship-a-late')).params; assert.deepEqual([Object.keys(P.breaches), Object.keys(P.drops)], [['deck_mid', 'turret'], ['gun_1', 'locker', 'turret']]); s.edit('models/sea/fake-ship-a-late/variant.json', (v) => ({ ...v, remove: ['drop:nope'] })); assert.throws(() => resolve(R, s.repo().models.get('_fake.fake-ship-a-late')), /drop:nope/);
  const { breaches: B, drops: D, ...bare } = h; const kind = (a, b) => classify({ hull: a }, { hull: b }).kind; assert.equal(kind(bare, h), 'minor'); assert.equal(kind(h, bare), 'contract'); assert.equal(kind(h, { ...h, drops: { ...D, mast: { ...D.mast, zone: 'mid' } } }), 'contract'); assert.equal(kind(h, { ...h, breaches: { ...B, bow_side: { ...B.bow_side, at: B.bow_side.at.map((x) => x + 0.03) } } }), 'minor');
  // 只調演出的格子算小改
  for (const x of [{ breaches: { ...B, bow_side: { ...B.bow_side, look: 'tear', when: 1, deepM: 2 } } }, { drops: { ...D, mast: { ...D.mast, when: 1, kg: 5, fall: [0, 0, 1] } } }]) assert.equal(kind(h, { ...h, ...x }), 'minor'); assert.equal(kind(h, { ...h, drops: { ...D, mast: { ...D.mast, nodes: ['T1'] } } }), 'contract');
});
test('零件掉了以後，架在它上面的東西懸空會擋；寫成一起掉的就過', async (t) => {
  const s = await sand(t); s.edit(SHIP, (p) => ({ ...p, blocks: [...p.blocks, { id: 'yard', shape: 'box', mat: 'metal', lib: 'metal-bare', at: [0, 16, -6.55], size: [4, 0.2, 0.2] }] })); const D = { mast: { zone: 'bridge', pick: [{ x: [-0.6, 0.6], y: [9.5, 19], z: [-8, -5] }] } }; const G = { near: 0.05, bad: 0.1 }; const run = async (drops) => { const src = readJson(s.at(SHIP)); wear(s, null, drops); const r = await make(s); writeJson(s.at(SHIP), src); const hits = []; dropping(await near(r), r.units[0].hull.drops, G, (h) => hits.push(h)); return hits; };
  const hits = await run(D); assert.equal(hits.length, 1); assert.match(hits[0].text, /mast 掉了以後/); assert.ok(hits[0].bad); assert.deepEqual(await run({ mast: { zone: 'bridge', pick: [{ x: [-3, 3], y: [9.5, 19], z: [-8, -5] }] } }), []); const yard = { zone: 'bridge', pick: [{ x: [-3, 3], y: [15, 17], z: [-7, -6] }] }; const two = { mast: { ...D.mast, when: 0.9 }, yard: { ...yard, when: 0.7 } }; assert.deepEqual(await run(two), []); assert.equal((await run({ mast: { ...D.mast, when: 0.7 }, yard: { ...yard, when: 0.9 } })).length, 1, '桅先倒、橫桁晚掉');
});
// 拿真的大和當樣本：模型自己切出來會動的（舵、螺旋槳）、破口、會掉的零件先拿掉，比的是「本來沒有、加上去」
const bare = (steps) => steps.filter((s) => s.do !== 'far' && ![s.node || '', ...Object.keys(s.into || {})].some((n) => /^(rud|prop)\d$/.test(n))).map(({ breaches, drops, ...s }) => s);
test('匯入的船與近景：同一組方塊兩邊各搬一次，三角形合計不變', async (t) => {
  const zones = { zones: [{ zone: 'mid', shape: 'section', z0: -60, z1: 60, y0: -11, y1: 40 }] }; const { s, d, build } = await ship(t, [], { close: true }); const p = readJson(`${d}/patch.json`); p.steps = bare(readJson(path.join(ROOT, 'packs/pacific/models/sea/yamato-1945/patch.json')).steps).filter((x) => x.do !== 'anchors'); writeJson(`${d}/patch.json`, p); const was = await build();
  p.steps.push({ do: 'anchors', why: 'x', expect: undefined, ...zones, breaches: { side: { zone: 'mid', at: [19, 2, 0], size: [3, 2], look: 'tear' } }, drops: { top: { zone: 'mid', pick: [{ y: [36, 60] }] }, gun: { zone: 'mid', mounts: ['aa1'] }, t2: { zone: 'mid', nodes: ['T2'] } } }); delete p.steps.at(-1).expect; const { state, open } = await import('../../models/lib/classic.mjs'); p.steps.at(-1).expect = state(await open(`${d}/source.glb`), 'LOD0'); writeJson(`${d}/patch.json`, p); const r = await build(); const [a, b] = [await near(was), await near(r)]; assert.equal(all(a), all(b)); assert.ok(triangles(find(b, 'drop_top')).length); const [c0, c1] = await Promise.all([was, r].map((x) => read(x.files.get(x.index.layers.close[0].file)))); assert.equal(all(c0), all(c1)); assert.ok(find(c1, 'drop_top')); assert.deepEqual(r.rules.bad.filter((x) => /會掉/.test(x)), []);
});
test('等級清單：4 級要 4 件，5 級要 8 件、每區都有破口、三處看得到裡面', () => {
  const hull = { zones: [{ zone: 'a' }, { zone: 'b', parent: 'a' }, { zone: 'c' }], breaches: { x: { zone: 'a', deepM: 1 } }, drops: Object.fromEntries('abcde'.split('').map((k) => [k, {}])) }; const list = needs({ cls: 'capital', spec: { origin: 'classic' }, meta: { joints: {}, tris: {} }, hull, layers: {}, pieces: [], outline: 'none', names: new Set(), refs: {}, details: [] }); const of = (re) => list.filter((n) => re.test(n.need)).map((n) => [n.level, n.ok, n.data]); assert.deepEqual(of(/會掉的零件/), [[4, true, false], [5, false, false]]); assert.deepEqual(of(/破口/), [[4, true, false], [5, false, false], [5, false, false]]); assert.match(list.find((n) => n.need === '每個分區都有破口樣板').have, /少 c$/);
});
test('截圖：標得出破口與會掉的零件；拿掉以後畫面真的少了東西', async (t) => {
  const s = await sand(t); wear(s); await s.write(); const g = await buildGallery(s.repo(), { out: s.out }); const list = await shoot(g.dir, path.join(s.out, 'shots'), { only: new Set([REF]), scale: 1 }); assert.deepEqual(list[0].wear.map((f) => path.basename(f)), ['fake-fake-ship-a-wear.webp']); const { camera } = await import('../../models/lib/gallery/shots.mjs'); const c = await camera(g.dir); try { const one = async (x) => (await c.shot({ ref: REF, az: 90, el: 10, ...x })).png; const d = await differ(await one({}), await one({ gone: true })); assert.ok(d.frac > 0.0005, `差 ${d.frac}`); assert.equal((await differ(await one({}), await one({}))).frac, 0); } finally { await c.close(); }
});
