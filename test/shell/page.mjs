// 在真的瀏覽器裡開試玩頁。頁面自己的每一格關掉，改由 `run(秒)` 推：軟體畫圖一格要半秒，中間的只算不畫
import { serve } from '../base/serve.mjs';
import { files } from './demo/pack.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../base/serve.mjs';
/** @param {import('playwright').Browser} browser @param {{ scale?: number, size?: { width: number, height: number } }} [o] */
export async function open(browser, { scale = 1, size = { width: 844, height: 390 } } = {}) {
  const made = files('out/assets/'), html = readFileSync(join(ROOT, 'test/shell/demo/index.html'), 'utf8').replace('./vendor/three.module.min.js', '/node_modules/three/build/three.module.js').replace('./vendor/addons/', '/node_modules/three/examples/jsm/').replace('<script type="importmap">', '<script>window.requestAnimationFrame=(f)=>0;</script><script type="importmap">');
  const web = await serve((p) => (p === '/' ? { body: html, type: 'text/html; charset=utf-8' } : p.slice(1) in made ? { body: made[p.slice(1)], type: 'application/json' } : null)), page = await browser.newPage({ viewport: size, deviceScaleFactor: scale }), bad = [];
  page.on('pageerror', (e) => bad.push(e.stack)); page.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text()); });
  await page.goto(`${web.url}/`); await page.waitForFunction(() => window.shell?.flow.state === 'fight', null, { timeout: 60000, polling: 200 }).catch((e) => { bad.push(String(e)); });
  await page.evaluate(() => { window.frames = async (sec, dt = 0.1) => { const paint = shell.base.paint; try { shell.base.paint = () => {}; for (let n = Math.round(sec / dt); n > 0; n--) { shell.frame(dt); if (n % 10 === 0) await new Promise((r) => setTimeout(r, 0)); } } finally { shell.base.paint = paint; } }; });
  return { web, page, bad, /** 只算不畫，最後畫兩格 */ run: (sec) => page.evaluate(async (sec) => { await window.frames(sec); shell.frame(0.02); shell.frame(0.02); }, sec) };
}
