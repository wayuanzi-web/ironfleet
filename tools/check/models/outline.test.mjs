// 模型旁邊放了 outline.json：整條檢查真的會讀它、量它；差太多在 4 級以上會擋；寫錯的格子會說出來，不會整個壞掉。
import assert from 'node:assert/strict';
import test from 'node:test';
import { sand } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { inspect } from '../../models/lib/inspect/checks.mjs';
import { writeJson } from '../../models/lib/util.mjs';
// 假船的側影：船身、艦橋、煙囪、艉樓各一圈 [z, y]
const box = (z0, z1, y0, y1) => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]; const SHAPE = [[[-45, 5.4], [-43.2, 5.28], [-38.25, 4.88], [-27, 4.32], [-11.25, 4], [45, 4], [45, -0.3], [38, -2.5], [27, -3], [-38, -3], [-43, -1.6], [-45, 2.2]], box(-12.5, -3.7, 4, 10.4), box(1.8, 5, 4, 11.6), box(8.1, 18.9, 4, 7.2), box(-32, -24, 4, 6.2)];
const line = (x = {}) => ({ schema: 1, view: 'side', src: { title: '測試用', url: 'x', license: '自己做的' }, shape: SHAPE, ...x });
async function look(t, data, level) { const s = await sand(t); s.edit('models/sea/fake-ship-a/spec.json', (x) => ({ ...x, level })); writeJson(s.at('models/sea/fake-ship-a/outline.json'), data); const R = s.repo(); const e = R.models.get('_fake.fake-ship-a'); const x = await inspect(R, e, await buildAny(R, e, { out: s.out }), { out: s.out }); return { bad: x.bad.filter((q) => /線圖|outline/.test(q)), list: x.list.filter((q) => /線圖/.test(q)), ok: x.needs.find((n) => /outline/.test(n.need))?.ok }; }
test('線圖對得上：量了、列出來、不擋，等級清單那一項算過', async (t) => { const x = await look(t, line(), 4); assert.deepEqual(x.bad, []); assert.match(x.list.join(), /水線以上的側影重疊 (8[5-9]|9\d)/); assert.equal(x.ok, true); });
test('線圖差太多：4 級會擋，3 級只列出', async (t) => { const tall = line({ shape: [...SHAPE, box(-40, 40, 4, 25)] }); const a = await look(t, tall, 4); assert.match(a.bad.join(), /線圖疊合：水線以上的側影重疊 .*要 85%/); assert.equal(a.ok, false); const b = await look(t, tall, 3); assert.deepEqual(b.bad, []); assert.match(b.list.join(), /要 85%/); });
test('地標差太多會擋；view 沒寫或寫別的、少了出處，會說是哪一格', async (t) => {
  const mark = (want) => line({ marks: [{ id: '艦首', end: 'bow', y: [0, 8], want }] }); const far = await look(t, mark(-30), 4); assert.match(far.bad.join(), /1 個地標平均差 15 公尺，最多/); assert.deepEqual((await look(t, mark(-45), 4)).bad, []);
  assert.match((await look(t, line({ view: 'top' }), 4)).bad.join(), /outline\.json\.view 要是/); assert.match((await look(t, line({ view: undefined }), 4)).bad.join(), /少了 view/); assert.match((await look(t, line({ src: { title: 'x', url: 'x' } }), 4)).bad.join(), /少了 license/);
});
