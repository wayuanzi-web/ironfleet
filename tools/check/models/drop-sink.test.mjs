// 會掉的零件只給畫面用：加了 drops 前後，沉沒資料、船形、面數與大小都不變；借船身的拿到的是還沒拆的；零件庫的零件可以跟著一起掉。
// 用 repo 裡真的大和、翔鶴、瑞鶴、零戰，圈的是真的煙囪、桅頂、艦島。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ROOT } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { classify } from '../../models/lib/classify.mjs';
import { find, triangles } from '../../models/lib/doc.mjs';
import { inspect } from '../../models/lib/inspect/checks.mjs';
import { read } from '../../models/lib/process.mjs';
import { Repo } from '../../models/lib/repo.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
const BIG = 'pacific.yamato-1945'; const SHO = 'pacific.shokaku-1944-06'; const ZUI = 'pacific.zuikaku-1944-10'; const ZERO = 'pacific.a6m5';
const FUNNEL = { zone: 'mid', pick: [{ x: [-5, 5], y: [16.4, 31.5], z: [14, 31] }], pivot: [0, 17, 22], fall: [1, 0, 0] }; const TOP = { zone: 'bridge', pick: [{ x: [-8, 8], y: [35.1, 46], z: [-3, 12] }] };
const ISLAND = { island: { zone: 'bridge', pick: [{ x: [9, 17], y: [15.3, 40], z: [-50, -32] }] } }; const LAMP = [{ id: 'radar-x', part: 'jp-radar-22', at: [0, 31.35, 22], why: '測試', src: '測試', conf: '低' }];
const PLANE = { tank: { zone: 'body', pick: [{ x: [-0.5, 0.5], y: [-1.4, -0.4], z: [-2.5, 1] }], floats: true } };
function real(t) { // 整份模型資料的複本，隨便改
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'real-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); fs.cpSync(path.join(ROOT, 'packs'), path.join(dir, 'packs'), { recursive: true }); fs.cpSync(path.join(ROOT, 'tools/models'), path.join(dir, 'tools/models'), { recursive: true }); fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
  const at = (ref) => { const e = new Repo(dir).models.get(ref); return e.dir; }; const build = async (ref, opt = {}) => { const R = new Repo(dir); return buildAny(R, R.models.get(ref), { out: path.join(dir, 'out'), force: true, ...opt }); };
  const drops = (ref, D) => { const f = path.join(at(ref), 'patch.json'); const p = readJson(f); p.steps.find((s) => s.do === 'anchors').drops = D; writeJson(f, p); }; return { dir, at, build, drops, look: async (ref, r) => { const R = new Repo(dir); return inspect(R, R.models.get(ref), r, { out: path.join(dir, 'out') }); } };
}
const layer = (r, l) => read(r.files.get(l.file)); const near = (r) => layer(r, r.index.layers.near); const text = (x) => JSON.stringify(x, null, 1);
// 沉沒資料與分區資料逐字相同，只准差 from（記的是來源寫法）和多出來的 drops
function still(a, b, what) {
  const [x, y] = [a, b].map((r) => structuredClone(r.units[0])); for (const u of [x, y]) { delete u.sink?.from; delete u.hull.from; } assert.ok(Object.keys(y.hull.drops).length); delete x.hull.drops; delete y.hull.drops;
  assert.equal(text(y.sink), text(x.sink), `${what}：沉沒資料變了`); assert.equal(text(y.hull.outline), text(x.hull.outline), `${what}：船形變了`); assert.equal(text(y.hull), text(x.hull), `${what}：分區資料變了`); assert.deepEqual(b.meta.size, a.meta.size); assert.equal(b.meta.tris.LOD0, a.meta.tris.LOD0); assert.deepEqual(b.rules.bad, a.rules.bad);
}
function same(a, b, what) { // 本來沒寫、加上去：比對只列「多了一件」
  still(a, b, what); const c = classify({ ...a.units[0], meta: a.meta }, { ...b.units[0], meta: b.meta }); assert.deepEqual([...new Set(c.items.map((i) => i.text.replace(/多了 .*/, '多了')))], ['會掉的零件 多了'], what); assert.equal(c.kind, 'minor');
}

test('大和：煙囪、桅頂搬走，沉沒資料與船形一個字都不變；桅上的零件庫零件一起掉，不會懸空', async (t) => {
  const w = real(t); const a = await w.build(BIG); w.drops(BIG, { funnel: FUNNEL, radar_top: TOP }); const b = await w.build(BIG); same(a, b, '大和'); const doc = await near(b); assert.ok(triangles(find(doc, 'drop_funnel')).length / 9 > 1000);
  // 真的圈到會影響高度圖的東西：不算回去就會不同
  assert.ok(b.units[0].hull.drops.funnel.hi[1] > 31); const top = Math.max(...a.units[0].sink.levels); assert.ok(b.units[0].hull.drops.radar_top.hi[1] > top - 1 && b.units[0].hull.drops.radar_top.lo[1] > top - 10, '圈到最高的那一塊');
  // 煙囪頂多一座雷達：沒寫進同一件會懸空；用 items 寫進去就一起掉。近景也是
  fs.mkdirSync(path.join(w.at(BIG), 'detail'), { recursive: true }); writeJson(path.join(w.at(BIG), 'detail/4.json'), LAMP); const s = path.join(w.at(BIG), 'spec.json'); writeJson(s, { ...readJson(s), level: 4 }); fs.writeFileSync(path.join(w.dir, 'tools/models/patches/yamato-1945.mjs'), 'export function close() {}\n');
  const loose = await w.build(BIG); const hung = (x) => x.bad.filter((q) => /掉了以後/.test(q.text ?? q)); assert.ok(hung(await w.look(BIG, loose)).length, '沒寫 items 要擋下');
  w.drops(BIG, { funnel: { ...FUNNEL, items: ['radar-x'] }, radar_top: TOP }); const c = await w.build(BIG); assert.deepEqual(hung(await w.look(BIG, c)), []); assert.deepEqual(c.rules.bad, []);
  const [p, q] = [loose, c].map((r) => r.meta.tris); assert.equal(q.LOD0, p.LOD0, '三角形不多不少'); assert.equal(q.CLOSE, p.CLOSE); still(loose, c, '大和加雷達');
});

test('翔鶴的艦島會掉、瑞鶴借翔鶴的船身：瑞鶴借到完整的，用同一組方塊圈得到同一塊；兩艘的沉沒資料都不變', async (t) => {
  const w = real(t); const [a, z] = [await w.build(SHO), await w.build(ZUI)]; w.drops(SHO, ISLAND); const [b, y] = [await w.build(SHO), await w.build(ZUI)]; same(a, b, '翔鶴');
  const n = (r) => r.meta.tris.LOD0; assert.equal(n(y), n(z), '借來的船身三角形不少'); assert.deepEqual(y.index.layers.near.file, z.index.layers.near.file, '母檔填了，瑞鶴的成品不變'); assert.equal(y.units[0].hull.drops, undefined, '不會自動跟著有');
  w.drops(ZUI, ISLAND); const x = await w.build(ZUI); same(z, x, '瑞鶴'); const own = async (r) => triangles(find(await near(r), 'drop_island')).length / 9; assert.ok(await own(x) >= await own(b) && await own(b) > 300, `瑞鶴 ${await own(x)}、翔鶴 ${await own(b)}`);
});
test('零戰（飛機，沒有沉沒資料）：圈走機腹副油箱，分區、接點、面數都不變', async (t) => {
  const w = real(t); const a = await w.build(ZERO); w.drops(ZERO, PLANE); const b = await w.build(ZERO); assert.equal(b.units[0].sink, null); same(a, b, '零戰'); assert.deepEqual(b.meta.joints, a.meta.joints);
});
test('items 寫錯：沒有這個代號、兩件都寫、只有第 5 級的，都會說', async (t) => {
  const w = real(t); fs.mkdirSync(path.join(w.at(BIG), 'detail'), { recursive: true }); writeJson(path.join(w.at(BIG), 'detail/5.json'), LAMP); const s = path.join(w.at(BIG), 'spec.json'); writeJson(s, { ...readJson(s), level: 5 }); fs.writeFileSync(path.join(w.dir, 'tools/models/patches/yamato-1945.mjs'), 'export function close() {}\n'); const bad = async (D, why) => { w.drops(BIG, D); await assert.rejects(w.build(BIG), why); }; const x = { zone: 'mid', items: ['radar-x'] };
  await bad({ a: { zone: 'mid', items: ['nope'] } }, /細節零件 nope 不存在/); await bad({ a: { ...FUNNEL, ...x }, b: { ...TOP, ...x } }, /a 和 b 都寫了 radar-x/); await bad({ a: x }, /只在近景/);
  // 第 5 級的和底下的煙囪寫成同一件：近景才有，平常版只有煙囪
  w.drops(BIG, { funnel: { ...FUNNEL, items: ['radar-x'] } }); const r = await w.build(BIG); assert.deepEqual(r.rules.bad, []); const c = await layer(r, r.index.layers.close[0]); const n = (d) => triangles(find(d, 'drop_funnel')).length; assert.ok(n(c) > n(await near(r)));
});
