// 對照圖的「改之前」要連那一版的修補程式一起攤開：少了它，有修補程式的匯入船（瑞鶴）會停在「不認得的節點」
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildBefore } from '../../models/lib/gallery/build.mjs';
import { git, sand } from './helper.mjs';

test('改之前的樣子用那一版的修補程式，不是現在的', async (t) => {
  const s = await sand(t); const f = path.join(s.dir, 'tools/models/patches/fake-x.mjs'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'export default "舊"');
  s.commit('修補程式'); git(s.dir, 'branch', '-f', 'main', 'work'); fs.writeFileSync(f, 'export default "新"'); s.edit('models/sea/fake-ship-b/params.json', (p) => { p.blocks[0].size[1] += 1; });
  await buildBefore(s.repo(), 'main', s.out); assert.equal(fs.readFileSync(path.join(s.out, 'before/tools/models/patches/fake-x.mjs'), 'utf8'), 'export default "舊"');
});
