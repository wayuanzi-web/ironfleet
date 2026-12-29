// 管線從頭到尾：一個簡單模型做得到成品、改一處處處更新、約定變更被擋、複製零件被抓、鎖版。要先 npm ci --ignore-scripts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sand } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { inventory, jsonOf, nodes, find } from '../../models/lib/doc.mjs';
import { read } from '../../models/lib/process.mjs';
import { codeHash, libVersion } from '../../models/lib/key.mjs';
import { readJson, writeJson, canon } from '../../models/lib/util.mjs';
const A = 'models/sea/fake-ship-a/params.json'; const GUN = 'models/parts/fake-gun/params.json'; const glb = (s, res, layer = 'near') => fs.readFileSync(path.join(s.out, 'assets', res.index.layers[layer].file));
const build = async (s, id, opt = {}) => { const R = s.repo(); return buildAny(R, R.models.get(`_fake.${id}`), { out: s.out, ...opt }); };

test('起點：三個模型都過，沒有任何變更', async (t) => { const s = await sand(t); const r = await s.check(); assert.deepEqual(r.bad, []); assert.deepEqual(r.rows.map((x) => x.kind), ['look', 'look', 'look']); assert.ok(r.rows.every((x) => x.items.length === 0)); });
test('簡單模型從參數檔到成品：分層、壓縮、接點、原型都在', async (t) => {
  const s = await sand(t); const r = await build(s, 'fake-ship-a'); const g = glb(s, r); const j = jsonOf(g); assert.ok(j.extensionsUsed.includes('EXT_meshopt_compression')); const d = await read(g); const names = [...nodes(d)].map((n) => n.name);
  for (const n of ['LOD0', 'hull', 'deck', 'super', 'T1', 'T1g0', 'muzzle_T1_0', 'zone_bow', 'cut_1', 'fire_bow', 'part_fake-gun', 'part_fake-locker']) assert.ok(names.includes(n), `少了 ${n}`); assert.equal(find(d, 'T1g0').getExtras().axis[0], 1);
  const x = find(d, 'LOD0').getExtras(); assert.equal(x.mounts.length, 3); assert.equal(x.placed['fake-locker'].length, 2); const far = await read(glb(s, r, 'far')); assert.deepEqual(Object.keys(inventory(far).nodes), ['LOD1', 'LOD2']); assert.equal(r.meta.draws.LOD2, 1, '最遠一層一次畫完');
  const used = new Set(j.meshes.flatMap((m) => m.primitives.flatMap((p) => [p.indices, ...Object.values(p.attributes)]))); assert.equal(used.size, j.accessors.length, '檔案裡有沒人用的資料'); assert.ok(j.accessors.filter((a) => a.type === 'VEC3').every((a) => a.componentType !== 5126), '座標沒有壓縮');
});
test('分區沒寫的格子照設計書的預設；suppress、repairSec 是 null，不是 0', async (t) => { const s = await sand(t); const z = (await build(s, 'fake-ship-b')).units[0]; const src = readJson(s.at('units/fake-ship-b/zones.src.json')).zones; for (const x of z.hull.zones) for (const [k, v] of Object.entries({ effects: [], recoverSec: 0, suppress: null, armorMm: 0, needsPower: false, fire: 0, repairSec: null, mat: 'steel' })) if (src.find((q) => q.zone === x.zone)[k] === undefined) assert.deepEqual(x[k], v, `${x.zone}.${k}`); assert.ok(z.hull.zones.some((x) => x.suppress === null && x.repairSec === null)); });
test('小砲座沒有俯仰關節：仰角上下限從零件抄進 hull.json；大砲塔有關節，不重複寫', async (t) => { const s = await sand(t); const g = readJson(s.at(GUN)).guns[0].pitch; const { mounts } = (await build(s, 'fake-ship-a')).units[0].hull; assert.deepEqual(mounts.find((m) => m.id === 'gun-1').elev, [g.min, g.max]); assert.ok(!('elev' in mounts.find((m) => m.id === 'T1'))); });
test('快取：沒改不重建；同一份來源重建，清單完全相同', async (t) => { const s = await sand(t); assert.equal((await build(s, 'fake-ship-b')).cached, true); const a = await build(s, 'fake-ship-b', { force: true }); const b = await build(s, 'fake-ship-b', { force: true }); assert.equal(a.cached, false); assert.equal(canon(inventory(a.doc)), canon(inventory(b.doc))); assert.equal(canon(a.units), canon(b.units)); });
test('改共用機砲一處：用到它的三個模型都重建，沒用到的零件不動', async (t) => {
  const s = await sand(t); const old = await s.check(); s.edit(GUN, (p) => { p.guns[0].shapes[0].r = 0.12; }); await s.write(); const r = await s.check(); assert.deepEqual(r.bad, []);
  for (const [i, x] of r.rows.entries()) { assert.notEqual(x.key, old.rows[i].key); assert.equal(x.cached, true); } assert.ok(s.repo().affected('part:_fake.fake-gun').includes('campaign:_fake.fake-two'));
});
test('改漆：只有材質的鑰匙變，模型不用重建', async (t) => { const s = await sand(t); const before = (await s.check()).rows.map((x) => x.key); const f = path.join(s.dir, 'packs/common/materials/steel-hull.json'); writeJson(f, { ...readJson(f), normalScale: 1.1 }); const r = await s.check(); assert.deepEqual(r.bad, []); assert.deepEqual(r.rows.map((x) => x.key), before); });
test('接點改名：擋下，列出是哪幾艘、哪些資料還寫舊名', async (t) => {
  const s = await sand(t); s.edit('campaigns/fake-one.json', (c) => { c.segments[0].lights = [{ on: 'fire_bow' }]; }); s.commit(); s.edit(A, (p) => { p.points.fire_front = p.points.fire_bow; delete p.points.fire_bow; }); s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.renames = { fire_bow: 'fire_front' }; }); await s.write(); const r = await s.check(); const text = r.bad.join('\n');
  for (const w of ['_fake.fake-ship-a 是約定變更', '_fake.fake-ship-a-late 是約定變更', 'fire_bow 改名成 fire_front', '戰役 _fake.fake-one 還寫著 fire_bow', '鎖住的場']) assert.match(text, new RegExp(w)); assert.doesNotMatch(text, /fake-two/, '鎖住的場不可以寫出名字'); assert.equal(r.rows.find((x) => x.ref === '_fake.fake-ship-b').kind, 'look');
});
test('接點移走 1 公尺：擋下；主控簽這一次的代碼才放行，再改就要重簽', async (t) => {
  const s = await sand(t); s.edit(A, (p) => { p.eyes.captain.at[2] += 1; }); await s.write(); let r = await s.check(); assert.match(r.bad.join(), /fake-ship-a 是約定變更[^]*座位眼睛 captain 位置或大小差 1 公尺/); const codes = r.rows.map((x) => x.code).filter(Boolean); assert.equal(codes.length, 2); const body = codes.map((c) => `主控看過：${c}`).join('\n'); assert.deepEqual((await s.check({ body })).bad, []);
  s.edit(A, (p) => { p.eyes.captain.at[2] += 1; }); await s.write(); r = await s.check({ body }); assert.match(r.bad.join(), /是約定變更/);
});
test('接點移 5 公分：小改變更，不擋', async (t) => { const s = await sand(t); s.edit(A, (p) => { p.eyes.captain.at[2] += 0.05; }); await s.write(); const r = await s.check(); assert.deepEqual(r.bad, []); assert.equal(r.rows[0].kind, 'minor'); });
test('只加細節（升級）：外觀變更，hull.json 與 sink.json 一個字都沒變', async (t) => {
  const s = await sand(t); const read_ = (n) => fs.readFileSync(s.at(`units/fake-ship-a/${n}`), 'utf8'); const old = ['hull.json', 'sink.json'].map(read_); writeJson(s.at('models/sea/fake-ship-a/detail/4.json'), [{ id: 'locker-9', part: 'fake-locker', at: [2.2, 'deck', 6], yaw: 0, why: '多一個箱子', src: '測試', conf: '假設' }]); s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.level = 4; p.targetLevel = 4; }); await s.write(); const r = await s.check(); assert.deepEqual(r.bad, []); assert.equal(r.rows[0].kind, 'look'); assert.deepEqual(['hull.json', 'sink.json'].map(read_), old);
});
test('改切面：約定變更，要重跑沉沒驗收；接上假的沉沒程式後，每一格都有新舊結果才放行', async (t) => {
  const s = await sand(t); const cut = (v) => { s.edit(A, (p) => { p.cuts[0] += v; }); s.edit('units/fake-ship-a/sink.src.json', (p) => { p.cuts[0] += v; }); }; cut(1); await s.write(); let r = await s.check(); assert.match(r.bad.join(), /沉沒物理還沒接上/); const { sinkRuns, stale } = await import('../../models/lib/sinkcheck.mjs'); const R = s.repo(); const e = R.models.get('_fake.fake-ship-a'); const u = (await build(s, 'fake-ship-a')).units[0]; const { jsonAt } = await import('../../models/lib/history.mjs'); const old = { hull: jsonAt(s.dir, 'main', 'packs/_fake/units/fake-ship-a/hull.json'), sink: jsonAt(s.dir, 'main', 'packs/_fake/units/fake-ship-a/sink.json') };
  const sinkCheck = await sinkRuns(R, e, old, u, ({ sink, rampage }) => ({ class: 'cap-left', sec: 100 + sink.cuts[0] + rampage })); assert.deepEqual(sinkCheck.runs.map((x) => `${x.arms}${x.rampage}`).sort(), ['breakthrough0', 'breakthrough0', 'breakthrough2', 'breakthrough2', 'breakthrough3', 'breakthrough3', 'historic0', 'historic2', 'historic3']); assert.ok(!JSON.stringify(sinkCheck).includes('fake-two')); s.edit('models/sea/fake-ship-a/meta.json', (m) => { m.sinkCheck = sinkCheck; }); r = await s.check(); const code = r.rows[0].code; r = await s.check({ body: r.rows.filter((x) => x.code).map((x) => `主控看過：${x.code}`).join('\n') }); assert.ok(code); assert.deepEqual(r.bad, []);
  assert.match(stale(R, e, { sinkCheck: { ...sinkCheck, runs: sinkCheck.runs.slice(1) } }, [u], { must: true }).bad.join(), /少了 1 格/); assert.match(stale(R, e, { sinkCheck: { ...sinkCheck, sinkHash: 'x' } }, [u]).bad.join(), /舊的/);
});
test('手改產生的 hull.json：和重建的不同，擋下', async (t) => { const s = await sand(t); s.edit('units/fake-ship-b/hull.json', (h) => { h.zones[0].hp = 999; }); assert.match((await s.check()).bad.join(), /fake-ship-b\/hull\.json 和重建出來的不同/); });
test('改耐久是約定變更，改網格的鑰匙不變', async (t) => { const s = await sand(t); const k = (await s.check()).rows[0].key; s.edit('units/fake-ship-a/zones.src.json', (z) => { z.zones[0].hp = 61; }); await s.write(); const r = await s.check(); assert.equal(r.rows[0].key, k); assert.match(r.bad.join(), /分區 bow 的 hp 從 60 變成 61/); });
test('零件複製一份改名：抓到；很像的只提醒', async (t) => {
  const s = await sand(t); const dir = s.at('models/parts'); fs.cpSync(`${dir}/fake-gun`, `${dir}/my-gun`, { recursive: true }); s.edit('models/parts/my-gun/spec.json', (p) => { p.id = 'my-gun'; }); assert.match((await s.check()).bad.join(), /fake-gun 和 _fake\.my-gun 的網格形狀一模一樣/);
  s.edit('models/parts/my-gun/params.json', (p) => { p.shapes[0].r = 0.91; }); const r = await s.check(); assert.deepEqual(r.bad, []); assert.match(r.warn.join(), /很像/);
});
test('鎖版 libPin：工具升版時它的產物不變、其他都重建，清單列出它被鎖著', async (t) => {
  const s = await sand(t); const v0 = libVersion(); s.edit('models/sea/fake-ship-b/spec.json', (p) => { p.libPin = v0; }); await s.write(); s.commit('鎖版'); const old = Object.fromEntries((await s.check()).rows.map((x) => [x.ref, x.key])); const files = (id) => readJson(path.join(s.out, 'assets/index', `${id}.json`)).layers; const near = files(old['_fake.fake-ship-b']); fs.rmSync(path.join(s.out, 'models'), { recursive: true });
  await s.write({ version: '9.0.0' }); const r = await s.check({ version: '9.0.0' }); assert.deepEqual(r.bad, []); const now = Object.fromEntries(r.rows.map((x) => [x.ref, x.key])); assert.equal(now['_fake.fake-ship-b'], old['_fake.fake-ship-b']); assert.deepEqual(files(now['_fake.fake-ship-b']), near); for (const k of ['_fake.fake-ship-a', '_fake.fake-ship-a-late']) assert.notEqual(now[k], old[k]); assert.deepEqual(r.pinned, [{ ref: '_fake.fake-ship-b', libPin: v0 }]);
  assert.ok(fs.existsSync(path.join(s.out, 'lib', v0, 'tools/models/lib/build.mjs')), '沒有真的用舊版工具建'); assert.equal(readJson(s.at('models/sea/fake-ship-b/meta.json')).libVersion, v0);
});
test('工具程式改了沒升版會被抓到', () => { const f = new URL('../../models/lib/VERSION.json', import.meta.url).pathname; assert.equal(readJson(f).code, codeHash(), '跑 npm run models -- version'); });
