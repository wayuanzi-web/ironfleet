// 掛載資料：每一套的枚數和設計書 1.7 相同、左右對得上、掛點存在；重量照彈藥表算得出來。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { weapon } from './rig.mjs';
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../../packs/common/units/fa18e/${f}.json`, import.meta.url), 'utf8')), unit = read('unit'), hull = read('hull');
const count = (l) => l.reduce((o, x) => { const k = x.store.replace('common.', ''); o[k] = (o[k] ?? 0) + x.count; return o; }, {});
/** 設計書 1.7：反艦、對地、炸彈 */
const PLAN = { default: [[4, 4, 4], [6, 10, 8]], 'anti-ship': [[10, 1, 1], [12, 6, 6]], bombing: [[1, 4, 7], [2, 8, 14]] };
test('三套推薦的枚數和設計書一樣，都帶空對空：標準 2、2，加量 6、8', () => {
  for (const [id, both] of Object.entries(PLAN)) both.forEach(([ship, ground, bombs], i) => assert.deepEqual(count(unit.loadouts[id][i ? 'plus' : 'stores']), { aim9x: i ? 6 : 2, aim120c: i ? 8 : 2, agm65: ground, agm84: ship, mk83: bombs }, `${id} ${i ? '加量' : '標準'}`));
  assert.deepEqual(count(unit.loadouts['anti-air'].stores), { aim9x: 2, aim120c: 8 }); assert.ok(unit.mounts.some((m) => m.part === 'common.gun-20' && m.rounds === 412));
});
test('掛點都在、收這一種；左右的重量差不超過一枚炸彈；每一套多重列出來', (t) => {
  for (const [id, l] of Object.entries(unit.loadouts)) for (const k of ['stores', 'plus']) {
    let kg = 0, side = 0; for (const x of l[k]) { const s = hull.stations[x.station], w = weapon(x.store.replace('common.', '')); assert.ok(s, x.station); assert.ok(s.kinds.includes(w.class), `${x.station} 不收 ${w.class}`); assert.ok(w.massKg > 0); kg += w.massKg * x.count; side += Math.sign(s.at[0]) * w.massKg * x.count; }
    t.diagnostic(`${id} ${k}：${kg} 公斤`); assert.ok(Math.abs(side) <= 447, `${id} ${k} 左右差 ${side}`);
  }
});
