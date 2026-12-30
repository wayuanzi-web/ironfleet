// 起火、冒煙、漏油的點要貼著船：離最近的面超過 1.5 公尺就列出
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { burning } from '../../models/lib/inspect/checks.mjs';
// 一片甲板（y＝0、20×60 公尺），加一片平常不畫的切塊在 y＝30
const deck = () => { const d = new Document(); const b = d.createBuffer(); const L = d.createNode('LOD0'); d.createScene().addChild(L); for (const [name, y, x] of [['hull', 0, {}], ['cut', 30, { piece: true }]]) L.addChild(d.createNode(name).setExtras(x).setMesh(d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array([-10, y, -30, 10, y, -30, 10, y, 30, -10, y, -30, 10, y, 30, -10, y, 30])).setBuffer(b))))); return d; };
const run = (points, ...a) => { const hits = []; burning(deck(), Object.fromEntries(Object.entries(points).map(([k, at]) => [k, { at }])), (h) => hits.push(h), ...a); return hits; };
test('貼著甲板的不列，門檻剛好 1.5 公尺；在甲板下面也一樣量', () => assert.deepEqual(run({ fire_mid: [0, 1.4, 0], smoke_bow: [0, -1.4, -25], leak_oil: [10.5, 0, 3] }), []));
test('抓得到：懸在半空的火、煙、漏油，寫出離多遠；切塊不算船；爆點與其他接點不查', () => {
  const hits = run({ fire_mid: [0, 8.3, 0], smoke_rudder: [0, 0, 33.7], leak_oil: [12, 0, 0], fire_far: [0, 300, 0], fire_cut: [0, 29.9, 0], blast_mag: [0, 9, 0], eye_captain: [0, 20, 0] });
  assert.deepEqual(hits.map((h) => h.node), ['fire_mid', 'smoke_rudder', 'leak_oil', 'fire_far', 'fire_cut']); assert.ok(hits.every((h) => h.check === 'points' && h.bad === false)); const m = hits.map((h) => h.m); [8.3, 3.7, 2, 50, 29.9].forEach((v, i) => assert.ok(Math.abs(m[i] - v) < 0.01, `${hits[i].node}：${m[i]}`));
  assert.match(hits[0].text, /fire_mid 離最近的面 8\.3 公尺（在 0、8\.3、0），最多 1\.5 公尺/); assert.match(hits[3].text, /超過 50 公尺/); assert.match(run({ fire_mid: [0, 1.52, 0] })[0].text, /1\.52 公尺/); // 只差一點也看得出超過
});
test('沒有點的船不查，也不會壞', () => { assert.deepEqual(run({}), []); const hits = []; burning(deck(), undefined, (h) => hits.push(h)); assert.deepEqual(hits, []); });
