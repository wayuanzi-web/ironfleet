// 要真的瀏覽器才驗得到的：真的背景執行緒錄得出來、著色器編得過、斷開以後看得到艙裡、收掉以後不留東西。沒有下載模型也跑得動（用方塊代替）；畫面用軟體算，速度不代表手機。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { open, roll } from './shoot.mjs';
let w; before(async () => { w = await open({ size: [320, 180], models: false }); }); after(async () => { await w?.close(); });
const run = async (t, ship, way) => {
  w.bad.length = 0; const r = await roll(w.page, ship, way); assert.equal(r.got, 'play', JSON.stringify(r));
  const s = await w.page.evaluate(async () => { const S = window.S, out = { first: 0, most: 0, draws: 0, shots: [] }; S.sink.warm(); let was = false; while (S.sink.cine && S.sink.cine.f < S.sink.cine.dur - 1e-3) { const show = S.sink.cine.f % 2 < 0.25; S.step(0.25, !show); const now = [...S.sink.ships.values()][0].split; if (now && !was) out.first = S.frameMs; was = now; out.most = Math.max(out.most, S.frameMs); out.draws = Math.max(out.draws, S.sink.stat.draws); if (!out.shots.includes(S.sink.cine?.shot)) out.shots.push(S.sink.cine?.shot); if (S.sink.cine?.f >= S.sink.cine?.dur - 1e-3) break; } return out; });
  t.diagnostic(`${ship}／${way}：錄製 ${r.take[0].ms.toFixed(0)} 毫秒，斷開那一格 ${s.first.toFixed(1)} 毫秒，最慢一格 ${s.most.toFixed(1)} 毫秒（電腦軟體畫圖，只列出）`); assert.deepEqual(w.bad, []); return { ...r, ...s };
};
test('有沉沒檔的船：背景執行緒錄好、放完，沒有錯誤', async t => { const r = await run(t, 'kagero-1945', 'cap-left'); assert.equal(r.take[0].from, 'tape'); assert.ok(r.draws >= 6 && r.shots.length >= 3, JSON.stringify(r)); });
test('完全沒有資料的船：腳本版也放得完', async t => { const r = await run(t, 'nothing', 'break'); assert.equal(r.take[0].from, 'script'); assert.ok(r.draws >= 6); });
test('收掉再放三次，顯示卡上的東西不會越來越多', async () => {
  const n = []; for (let i = 0; i < 3; i++) { await roll(w.page, 'kagero-1945', 'cap-left'); n.push(await w.page.evaluate(() => { const S = window.S; for (let i = 0; i < 12; i++) S.step(0.5, i < 11); S.drop(); S.step(1e-3); return [S.base.stat.geometries, S.base.stat.memory]; })); } assert.deepEqual(n[1], n[0]); assert.deepEqual(n[2], n[0]);
});
