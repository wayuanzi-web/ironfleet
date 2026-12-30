// 自製軍艦的重量前後要對得上浮心。船在被打中以前是凍住的，「靜止不漂不歪」看不出頭重腳輕，所以先叫醒它再看
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { makeFlood } from '../../../engine/ship/flood/index.js';
import { TEMPLATES } from '../../models/patches/ship/make.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..');
test('樣板做的軍艦：被打醒以後（還沒進水）不會自己俯仰、下沉；兩枚打同一舷是翻覆，不是一中雷就斷', () => {
  const F = makeFlood({ hz: 10 });
  for (const id of Object.keys(TEMPLATES)) {
    const sink = JSON.parse(fs.readFileSync(path.join(ROOT, `packs/pacific/units/${id}/sink.json`), 'utf8'));
    const f = F.create(sink, {}); F.hole(f, { local: [0, 1e3, 0], kind: 'deck' }); for (let i = 0; i < 600; i++) F.step(f, 5000);
    const p = F.pose(f); assert.ok(p.floodT < 5 && Math.abs(p.sink) < 0.1 && Math.abs((p.trim * 180) / Math.PI) < 0.25, `${id} 醒著下沉 ${p.sink}、俯仰 ${p.trim}`);
    const two = F.create(sink, {}); for (const z of [-0.075, 0.1]) F.hole(two, { local: [-sink.beamWlM / 2, -4.5, z * sink.lengthM] }); for (let i = 0; i < 3000 && two.dyingAt < 0; i++) F.step(two, 5000);
    if (two.dyingAt >= 0) { const a = F.ahead(two, 5000); while (!F.advance(a, 400)); assert.ok(a.facts.capsizeIn >= 0 && a.facts.breakIn < 0, `${id} 兩枚同一舷：翻覆 ${a.facts.capsizeIn}、斷裂 ${a.facts.breakIn}`); }
  }
});
