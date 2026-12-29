// 真的開瀏覽器畫：著色器編得過、浪高和查詢一樣、煙幕後面的船真的看不到、兩個鏡頭互不影響、讓路與收掉。沒裝瀏覽器的地方跳過，每日全套會跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import { WAVES } from '../../engine/world/draw/glsl.js';
import { open, SHOTS } from './page.mjs';

const it = await open().catch(e => String(e)), skip = typeof it === 'string' && `這裡開不了瀏覽器：${it.slice(0, 120)}`, page = typeof it === 'string' ? null : it.page;
const show = (/** @type {any} */ x) => page.evaluate((/** @type {any} */ o) => /** @type {any} */ (window).show(o), x);
/** 畫面中間那一塊的像素 */
const pixels = (/** @type {string} */ job = '') => page.evaluate((/** @type {string} */ job) => { const w = /** @type {any} */ (window), t = w.scene, ship = t.children.filter((/** @type {any} */ c) => c.isGroup && c.name !== 'world'); if (job === 'hide') for (const s of ship) s.visible = false; if (job === 'clear') w.b.live.areas.length = 0; w.draw(0); const g = w.r.getContext(), p = new Uint8Array(200 * 80 * 4); g.readPixels(322, 150, 200, 80, g.RGBA, g.UNSIGNED_BYTE, p); return Array.from(p); }, job);
const differ = (/** @type {number[]} */ a, /** @type {number[]} */ b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++; return n; };
test.after(() => typeof it === 'string' ? undefined : it.close());

test('每一種天氣都畫得出來，沒有著色器錯誤', { skip }, async () => { for (const k of ['day-low', 'dark', 'inside', 'rainy', 'island']) { const r = await show(SHOTS[k]); assert.deepEqual([r.bad, r.err], [[], 0], k); assert.ok(r.calls < 40 && r.bytes < 24e6, JSON.stringify(r)); } });
test('畫面的浪高和查詢同一點差不到 1 公分：外海、離原點 40 公里、有島的岸邊', { skip }, async () => {
  for (const x of [{ env: { sea: 4 }, t: 123.4 }, { env: { sea: 6 }, at: [40000, 20, -31000], t: 1800 }, { env: { sea: 4 }, land: true, at: [900, 20, 300], t: 60 }]) { await show(x); const r = await page.evaluate((/** @type {string} */ g) => /** @type {any} */ (window).compare(g), WAVES); assert.ok(r.worst < .01 && r.used > 1500 && r.high > .5, JSON.stringify(r)); }
});
for (const kind of ['smoke', 'rain']) test(`${kind === 'smoke' ? '煙幕' : '雨區'}後面的船：查詢說看不到，畫面上也真的沒有；拿掉就看得到`, { skip }, async () => {
  await show({ env: { sea: 0, visibilityKm: 40, cloud: null }, at: [0, 12, 0], ships: [[0, 0, -1500, 90, 1.7]], live: { areas: [{ id: 'a', kind, at: [0, 0, -800], radiusM: 260, topM: 300, drift: [0, 0], blocks: ['eye', 'lock'] }] } });
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).world.sight([0, 12, 0], [0, 10, -1500], 'eye')), 0); const a = await pixels(), b = await pixels('hide'); assert.equal(differ(a, b), 0); await page.evaluate(() => { for (const c of /** @type {any} */ (window).scene.children) c.visible = true; }); const c = await pixels('clear'); assert.ok(differ(c, await pixels('hide')) > 300);
});
test('同一格畫第二個鏡頭，主畫面不變；時間往回走畫面也一樣（只看時間，沒有自己的記憶）', { skip }, async () => {
  await show(SHOTS['day-low']); const a = await pixels(); const same = await page.evaluate(() => { const w = /** @type {any} */ (window), c = w.cam.clone(); c.position.set(9000, 3000, 400); c.updateMatrixWorld(); w.r.render(w.scene, c); w.view.frame(500, w.cam); w.r.render(w.scene, w.cam); return true; }); assert.ok(same); assert.equal(differ(a, await pixels()), 0);
});
test('讓路：一小步一小步讓到底、再加回來，畫面沒有錯；收掉以後不留東西', { skip }, async () => {
  await show(SHOTS['day-low']); const r = await page.evaluate(() => { const w = /** @type {any} */ (window), k = w.view.knob, n = k.left(), was = w.view.bytes(); let g = 0; while (k.give()) { g++; w.draw(0); } const low = w.view.bytes(), full = k.takeBack(); let back = 1; while (k.takeBack() === 'done') back++; w.draw(0); const now = w.view.bytes(); w.view.dispose(); w.scene.remove(w.view.object); w.r.renderLists.dispose(); return { id: k.id, n, g, back, full, was, low, now, tex: w.r.info.memory }; });
  assert.equal(r.id, 'ocean'); assert.equal(r.g, r.n); assert.equal(r.back, r.n); assert.ok(r.low < r.was && r.now === r.was, JSON.stringify(r)); assert.ok(r.tex.textures <= 2, JSON.stringify(r.tex));
});
