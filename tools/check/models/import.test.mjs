// 匯入器從頭到尾：npm run import:classic 背後做的事，在暫存 repo 裡走一遍。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { sand } from './helper.mjs';
import { classicDir, classicFile } from './classic/fetch.mjs';
import { accept as acceptAll, importClassic } from '../../models/import-classic.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { writeBack } from '../../models/lib/build.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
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
