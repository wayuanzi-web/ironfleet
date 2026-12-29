// 場景的預算：三種看法 × 五檔畫質，沿固定路線一格一格算三角形與繪製，再算檔案與貼圖。超過只列出，不擋。
'use strict';
const zlib = require('zlib');
const S = require('../viewer/shared.js');
const { sceneOf, things } = require('./build.js');

const PATCH = S.CELLS + 3; const LAYERS = 1024; // 和 viewer/main.js 相同：地面高度貼圖一層一格
const FILE_LIMIT = 1.5e6; // 開打前 1.5 MB（手冊7「下載怎麼排」）
function budget(b) {
  const scene = sceneOf(b);
  const looks = {};
  for (const [look, l] of Object.entries(S.RINGS.looks)) {
    looks[look] = {};
    for (const [quality, q] of Object.entries(S.QUALITY)) {
      const each = S.route(scene, look).map((c) => S.count(S.frame(scene, c, look, quality)));
      const max = (k) => Math.max(...each.map((x) => x[k]));
      looks[look][quality] = { tris: max('tris'), draws: max('draws'), avg: Math.round(each.reduce((a, x) => a + x.tris, 0) / each.length), at: each.length, limit: { tris: l.tris[q.i], draws: l.draws[q.i] }, ...(q.free && { free: true }) };
    }
  }
  const list = [...Object.values(b.files), Buffer.from(JSON.stringify(b.anchors))];
  const places = Buffer.from(JSON.stringify(things(b)));
  const gz = (l) => l.reduce((a, x) => a + zlib.gzipSync(x, { level: 9 }).length, 0);
  const side = (2 * b.terrain.radiusM) / b.terrain.groundM;
  return { looks, files: { raw: [...list, places].reduce((a, x) => a + x.length, 0), gz: gz([...list, places]), sim: gz(list) }, textures: PATCH * PATCH * 4 * LAYERS + side * side * 4 };
}
// 超過預算的，一行一件
function over(id, r) {
  const out = [];
  for (const [look, qs] of Object.entries(r.looks)) for (const [q, c] of Object.entries(qs)) if (!c.free && (c.tris > c.limit.tris || c.draws > c.limit.draws)) out.push(`${id}：${S.RINGS.looks[look].name}、${S.QUALITY[q].name}檔最多 ${(c.tris / 10000).toFixed(1)} 萬個三角形、${c.draws} 次繪製，預算 ${c.limit.tris / 10000} 萬、${c.limit.draws} 次`);
  if (r.files.sim > FILE_LIMIT) out.push(`${id}：模擬要讀的四個檔壓縮後 ${(r.files.sim / 1e6).toFixed(2)} MB，預算 1.5 MB`);
  return out;
}
module.exports = { budget, over };
