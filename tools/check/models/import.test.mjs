// 匯入器從頭到尾：npm run import:classic 背後做的事，在暫存 repo 裡走一遍。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { git, sand } from './helper.mjs';
import { classicDir, classicFile } from './classic/fetch.mjs';
import { accept as acceptAll, importClassic } from '../../models/import-classic.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { writeBack } from '../../models/lib/build.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { extra, find, io, nodes, roots } from '../../models/lib/doc.mjs';
import { read } from '../../models/lib/process.mjs';
const patch = (n) => readJson(new URL(`./classic/${n}.patch.json`, import.meta.url).pathname); const Y1 = () => classicFile('a2a4e7d', 'assets/yamato.glb');

test('匯入器從頭到尾：抓原檔、套修補、登記提交編號、產生船體與沉沒資料、過檢查；換成新版時停下來，原檔不動；確認後再過', async (t) => {
  const s = await sand(t); const dir = s.at('models/sea/fake-classic'); fs.mkdirSync(dir, { recursive: true }); writeJson(`${dir}/spec.json`, { id: 'fake-classic', schema: 1, level: 3, origin: 'classic', template: null, flags: { bakedParts: true } }); writeJson(`${dir}/patch.json`, patch('yamato')); writeJson(`${dir}/refs.json`, {});
  const z = patch('yamato').steps.find((x) => x.do === 'anchors').zones.map((x) => ({ zone: x.zone, kind: 'hull', hp: 100, effects: ['power'] })); writeJson(s.at('units/fake-classic/unit.json'), { id: 'fake-classic', class: 'ship', schema: 1, model: 'fake-classic' }); writeJson(s.at('units/fake-classic/zones.src.json'), { schema: 1, zones: z });
  const c = (id, z0, z1, to) => ({ id, z0, z1, side: 'C', y0: -10, y1: 3, perm: 0.7, to }); writeJson(s.at('units/fake-classic/sink.src.json'), { schema: 1, kind: 'generic', estimated: ['全部'], massT: 69100, gmM: 2.8, rollSec: 18.7, compartments: [c('B1', -125, -60, ['M1']), c('M1', -60, 20, ['A1']), c('A1', 20, 120, [])], cuts: [-41.5, -31, -21, -11, 46], weights: [{ z0: -58, z1: 78, tons: 20000 }], magazines: [], openings: {}, clockScale: 30, counterFloodMaxM3: 2500, innerBreach: 0.2 });
  const repo = () => s.repo(); const e = () => repo().models.get('_fake.fake-classic'); const dir2 = classicDir(); const r = await importClassic(repo(), e(), { from: dir2 }); assert.equal(r.log.length, 7); const refs = readJson(`${dir}/refs.json`); assert.match(refs.source.classic.commit, /^00fc1f2[0-9a-f]{33}$/); assert.equal(refs.source.classic.file, 'assets/yamato.glb');
  const only = new Set(['_fake.fake-classic']); await writeBack(repo(), e(), await buildAny(repo(), e(), { out: s.out })); const ok = await s.check({ only }); assert.deepEqual(ok.bad, []); const hull = readJson(s.at('units/fake-classic/hull.json')); assert.equal(hull.mounts.filter((m) => m.id.startsWith('aa')).length > 20, true); assert.equal(hull.joints.T3.at[2], 62.5); assert.deepEqual(hull.muzzles.T1_0.joint, 'T1g0'); const sink = readJson(s.at('units/fake-classic/sink.json')); assert.ok(Math.abs(sink.beamWlM - 36.9) < 0.6, `水線寬 ${sink.beamWlM}`); assert.ok(Math.abs(sink.draftM - 10.4) < 0.1);
  const before = fs.readFileSync(`${dir}/source.glb`); await assert.rejects(importClassic(repo(), e(), { from: dir2, commit: 'a2a4e7d' }), /8 步對不上原檔/); assert.ok(before.equals(fs.readFileSync(`${dir}/source.glb`)), '沒過就不可以換掉原檔'); assert.match(readJson(`${dir}/patch.json`).from.commit, /^00fc1f2/);
  const changed = await acceptAll(repo(), e(), Y1()); assert.equal(changed.length, 6); const again = await importClassic(repo(), e(), { from: dir2, commit: 'a2a4e7d' }); assert.equal(again.log.length, 7); assert.ok(!fs.readdirSync(s.dir).some((f) => f.startsWith('out-import-')));
});
test('借另一個模型的節點（瑞鶴借翔鶴那種）：借得到、建得出成品；被借的改了，借的那個鑰匙也變', async (t) => {
  const s = await sand(t); const put = (id, name, steps, file, type) => { const d = s.at(`models/air/${id}`); fs.mkdirSync(d, { recursive: true }); writeJson(`${d}/spec.json`, { id, schema: 1, level: 3, origin: 'classic', template: null, flags: {} }); writeJson(`${d}/refs.json`, { source: { author: 'x', license: '自己做的', classic: { file, commit: '0'.repeat(40) } } }); writeJson(`${d}/patch.json`, { schema: 1, from: { file, commit: 'b9f92d4' }, type, steps }); fs.copyFileSync(classicFile(name, file), `${d}/source.glb`); };
  put('lender', 'b9f92d4', patch('zero').steps, 'assets/a6m5.glb', 'air'); put('borrower', '00fc1f2', [{ do: 'include', model: 'lender', nodes: ['gearT'], under: 'LOD0', why: '測試' }], 'assets/yamato.glb', 'ship'); const R = s.repo(); const e = R.models.get('_fake.borrower'); const r = await buildAny(R, e, { out: s.out }); assert.ok(r.meta.joints.gearT, '借來的轉軸'); assert.ok(r.meta.joints.T1);
  const { keys } = await import('../../models/lib/key.mjs'); const k = () => keys(s.repo())('model', '_fake.borrower'); const was = k(); s.edit('models/air/lender/patch.json', (p) => { p.steps[0].why = '改一下'; }); assert.notEqual(k(), was); assert.ok(s.repo().affected('model:_fake.lender').includes('model:_fake.borrower'));
});

const { sha } = readJson(new URL('../../build/classic.json', import.meta.url).pathname); const now = (f) => classicFile(sha, `assets/${f}.glb`);
// 搬進一艘經典版的船（不修補），當成已經在主線上
async function ship(t, steps = [], { close = false, flags = { vertexPaint: true, bakedParts: true } } = {}) {
  const s = await sand(t); const d = s.at('models/sea/big'); fs.mkdirSync(d, { recursive: true }); writeJson(`${d}/spec.json`, { id: 'big', schema: 1, level: 3, origin: 'classic', template: null, parts: ['fake-gun'], flags }); writeJson(`${d}/refs.json`, { source: { author: 'x', license: '自己做的', classic: { file: 'x', commit: '0'.repeat(40) } } }); writeJson(`${d}/patch.json`, { schema: 1, from: { file: 'x', commit: sha }, type: 'ship', steps }); fs.copyFileSync(now('yamato'), `${d}/source.glb`); if (close) fs.copyFileSync(now('yamato_cine'), `${d}/source-close.glb`);
  const build = async () => { const R = s.repo(); return buildAny(R, R.models.get('_fake.big'), { out: s.out }); }; return { s, d, build, only: new Set(['_fake.big']) };
}
async function grow(file, pick, k) { const d = await io().readBinary(new Uint8Array(fs.readFileSync(file))); for (const { node, name } of [...nodes(d)]) if (pick.test(name)) node.setScale(node.getScale().map((x) => x * k)); fs.writeFileSync(file, await io().writeBinary(d)); }
test('經典版匯入的船，機砲與高角砲放大 2 倍：約定變更，66 座都量得到', async (t) => {
  const { s, d, only, build } = await ship(t); await s.write(); s.commit(); git(s.dir, 'branch', '-f', 'main', 'HEAD'); const r0 = await s.check({ only }); assert.deepEqual(r0.bad, []); assert.equal(r0.rows[0].kind, 'look'); const j = (await build()).meta.joints; const guns = Object.keys(j).filter((k) => k.startsWith('mount:')); assert.equal(guns.length, 66); assert.ok(guns.every((k) => j[k].size?.every((x) => x > 0.3)));
  await grow(`${d}/source.glb`, /^(AA25|HA127)[a-z]?$/, 2); const R = s.repo(); const e = R.models.get('_fake.big'); writeBack(R, e, await buildAny(R, e, { out: s.out })); const r = await s.check({ only }); assert.equal(r.rows[0].kind, 'contract'); assert.equal(r.rows[0].items.filter((x) => /^接點 mount:(aa|ha)\d+ 位置或大小差/.test(x)).length, 66); assert.match(r.bad.join('\n'), /_fake\.big 是約定變更，擋下/);
});
test('修補的 part：只換一座機砲，其餘 65 座原封不動，近景跟著換', async (t) => {
  const one = [{ do: 'part', part: 'fake-gun', mounts: [{ id: 'aa1' }], why: '換成零件庫那一份' }]; const a = await ship(t, [], { close: true }); const old = await a.build(); writeJson(`${a.d}/patch.json`, { ...readJson(`${a.d}/patch.json`), steps: one }); const r = await a.build(); assert.deepEqual(r.rules.bad, []);
  const J = Object.keys(old.meta.joints).filter((k) => k !== 'mount:aa1'); for (const k of J) assert.deepEqual(r.meta.joints[k], old.meta.joints[k], k); assert.equal(Object.keys(r.meta.joints).length, J.length + 1); assert.deepEqual(r.meta.joints['mount:aa1'].at, old.meta.joints['mount:aa1'].at, '沒寫位置就留在原位'); assert.notDeepEqual(r.meta.joints['mount:aa1'].size, old.meta.joints['mount:aa1'].size);
  for (const [layer, root] of [['near', 'LOD0'], ['close', 'CLOSE']]) { const l = r.index.layers[layer]; const g = await read(fs.readFileSync(`${a.s.out}/assets/${(l[0] || l).file}`)); const list = extra(find(g, root), 'mounts'); assert.equal(list.length, 66); assert.deepEqual(list.filter((q) => q.part === 'fake-gun').map((q) => q.id), ['aa1']); assert.ok(find(g, 'part_fake-gun')); assert.equal(roots(g).filter((n) => n.getName().startsWith('part_')).length, 6); }
  const g = await read(fs.readFileSync(`${a.s.out}/assets/${r.index.layers.near.file}`)); const c = find(g, 'part_fake-gun').getMesh().listPrimitives()[0].getAttribute('COLOR_0'); const v = []; c.getElement(0, v); assert.ok(Math.abs(v[0] - v[1]) < 0.01 && Math.abs(v[0] - v[2]) < 0.01, '這艘的頂點顏色是漆色，新零件不可以染色');
});
test('修補的 part：整型一次換掉，舊原型拿掉，hull.json 有新砲的砲口、射界、仰角；換後改零件會判成約定變更', async (t) => {
  const { s, d, only, build } = await ship(t, [{ do: 'part', part: 'fake-gun', swap: 'aa25s', mounts: [{ id: 'aa-new', at: [0, 20, 0], yaw: 1 }], why: '全部單裝換成零件庫的' }]); const r = await build(); assert.deepEqual(r.rules.bad, []); const g = await read(fs.readFileSync(`${s.out}/assets/${r.index.layers.near.file}`)); const list = extra(find(g, 'LOD0'), 'mounts'); assert.equal(list.length, 67); assert.ok(!list.some((q) => q.part === 'aa25s') && list.filter((q) => q.part === 'fake-gun').length > 1); assert.equal(find(g, 'part_aa25s'), null); assert.ok(find(g, 'part_aa25t'));
  const { makeHull } = await import('../../models/lib/hull.mjs'); const h = makeHull(g, { schema: 1, zones: [] }, { ref: 'x', type: 'air' }); const q = h.mounts.find((x) => x.id === 'aa-new'); assert.equal(q.muzzles.length, 1); assert.deepEqual(q.elev, [-0.15, 1.4]); assert.deepEqual(q.arc, [-2.4, 2.4]); await s.write(); s.commit(); git(s.dir, 'branch', '-f', 'main', 'HEAD'); s.edit('models/parts/fake-gun/params.json', (p) => { for (const x of p.shapes) if (x.size) x.size = x.size.map((y) => y * 1.5); }); const c = await s.check({ only }); assert.equal(c.rows[0].kind, 'contract'); assert.ok(fs.existsSync(`${d}/patch.json`));
});
test('修補的 part 寫錯：沒有的砲座、沒有的原型、什麼都沒寫、近景找不到要拿掉的節點，都停下來', async (t) => {
  const { d, build } = await ship(t, [], { close: true }); const put = (x) => writeJson(`${d}/patch.json`, { ...readJson(`${d}/patch.json`), steps: [{ do: 'part', part: 'fake-gun', why: 'x', ...x }] }); for (const [x, want] of [[{ mounts: [{ id: 'zz9' }] }, /砲座 zz9 原檔沒有/], [{ swap: 'aa99' }, /沒有砲座用到原型 aa99；現在用的是 aa25s?、/], [{}, /要寫 swap/], [{ mounts: [{ id: 'aa1' }], closeNodes: ['nope'] }, /近景找不到節點 nope/]]) { put(x); await assert.rejects(build(), want); }
});
