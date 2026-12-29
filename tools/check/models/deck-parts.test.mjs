// 甲板上不是砲的零件：會轉的彈射器與起重機、有自己漆色的水偵
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildAny } from '../../models/lib/check.mjs';
import { validate } from '../../models/lib/format.mjs';
import { linear } from '../../models/lib/mesh.mjs';
import { Repo } from '../../models/lib/repo.mjs';
import { readJson } from '../../models/lib/util.mjs';
import { sand } from './helper.mjs';
const ROOT = path.resolve(import.meta.dirname, '../../..'); const BASE = readJson(path.join(ROOT, 'tools/models/baseline/yamato-1945.json'));

const ROOT = path.resolve(import.meta.dirname, '../../..'); const NO = process.env.MODELS_PYTHON || process.env.CI ? false : '沒有裝 Blender（MODELS_PYTHON）';
const PARTS = [...new Repo(ROOT).parts.values()]; const node = (d, n) => d.getRoot().listNodes().find((x) => x.getName() === n);
test('彈射器與起重機是會轉的節點、沒有砲口；水偵用自己的漆色，不是船的灰', { skip: NO }, async (t) => {
  const s = await sand(t); const use = ['jp-catapult-19m', 'jp-crane-12m', 'jp-e13a']; for (const id of use) fs.cpSync(PARTS.find((e) => e.id === id).dir, s.at(`models/parts/${id}`), { recursive: true });
  fs.cpSync(path.join(ROOT, 'packs/pacific/materials'), s.at('materials'), { recursive: true });
  s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.parts.push(...use); }); s.edit('models/sea/fake-ship-a/params.json', (p) => { p.turrets.push({ id: 'cat1', part: use[0], at: [0, 'deck', 8], yaw: 0.5 }, { id: 'crane1', part: use[1], at: [2, 'deck', 14] }); p.mounts[0].part = use[2]; });
  const R = s.repo(); const b = await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); assert.deepEqual(b.rules.bad, []); assert.deepEqual(node(b.doc, 'cat1').getExtras().axis, [0, 1, 0]); assert.equal(node(b.doc, 'muzzle_cat1_0'), undefined);
  const green = R.paint('jp-air-upper-green', 'pacific').srgb.map((x) => x / 255); const look = b.doc.getRoot().listMaterials().find((m) => m.getExtras().lib === 'paint-jp-air-green'); assert.ok(look); look.getBaseColorFactor().slice(0, 3).forEach((c, i) => assert.ok(Math.abs(c - linear(green)[i]) < 1e-3));
  assert.match(validate('part', { ...readJson(path.join(PARTS.find((e) => e.id === 'jp-e13a').dir, 'params.json')), recipe: { make: 'jp-e13a', look: { plane: 3 } } }).join(), /look/);
});
