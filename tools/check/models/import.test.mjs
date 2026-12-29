// 匯入器從頭到尾：npm run import:classic 背後做的事，在暫存 repo 裡走一遍。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { sand } from './helper.mjs';
import { classicFile } from './classic/fetch.mjs';
import { accept as acceptAll, importClassic } from '../../models/import-classic.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { writeBack } from '../../models/lib/build.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
const patch = (n) => readJson(new URL(`./classic/${n}.patch.json`, import.meta.url).pathname); const Y1 = () => classicFile('a2a4e7d', 'assets/yamato.glb');

test('匯入器從頭到尾：抓原檔、套修補、登記提交編號、產生船體與沉沒資料、過檢查；換成新版時停下來，原檔不動；確認後再過', async (t) => {
  const s = await sand(t); const from = path.dirname(classicFile('00fc1f2', 'assets/yamato.glb')); assert.ok(from); const dir = s.at('models/sea/fake-classic'); fs.mkdirSync(dir, { recursive: true }); writeJson(`${dir}/spec.json`, { id: 'fake-classic', schema: 1, level: 3, origin: 'classic', template: null, flags: { bakedParts: true } }); writeJson(`${dir}/patch.json`, patch('yamato')); writeJson(`${dir}/refs.json`, {});
  const z = patch('yamato').steps.find((x) => x.do === 'anchors').zones.map((x) => ({ zone: x.zone, kind: 'hull', hp: 100, effects: ['power'] })); writeJson(s.at('units/fake-classic/unit.json'), { id: 'fake-classic', class: 'ship', schema: 1, model: 'fake-classic' }); writeJson(s.at('units/fake-classic/zones.src.json'), { schema: 1, zones: z });
  const c = (id, z0, z1, to) => ({ id, z0, z1, side: 'C', y0: -10, y1: 3, perm: 0.7, to }); writeJson(s.at('units/fake-classic/sink.src.json'), { schema: 1, kind: 'generic', estimated: ['全部'], massT: 69100, gmM: 2.8, rollSec: 18.7, compartments: [c('B1', -125, -60, ['M1']), c('M1', -60, 20, ['A1']), c('A1', 20, 120, [])], cuts: [-41.5, -31, -21, -11, 46], weights: [{ z0: -58, z1: 78, tons: 20000 }], magazines: [], openings: {}, clockScale: 30, counterFloodMaxM3: 2500, innerBreach: 0.2 });
  const repo = () => s.repo(); const e = () => repo().models.get('_fake.fake-classic'); const dir2 = process.env.CLASSIC_DIR || path.join(os.tmpdir(), 'classic-read-only'); const r = await importClassic(repo(), e(), { from: dir2 }); assert.equal(r.log.length, 7); const refs = readJson(`${dir}/refs.json`); assert.match(refs.source.classic.commit, /^00fc1f2[0-9a-f]{33}$/); assert.equal(refs.source.classic.file, 'assets/yamato.glb');
  const only = new Set(['_fake.fake-classic']); await writeBack(repo(), e(), await buildAny(repo(), e(), { out: s.out })); const ok = await s.check({ only }); assert.deepEqual(ok.bad, []); const hull = readJson(s.at('units/fake-classic/hull.json')); assert.equal(hull.mounts.filter((m) => m.id.startsWith('aa')).length > 20, true); assert.equal(hull.joints.T3.at[2], 62.5); assert.deepEqual(hull.muzzles.T1_0.joint, 'T1g0'); const sink = readJson(s.at('units/fake-classic/sink.json')); assert.ok(Math.abs(sink.beamWlM - 36.9) < 0.6, `水線寬 ${sink.beamWlM}`); assert.ok(Math.abs(sink.draftM - 10.4) < 0.1);
  const before = fs.readFileSync(`${dir}/source.glb`); await assert.rejects(importClassic(repo(), e(), { from: dir2, commit: 'a2a4e7d' }), /8 步對不上原檔/); assert.ok(before.equals(fs.readFileSync(`${dir}/source.glb`)), '沒過就不可以換掉原檔'); assert.match(readJson(`${dir}/patch.json`).from.commit, /^00fc1f2/);
  const changed = await acceptAll(repo(), e(), Y1()); assert.equal(changed.length, 6); const again = await importClassic(repo(), e(), { from: dir2, commit: 'a2a4e7d' }); assert.equal(again.log.length, 7); assert.ok(!fs.readdirSync(s.dir).some((f) => f.startsWith('out-import-')));
});
