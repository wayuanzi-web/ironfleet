// 起火、冒煙、漏油的點離船太遠：整條檢查真的會擋；寫了理由才放行，比寫的更遠照樣擋
import assert from 'node:assert/strict';
import test from 'node:test';
import { sand } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { inspect } from '../../models/lib/inspect/checks.mjs';
import { writeJson } from '../../models/lib/util.mjs';
test('假船的火燒在 20 公尺高會擋；貼著船就過；checks.json 寫了理由才放行', async (t) => {
  const s = await sand(t); const R = s.repo(); const e = R.models.get('_fake.fake-ship-a'); const res = await buildAny(R, e, { out: s.out }); let i = 0;
  const go = async (y, allow) => { if (allow) writeJson(s.at('models/sea/fake-ship-a/checks.json'), { schema: 1, allow: [{ check: 'points', node: 'fire_try', why: '測試用', ...allow }] }); const Q = s.repo(); const q = { ...res, stamp: `t${i++}`, units: res.units.map((u, k) => (k ? u : { ...u, hull: { ...u.hull, points: { fire_try: { at: [0, y, -20] }, blast_try: { at: [0, 90, 0] } } } })) }; const x = await inspect(Q, Q.models.get('_fake.fake-ship-a'), q, { out: s.out }); return { bad: x.bad.filter((b) => /_try/.test(b)), said: x.list.filter((b) => /_try/.test(b)) }; };
  assert.deepEqual(await go(4), { bad: [], said: [] }); const far = await go(20); assert.equal(far.bad.length, 1); assert.match(far.bad[0], /起火冒煙點：fire_try 離最近的面 .* 公尺（在 0、20、-20），最多 1\.5 公尺/);
  const ok = await go(20, { max: 30 }); assert.deepEqual(ok.bad, []); assert.match(ok.said.join(), /放行，理由：測試用/); assert.match((await go(20, { max: 2 })).bad.join(), /比 checks\.json 寫的更糟/);
});
