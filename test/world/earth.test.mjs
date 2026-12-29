// 真的開瀏覽器畫地面：次數與三角形對預算、沒有破洞、畫的高度＝模擬的高度、彈坑打滿、存檔還原、載入釋放 10 次、圖形環境斷掉再回來。沒裝瀏覽器的地方跳過，每日全套會跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { open, SHOTS } from './page.mjs';

const it = await open().catch(e => String(e)), skip = typeof it === 'string' && `這裡開不了瀏覽器：${it.slice(0, 120)}`, page = typeof it === 'string' ? null : it.page, rings = JSON.parse(readFileSync(new URL('../../engine/core/limits.json', import.meta.url), 'utf8')).view.sceneRings;
const show = (/** @type {any} */ x) => page.evaluate((/** @type {any} */ o) => /** @type {any} */ (window).show(o), x), call = (/** @type {string} */ f, /** @type {any} */ a) => page.evaluate((/** @type {any} */ [f, a]) => /** @type {any} */ (window)[f](a), [f, a]);
/** 上限檔的彈坑名額打滿 */
const full = JSON.parse(readFileSync(new URL('../../engine/core/limits.json', import.meta.url), 'utf8')).slots?.world?.marks ?? 64, pits = (n = full, x = 0, z = 0) => Array.from({ length: n }, (_, i) => ({ id: i + 1, kind: 'crater', at: [x + 60 * Math.cos(i * 2.4) * Math.sqrt(i / n), 0, z + 60 * Math.sin(i * 2.4) * Math.sqrt(i / n)], radiusM: 4 + i % 5 * 2, depthM: 1.2 + i % 5 * .6 }));
const clear = { date: '2001-03-20', time: '10:00', sea: 0, visibilityKm: 60, cloud: null };
test.after(() => typeof it === 'string' ? undefined : it.close());

test('假島三種看法：地面一圈一次畫完，次數與三角形都在精緻檔的預設預算裡', { skip }, async t => {
  for (const [k, look] of [['pits', 'ground'], ['island', 'pass'], ['above', 'high']]) { const r = await show({ ...SHOTS[k], tier: 'fine' }), b = rings.looks[look]; assert.deepEqual([r.bad, r.err, r.ground.look], [[], 0, look]); const tris = r.ground.tris + r.things.tris, draws = r.ground.draws + r.things.draws; t.diagnostic(`${look}：三角形 ${tris}／${b.tris[2]}，繪製 ${draws}／${b.draws[2]}`); assert.ok(r.ground.draws <= 6 && draws <= b.draws[2] && tris <= b.tris[2], `${tris} ${draws}`); }
});
test('沒有破洞與縫：貼地、飛越、高空一路飛過去，邊飛邊補，背景一個像素都沒露出來', { skip }, async () => {
  await show({ land: true, lift: 150, env: clear, at: [-900, 260, 900], hdg: 45, pitch: -40, live: { marks: pits() }, size: [422, 195] });
  const path = [...Array.from({ length: 24 }, (_, i) => [-900 + i * 70, 250 + (i % 3) * 20, 900 - i * 70, 45, -40]), ...Array.from({ length: 16 }, (_, i) => [600 - i * 90, 500 + i * 60, -600 + i * 60, 225 + i * 4, -45]), ...Array.from({ length: 10 }, (_, i) => [i * 80, 3600 + i * 60, 200, 0, -75])];
  const r = await call('holes', path); assert.deepEqual(r.looks.sort(), ['ground', 'high', 'pass']); assert.equal(r.empty, 1, '地面藏起來就全是背景'); assert.equal(r.worst, 0);
});
test('畫的地面高＝模擬問的高，彈坑裡也是；離原點遠也是', { skip }, async () => {
  await show({ land: true, env: clear, at: [-60, 0, 90], up: 30, hdg: 34, pitch: -22, live: { marks: pits() } }); const a = await call('heights', 150); assert.ok(a.n > 3000 && a.dug > 100, JSON.stringify(a)); assert.ok(a.mid < .03 && a.p99 < .3, JSON.stringify(a));
  await show({ land: true, lift: 100, env: clear, at: [5600, 180, 5600], hdg: 320, pitch: -30 }); const b = await call('heights', 300); assert.ok(b.n > 1000 && b.mid < .02 && b.p99 < .1, JSON.stringify(b));
});
test('打滿彈坑：記憶體一個位元組都沒多；存檔再讀，畫面一個像素都不差', { skip }, async () => {
  const at = { land: true, env: clear, at: [-60, 0, 90], up: 30, hdg: 34, pitch: -22, size: [422, 195] }; const r = await show(at), shot = () => page.evaluate(() => { const w = /** @type {any} */ (window), g = w.r.getContext(), p = new Uint8Array(422 * 195 * 4); w.draw(9); g.readPixels(0, 0, 422, 195, g.RGBA, g.UNSIGNED_BYTE, p); let h = 5381; for (const v of p) h = Math.imul(h, 33) ^ v; return h; }), flat = await shot();
  const o = await page.evaluate((/** @type {any} */ m) => { const w = /** @type {any} */ (window), was = { ...w.r.info.memory }; for (const p of m) { w.b.live.marks.push(p); w.b.live.rev++; w.idle(0); } let n = 0; for (; n < 200 && w.view.ground.stat.waiting + (w.last === w.view.ground.stat.baked ? 0 : 1); n++) { w.last = w.view.ground.stat.baked; w.idle(1); } w.draw(1); return { bytes: w.view.bytes(), was, now: { ...w.r.info.memory }, n }; }, pits());
  assert.equal(o.bytes, r.bytes); assert.deepEqual(o.now, o.was); assert.ok(o.n < 200, '補得完'); const dug = await shot(); assert.notEqual(dug, flat);
  await show({ ...at, live: { marks: JSON.parse(JSON.stringify(pits())) } }); await page.evaluate(() => { for (let i = 0; i < 60; i++) /** @type {any} */ (window).idle(1); }); assert.equal(await shot(), dug);
});
test('同一頁載入、畫、釋放 10 次：網格、貼圖、著色器回到起點', { skip }, async () => {
  await show({ land: true, env: clear, at: [-300, 60, 300], hdg: 30, pitch: -10 });
  const o = await page.evaluate(async () => { const w = /** @type {any} */ (window), { makeWorldView } = await import('/engine/world/draw/index.js'), rings = (await (await fetch('/engine/core/limits.json')).json()).view.sceneRings; w.scene.remove(w.view.object); w.view.dispose(); w.r.renderLists.dispose(); w.r.setSize(64, 32); const log = []; for (let i = 0; i < 11; i++) { log.push({ ...w.r.info.memory, programs: w.r.info.programs.length }); w.view = makeWorldView({ kit: w.kit, setup: w.b.setup, rings }); w.scene.add(w.view.object); w.view.frame(0, w.cam, { env: w.b.env, areas: [] }); w.r.render(w.scene, w.cam); w.scene.remove(w.view.object); w.view.dispose(); w.r.renderLists.dispose(); } return log; });
  assert.deepEqual(o[10], o[1], JSON.stringify(o));
});
test('圖形環境斷掉再回來：地面整疊重算，畫面和斷掉前一樣', { skip }, async () => {
  await show({ land: true, env: clear, at: [-300, 60, 300], hdg: 30, pitch: -10, live: { marks: pits(20) }, size: [422, 195] });
  const o = await page.evaluate(async () => {
    const w = /** @type {any} */ (window), g = w.r.getContext(), look = () => { for (let i = 0; i < 40; i++) w.idle(2); w.draw(2); const p = new Uint8Array(422 * 195 * 4); g.readPixels(0, 0, 422, 195, g.RGBA, g.UNSIGNED_BYTE, p); return p; }, a = look(), x = g.getExtension('WEBGL_lose_context'), on = (/** @type {string} */ e) => new Promise(ok => w.r.domElement.addEventListener(e, ok, { once: true }));
    let e = on('webglcontextlost'); x.loseContext(); await e; e = on('webglcontextrestored'); await new Promise(ok => setTimeout(ok, 50)); x.restoreContext(); await e; w.view.restore(); const b = look(); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n++; return { n, err: g.getError() };
  }); assert.deepEqual(o, { n: 0, err: 0 });
});
// 飛越用 8 到 16 公尺一格，崖壁上差幾公尺是正常的；貼地近處要準
test('真的場景：一座小島從海灘看、從空中看，著色器沒有錯，地面高＝模擬的高；每一種東西都一次畫完', { skip }, async t => {
  for (const [k, within, most] of /** @type {const} */ ([['islet-low', 300, .3], ['islet-pass', 1500, 4], ['palms-low', 200, .3]])) { const r = await show({ ...SHOTS[k], env: { ...SHOTS[k].env, cloud: null } }); assert.deepEqual([r.bad, r.err], [[], 0], k); assert.ok(r.ground.draws <= 6 && r.things.draws <= 4, k); const a = await call('heights', within); t.diagnostic(`${k}：${JSON.stringify(a)}，建物 ${r.things.houses}、樹 ${r.things.trees}`); assert.ok(a.n > 500 && a.mid < .25 && a.p99 < most, `${k} ${JSON.stringify(a)}`); }
});
