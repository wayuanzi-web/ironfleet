// 壓力測試頁在真的瀏覽器裡：量得完一格、結果留得住、複製得到貼圖壓縮格式、上次跑到一半沒了會說。數字是電腦軟體畫圖的，這裡只看有沒有，不看快慢。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../base/serve.mjs';
import { open } from './stress/open.mjs';
let browser, x; before(async () => { browser = await launch(); x = await open(browser, { plain: true }); }); after(async () => { await browser?.close(); await x?.web.close(); });
const text = () => x.page.evaluate(() => document.getElementById('p').innerText), real = () => x.bad.filter((b) => !/GPU stall|GL Driver|WebGL/.test(b));

test('兩格跑完：只有模擬的、精緻加原尺寸的，都有數字；跑完收乾淨', { timeout: 180000 }, async () => {
  const list = [{ scene: 'harbor', load: 'fx', tier: 'fine', full: true, sec: 1, wait: 1 }, { scene: 'horde-old', load: 'sim', tier: 'standard', full: false, sec: 1, wait: 1 }];
  const rows = await x.page.evaluate(async (l) => { await window.stress.run(l); return window.stress.rows; }, list); assert.deepEqual(rows.map((r) => r.error), [undefined, undefined]); assert.deepEqual(real(), []);
  for (const r of rows) { assert.ok(r.frames > 0 && r.fps > 0 && r.stepMs > 0 && r.memoryMB > 20 && r.saveMs > 0 && r.keepMs >= r.saveMs && r.saveKB > 10, JSON.stringify(r)); assert.ok(r.units >= 30 && r.shotsMax > 0, JSON.stringify(r)); }
  assert.ok(rows[0].draws > 10 && rows[0].tris > 1e4, JSON.stringify(rows[0])); assert.match(await text(), /港灣｜加煙與彈｜精緻＋原尺寸貼圖/); assert.match(await text(), /無雙・當年的兵器｜只有模擬/);
  assert.deepEqual(await x.page.evaluate(() => [document.getElementById('r').children.length, window.stress.shell, JSON.parse(localStorage.ironfleet_stress).trying]), [0, null, null]);
});
test('複製結果：有機型、貼圖壓縮格式、每一格的數字', async () => {
  await x.page.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.copied = t; }; }); await x.page.click('[data-key=copy]'); const t = await x.page.evaluate(() => window.copied);
  assert.match(t, /貼圖壓縮格式：\S+/); assert.match(t, /顯示晶片：/); assert.match(t, /是替身/); assert.match(t, /港灣｜加煙與彈｜精緻＋原尺寸貼圖\n　每秒幾格 \d+/); assert.match(t, /存一次毫秒/);
});
test('重新載入：結果還在，不會說放不下；真的跑到一半沒了，說「原尺寸放不下」和前面的結果', async () => {
  await x.page.reload(); await x.ready(); assert.match(await text(), /無雙・當年的兵器｜只有模擬/); assert.doesNotMatch(await text(), /放不下/);
  // 頁面被手機關掉時來不及收尾，手機上留著「正在跑哪一格」
  await x.page.addInitScript(() => { const k = 'ironfleet_stress', v = JSON.parse(localStorage[k] ?? '{}'); if (sessionStorage.once) return; sessionStorage.once = 1; localStorage[k] = JSON.stringify({ ...v, trying: { scene: 'harbor', load: 'fx', tier: 'fine', full: true, sec: 8 } }); });
  await x.page.reload(); await x.ready(); const t = await text(); assert.match(t, /原尺寸放不下：上次跑到/); assert.match(t, /原尺寸放不下：跑到一半/); assert.match(t, /無雙・當年的兵器｜只有模擬/);
  await x.page.reload(); await x.ready(); assert.doesNotMatch(await text(), /上次跑到/);
});
test('整頁沒有紅字', () => assert.deepEqual(real(), []));
