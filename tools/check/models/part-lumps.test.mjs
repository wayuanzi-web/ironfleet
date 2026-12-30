// 零件庫的零件自己有沒有斷開的塊。量法和模型的懸空檢查同一套。
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { partOf } from '../../models/lib/build-own.mjs';
import { GAP } from '../../models/lib/inspect/checks.mjs';
import { graph, islands } from '../../models/lib/inspect/scene.mjs';
import { partMesh } from '../../models/lib/recipe.mjs';
import { Repo } from '../../models/lib/repo.mjs';
const ROOT = path.resolve(import.meta.dirname, '../../..');
test('零件自己沒有斷開的塊：高角砲近景的尾栓、不帶圍的三聯裝', { skip: process.env.MODELS_PYTHON ? false : '沒有裝 Blender（MODELS_PYTHON）' }, () => {
  const R = new Repo(ROOT);
  for (const id of ['jp-127mm-twin', 'jp-25mm-triple-open']) for (const close of [false, true]) {
    const p = Float64Array.from(partMesh(partOf(R, id, 'pacific').p, { close }).body.flatMap((s) => [...s.p])); const G = graph({ p, own: new Int32Array(p.length / 9), groups: [{ name: id }] }, GAP('capital').bad);
    assert.deepEqual(islands(G).list, [], `${id} ${close ? '近景' : '平常'}`); const x = p.filter((_, i) => i % 3 === 0); if (id.endsWith('triple-open')) assert.ok(Math.max(...x) - Math.min(...x) < 2.6, '不帶圍的要比 5 公尺的圍小');
  }
});
