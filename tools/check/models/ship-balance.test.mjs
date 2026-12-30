// 自製軍艦的重量前後要對得上浮心。船在被打中以前是凍住的，「靜止不漂不歪」看不出頭重腳輕，所以先叫醒它再看
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { makeFlood } from '../../../engine/ship/flood/index.js';
import { TEMPLATES } from '../../models/patches/ship/make.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const list = fs.readdirSync(path.join(ROOT, 'packs')).flatMap((p) => { const d = path.join(ROOT, 'packs', p, 'units'); return fs.existsSync(d) ? fs.readdirSync(d).map((id) => [`${p}.${id}`, path.join(d, id, 'sink.json')]).filter(([, f]) => fs.existsSync(f)) : []; });
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

test('每一艘有沉沒資料的船（新船自動算進來）：被打醒以後、還沒進水，不會自己俯仰、下沉', () => {
  const F = makeFlood({ hz: 10 }); const bad = []; assert.ok(list.length >= 6, `只找到 ${list.length} 艘`);
  for (const [id, file] of list) {
    const f = F.create(read(file), {}); F.hole(f, { local: [0, 1e3, 0], kind: 'deck' }); for (let i = 0; i < 600; i++) F.step(f, 5000);
    const p = F.pose(f); const trim = (p.trim * 180) / Math.PI; const heel = (p.heel * 180) / Math.PI; if (p.floodT > 5 || Math.abs(p.sink) > 0.1 || Math.abs(trim) > 0.25 || Math.abs(heel) > 0.25) bad.push(`${id}：進水 ${p.floodT.toFixed(0)} 噸、下沉 ${p.sink.toFixed(2)} 公尺、俯仰 ${trim.toFixed(2)} 度、橫傾 ${heel.toFixed(2)} 度`);
  }
  assert.deepEqual(bad, [], '重量前後對不上浮心，把 sink.src.json 的 weights 前後移');
});

test('樣板做的軍艦：兩枚打同一舷是翻覆，不是一中雷就斷', () => {
  const F = makeFlood({ hz: 10 });
  for (const id of Object.keys(TEMPLATES)) {
    const sink = read(path.join(ROOT, `packs/pacific/units/${id}/sink.json`));
    const two = F.create(sink, {}); for (const z of [-0.075, 0.1]) F.hole(two, { local: [-sink.beamWlM / 2, -4.5, z * sink.lengthM] }); for (let i = 0; i < 3000 && two.dyingAt < 0; i++) F.step(two, 5000);
    if (two.dyingAt >= 0) { const a = F.ahead(two, 5000); while (!F.advance(a, 400)); assert.ok(a.facts.capsizeIn >= 0 && a.facts.breakIn < 0, `${id} 兩枚同一舷：翻覆 ${a.facts.capsizeIn}、斷裂 ${a.facts.breakIn}`); }
  }
});
