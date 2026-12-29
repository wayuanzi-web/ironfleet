// 工具升版：成品沒變的模型不用重寫 meta.json 也不變紅；成品真的變了、比不出來的，照樣擋。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { libVersion } from '../../models/lib/key.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { sand } from './helper.mjs';
const SHIPS = ['fake-ship-a', 'fake-ship-a-late', 'fake-ship-b']; const metas = (s) => SHIPS.map((id) => readJson(s.at(`models/sea/${id}/meta.json`)));
// 把歷史裡放一版「以前的工具」：change 改它的程式，再讓說明檔寫成是那一版做的
function oldTool(s, version, change = () => {}) {
  const lib = path.join(s.dir, 'tools/models/lib'); const v = readJson(`${lib}/VERSION.json`); const edit = (f, a, b) => { const p = path.join(lib, f); const t = fs.readFileSync(p, 'utf8'); assert.ok(t.includes(a), `${f} 找不到要改的地方`); fs.writeFileSync(p, t.replace(a, b)); }; change(edit); writeJson(`${lib}/VERSION.json`, { ...v, version }); s.commit(`工具 ${version}`);
  fs.rmSync(lib, { recursive: true }); fs.cpSync(new URL('../../models/lib', import.meta.url).pathname, lib, { recursive: true }); for (const id of SHIPS) s.edit(`models/sea/${id}/meta.json`, (m) => { m.libVersion = version; }); s.commit('工具升到現在這一版');
}
test('升版但成品沒變：說明檔一個字都不用改，檢查是綠的', async (t) => {
  const s = await sand(t); const was = metas(s); const r = await s.check({ version: '9.0.0' }); assert.deepEqual(r.bad, []); assert.deepEqual(metas(s), was); assert.ok(was.every((m) => m.libVersion === libVersion())); assert.equal(r.rows.length, 3);
});
test('成品變了：只有顏色不同、面數接點大小都一樣，也抓得到是哪一層', async (t) => {
  const s = await sand(t); oldTool(s, '0.0.8', (edit) => edit('mesh.mjs', '255 * (0.35 + 0.65 * ao)', '255 * (0.30 + 0.70 * ao)')); const r = await s.check(); for (const id of SHIPS) assert.match(r.bad.join('\n'), new RegExp(`_fake\\.${id}：meta\\.json 的 libVersion 和重建的不同：0\\.0\\.8 版和 .* 版做出來的成品不一樣（[^）]*near`)); assert.match(r.bad.join('\n'), /npm run models -- write fake-ship-a/);
  await s.write(); assert.deepEqual((await s.check()).bad, []);
});
test('比不出來就擋：歷史裡沒有那一版、那一版的工具做不出這個模型', async (t) => {
  const s = await sand(t); s.edit('models/sea/fake-ship-a/meta.json', (m) => { m.libVersion = '0.0.1'; }); assert.match((await s.check()).bad.join(), /沒辦法用 0\.0\.1 版重做來比（歷史裡找不到/); oldTool(s, '0.0.7', (edit) => edit('build-own.mjs', 'export async function buildOwn(', "throw new Error('舊工具不會做');\nexport async function buildOwn(")); assert.match((await s.check()).bad.join(), /沒辦法用 0\.0\.7 版重做來比（舊工具不會做）/);
});
test('除了版本還差別的：照舊每一項都列，不會因為成品一樣就放過', async (t) => {
  const s = await sand(t); oldTool(s, '0.0.9'); assert.deepEqual((await s.check()).bad, []); s.edit('models/sea/fake-ship-b/meta.json', (m) => { m.tris.LOD0 += 1; m.year = '1900'; }); const bad = (await s.check()).bad.join('\n'); assert.match(bad, /fake-ship-b：meta\.json 的 tris/); assert.match(bad, /fake-ship-b：meta\.json 的 year/); assert.match(bad, /fake-ship-b：meta\.json 的 libVersion/);
});
test('鎖版的不走這條路：說明檔的版本要和鎖的那一版相同', async (t) => {
  const s = await sand(t); oldTool(s, '0.0.9'); s.edit('models/sea/fake-ship-b/spec.json', (p) => { p.libPin = libVersion(); }); assert.match((await s.check()).bad.join(), /fake-ship-b：meta\.json 的 libVersion/);
});
