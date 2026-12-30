// 模型檢查碰上「母檔是匯入的」年代版本：不當成自己做的船去找 params.json，沉沒資料照母檔的算；自己做的船（和它的差分）照樣用 2 級再做一次
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { sand, ship } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { inspect } from '../../models/lib/inspect/checks.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';

const patch = readJson(new URL('./classic/kagero.patch.json', import.meta.url).pathname); const FLAGS = { vertexPaint: true, bakedParts: true, bakedMounts: true, noHull: true };
const look = async (s, id) => { const R = s.repo(); const e = R.models.get(`_fake.${id}`); return inspect(R, e, await buildAny(R, e, { out: s.out }), { out: s.out }); };
const has = (x, need) => x.needs.find((n) => n.need.startsWith(need));

test('母檔是匯入的差分，疊兩層：檢查跑得完；沒寫自己的沉沒資料就照母檔的算，寫了就用自己的', async (t) => {
  const { s, d } = await ship(t, patch.steps, { file: 'kagero', flags: FLAGS }); const zones = patch.steps[0].zones.map((z) => ({ zone: z.zone, kind: 'hull', hp: 100, effects: ['power'] })); const c = (id, z0, z1, to) => ({ id, z0, z1, side: 'C', y0: -4, y1: 4, perm: 0.7, to });
  const sink = { schema: 1, kind: 'own', estimated: ['全部'], massT: 2500, gmM: 1, rollSec: 9, compartments: [c('B1', -57, -20, ['M1']), c('M1', -20, 20, ['A1']), c('A1', 20, 57, [])], cuts: [-20, 0, 20], weights: [{ z0: -30, z1: 30, tons: 900 }], magazines: [], openings: {}, clockScale: 30, counterFloodMaxM3: 100, innerBreach: 0.2 };
  const unit = (id) => { writeJson(s.at(`units/${id}/unit.json`), { id, class: 'ship', schema: 1, model: id }); writeJson(s.at(`units/${id}/zones.src.json`), { schema: 1, zones }); }; unit('big'); writeJson(s.at('units/big/sink.src.json'), sink);
  for (const [id, base] of [['late', 'big'], ['later', 'late']]) { const v = s.at(`models/sea/${id}`); fs.mkdirSync(v, { recursive: true }); writeJson(`${v}/spec.json`, { ...readJson(`${d}/spec.json`), id, extends: base }); fs.copyFileSync(`${d}/refs.json`, `${v}/refs.json`); writeJson(`${v}/variant.json`, {}); unit(id); }
  for (const id of ['late', 'later']) { const x = await look(s, id); assert.ok(!x.bad.some((b) => /2 級/.test(b)), x.bad.join('\n')); assert.equal(has(x, '專屬的沉沒資料').ok, true, `${id} 用母檔那一份`); }
  writeJson(s.at('units/later/sink.src.json'), { ...sink, kind: 'generic' }); assert.equal(has(await look(s, 'later'), '專屬的沉沒資料').ok, false, '自己有寫就用自己的');
});
test('自己做的船與它的差分照樣會查 params.json：用 2 級再做一次', async (t) => {
  const s = await sand(t); const R = s.repo(); const built = {}; for (const id of ['fake-ship-a', 'fake-ship-a-late']) { const e = R.models.get(`_fake.${id}`); assert.ok(e.spec.level > 2); built[id] = await buildAny(R, e, { out: s.out }); assert.ok((await inspect(R, e, built[id], { out: s.out })).needs.length); }
  fs.rmSync(s.at('models/sea/fake-ship-a/params.json')); fs.rmSync(`${s.out}/models/inspect`, { recursive: true }); const Q = s.repo(); for (const [id, r] of Object.entries(built)) await assert.rejects(inspect(Q, Q.models.get(`_fake.${id}`), r, { out: s.out }), /fake-ship-a 沒有 params\.json/);
});
