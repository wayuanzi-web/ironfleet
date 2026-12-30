// 一整盤分開的東西（checks.json 的 loose）：不查懸空與遠距層碎塊，其他照查；沒寫的照舊擋
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { Document, NodeIO } from '@gltf-transform/core';
import { sand } from './helper.mjs';
import { each, GAP, inspect } from '../../models/lib/inspect/checks.mjs';
import { box, soup } from '../../models/lib/geom.mjs';

// 幾個方塊組成的一層：[中心, 大小]
function far(boxes, name = 'LOD1') { const doc = new Document(); const s = soup('hull'); for (const [c, d] of boxes) box(s, [c[0], c[1] - d[1] / 2, c[2]], d); const n = doc.createNode('all').setMesh(doc.createMesh('all').addPrimitive(doc.createPrimitive().setMaterial(doc.createMaterial('hull')).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(s.p)).setBuffer(doc.createBuffer())))); doc.createScene().addChild(doc.createNode(name).addChild(n)); return doc; }
const TRAY = [-24, -8, 8, 24].map((z) => [[0, 0, z], [2, 2, 8]]); const tray = (list, loose) => { const hits = []; each.faraway(far(TRAY, 'LOD0'), far(list), 'ordnance', 4, { ...GAP('single'), loose }, (h) => hits.push(h)); return { hits, bad: hits.filter((h) => h.bad), text: hits.map((h) => h.text).join('\n') }; };
test('散放的陳列不查遠距層碎塊；沒寫 loose 的照舊擋；少一件，側影照樣擋', () => { const strict = tray(TRAY, false); assert.deepEqual(strict.bad.map((h) => h.check), ['shards']); assert.match(strict.text, /3 塊飄在空中/); const free = tray(TRAY, true); assert.deepEqual(free.bad, []); assert.deepEqual(free.hits.map((h) => h.check), ['far']); assert.deepEqual(tray(TRAY.slice(1), true).bad.map((h) => h.check), ['far']); });
test('整份檢查：checks.json 寫了 loose 才不查碎塊與懸空，理由列出來；沒寫兩樣都擋', async (t) => {
  const s = await sand(t); fs.mkdirSync(`${s.out}/assets`, { recursive: true }); const layers = { close: [] };
  for (const [k, root] of [['near', 'LOD0'], ['far', 'LOD1']]) { layers[k] = { file: `tray-${k}.glb` }; fs.writeFileSync(`${s.out}/assets/tray-${k}.glb`, await new NodeIO().writeBinary(far(TRAY, root))); }
  const go = (cfg, i) => inspect({ json: (e, n, d) => (n === 'checks.json' ? cfg : d), unitsOf: () => [], parts: new Map() }, { ref: '_fake.tray', spec: { origin: 'own', level: 2 } }, { stamp: i, type: 'air', units: [], index: { layers }, meta: { level: 3, targetLevel: 3, joints: {}, tris: {}, draws: {}, bytes: {}, size: { z: 56 }, flags: {} } }, { out: s.out });
  const kinds = (r) => [...new Set(r.hits.filter((h) => h.bad).map((h) => h.check))].sort(); assert.deepEqual(kinds(await go({ schema: 1, class: 'single' }, 'a')), ['float', 'shards']); const b = await go({ schema: 1, class: 'single', loose: '測試用的一盤' }, 'b'); assert.deepEqual(kinds(b), []); assert.match(b.list.join('\n'), /整份不查懸空與遠距層碎塊：測試用的一盤/);
});
