// 在真的瀏覽器裡開試玩頁。頁面自己的每一格關掉，改由 `run(秒)` 推：軟體畫圖一格要半秒，中間的只算不畫
import { serve } from '../base/serve.mjs';
import { PICK } from './content.js';
import { files } from './demo/pack.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../base/serve.mjs';
import { rows as boxes } from '../base/plane-fixture.mjs';
/** @param {import('playwright').Browser} browser @param {{ plain?: boolean, home?: boolean, bench?: boolean, legs?: boolean, scale?: number, size?: { width: number, height: number } }} [o] */
export async function open(browser, { plain = false, home = false, bench = false, legs = false, scale = 1, size = { width: 844, height: 390 } } = {}) {
  /** `legs`＝內容換成兩段的那一份（legs.js）；`plain`＝全用方塊；不然有下載的就用真的，沒下載的才用方塊 */
  const made = files('out/assets/'), list = JSON.parse(made['model.json']), need = Object.keys(list.rows).filter((id) => plain || !list.rows[id]), box = await boxes(Object.fromEntries(need.map((id) => [id, {}])));
  made['model.json'] = JSON.stringify({ ...list, rows: { ...list.rows, ...box.rows } });
  const html = readFileSync(join(ROOT, 'test/shell/demo/index.html'), 'utf8').replace('./vendor/three.module.min.js', '/node_modules/three/build/three.module.js').replace('./vendor/addons/', '/node_modules/three/examples/jsm/').replace('<script type="importmap">', '<script>window.requestAnimationFrame=(f)=>0;</script><script type="importmap">').replace('src="./test/shell/demo/main.js"', bench ? 'src="./test/shell/bench.js"' : '$&');
  const main = legs ? readFileSync(join(ROOT, 'test/shell/demo/main.js'), 'utf8').replace("from '../content.js'", "from '../legs.js'") : '';
  const web = await serve((p) => (p === '/' ? { body: html, type: 'text/html; charset=utf-8' } : legs && p === '/test/shell/demo/main.js' ? { body: main, type: 'text/javascript' } : p.slice(1) in made ? { body: made[p.slice(1)], type: 'application/json' } 
    : box.files.has(p.split('/').pop()) ? { body: box.files.get(p.split('/').pop()) } : null)), page = await browser.newPage({ viewport: size, deviceScaleFactor: scale }), bad = [], code = /** @type {Set<string>} */ (new Set());
  page.on('request', (r) => { const u = new URL(r.url()); if (/\.m?js$/.test(u.pathname)) code.add(u.pathname); });
  page.on('pageerror', (e) => bad.push(e.stack)); page.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text()); });
  await page.goto(`${web.url}/`); if (bench) return { web, page, bad }; // 外殼由測試自己開，見 bench.js
  await page.waitForFunction(() => window.app, null, { timeout: 60000, polling: 200 }).catch((e) => { bad.push(String(e)); });
  if (!home) await page.evaluate((pick) => window.app.play(pick), PICK).catch(async (e) => { await web.close(); await browser.close(); throw e; }); // 測試只看打的那一段時，直接開打
  if (!home) await page.waitForFunction(() => window.shell?.flow.state === 'fight', null, { timeout: 60000, polling: 200 }).catch((e) => { bad.push(String(e)); });
  await page.evaluate(() => { window.frames = async (sec, dt = 0.1) => { const paint = shell.base.paint; try { shell.base.paint = () => {}; for (let n = Math.round(sec / dt); n > 0; n--) { shell.frame(dt); if (n % 10 === 0) await new Promise((r) => setTimeout(r, 0)); } } finally { shell.base.paint = paint; } }; });
  return { web, page, bad, /** 抓過的程式檔 */ code, /** 只算不畫，最後畫兩格 */ run: (sec) => page.evaluate(async (sec) => { await window.frames(sec); shell.frame(0.02); shell.frame(0.02); }, sec) };
}
