// 水線以上的船形：甲板比量測高度低的站位不可以被算窄；自動排的高度夠密；左右艙的中心一樣遠
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { sections } from '../../models/lib/section.mjs';
import { shapes } from '../../models/lib/geom.mjs';
import { Repo } from '../../models/lib/repo.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { readJson } from '../../models/lib/util.mjs';
import { ROOT, sand } from './helper.mjs';

test('一站的甲板在兩個高度中間：上面那一格填甲板的寬度，不填 0；龍骨以下還是 0', () => {
  const box = [...shapes([{ shape: 'box', mat: 'paint', lib: 'steel-hull', at: [0, -3, 0], size: [10, 8, 40] }]).values()].flatMap((s) => [...s.p]); // 高度 −3～5，半寬 5
  const [s] = sections(box, [0], [-6, -3, 0, 4, 8, 12]); assert.equal(s.deckY, 5); assert.deepEqual(s.half, [0, 5, 5, 5, 5, 5]);
});
test('假船自動排的高度：水線上每一格最多 1 公尺；自己填了高度的一個都不動；左右艙離中線一樣遠', async (t) => {
  const s = await sand(t); const f = 'units/fake-ship-a/sink.src.json'; const go = async (fn = () => {}) => { s.edit(f, fn); const R = s.repo(); return (await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out })).units[0].sink; };
  const a = await go((x) => { delete x.levels; delete x.sections; }); const up = a.levels.filter((y) => y >= 0); up.slice(1).forEach((y, i) => assert.ok(y - up[i] <= 1.01, `${up[i]}～${y}`));
  for (const c of a.compartments.filter((x) => x.side === 'P')) { const m = a.compartments.find((x) => x.side === 'S' && x.z0 === c.z0 && x.y0 === c.y0); if (m) assert.equal(m.xM, -c.xM, `${c.id} 和 ${m.id}`); }
  const own = [-4, -2, 0, 2, 4]; assert.deepEqual((await go((x) => { x.levels = own; })).levels, own);
});
test('有船形表的每一艘：甲板以上的格子都不是 0（甲板有寬度的站位）', () => {
  const R = new Repo(ROOT); for (const u of R.units.values()) { let k; try { k = readJson(path.join(u.dir, 'sink.json')); } catch { continue; } for (const q of k.stations) if (q.half && q.deck > 0) q.half.forEach((h, i) => { if (k.levels[i] > q.deckY) assert.ok(h > 0, `${u.ref} 站位 ${q.z} 高度 ${k.levels[i]}`); }); }
});
