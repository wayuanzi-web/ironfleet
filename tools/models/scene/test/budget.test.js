'use strict';
// 預算：算出來的和瀏覽器真的畫的，差 10% 以內。沒裝瀏覽器的地方（每次合併的快速檢查）跳過，每日全套會跑
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { island } = require('./_island.js');
const { budget, over } = require('../lib/budget.js');
const G = require('../lib/gallery.js');

const has = (() => { try { require('playwright'); return true; } catch { return false; } })();
test('預算：三種看法、五檔都算得出來；越高檔三角形不會變少；超過的列得出來', () => {
  const r = budget(island().b);
  for (const [look, q] of Object.entries(r.looks)) { assert.strictEqual(Object.keys(q).length, 5, look); assert.ok(q.low.tris > 0 && q.low.tris <= q.standard.tris && q.standard.tris <= q.fine.tris && q.fine.tris <= q.unlimited.tris, `${look} ${JSON.stringify(q)}`); }
  r.looks.ground.standard.tris = 200000; assert.match(over('x', r).join(), /貼地、標準檔最多 20\.0 萬個三角形/);
});
test('預算：和瀏覽器實跑差 10% 以內', { skip: !has && '這裡沒有裝瀏覽器' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-page-'));
  try {
    const scenes = G.write(dir, [{ ...island().b, info: { id: 'example-1944', name: '測試', level: 1, targetLevel: 5, proxy: true, credits: [] } }]);
    const { real, errors } = await G.measure(dir, scenes); const rows = G.compare(scenes, real); assert.deepStrictEqual(errors, []); assert.ok(rows.length > 30);
    for (const r of rows) assert.ok(r.off <= 0.1, `${r.what}：算 ${r.plan}，量 ${r.real}`);
    scenes[0].budget.looks.pass.auto.tris *= 1.2; assert.ok(G.compare(scenes, real).some((r) => r.off > 0.1), '故意算錯兩成，沒抓到');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
