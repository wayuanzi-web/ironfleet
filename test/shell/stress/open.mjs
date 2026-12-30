// 在真的瀏覽器裡開壓力測試頁，測試與看圖用。模型：下載過的用真的，`plain` 全用方塊
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, serve } from '../../base/serve.mjs';
import { files } from './pack.mjs';
/** @param {import('playwright').Browser} browser @param {{ plain?: boolean, size?: { width: number, height: number }, scale?: number }} [o] */
export async function open(browser, { plain = false, size = { width: 844, height: 390 }, scale = 1 } = {}) {
  const { made, blocks } = await files('out/assets/'), m = JSON.parse(made['model.json']); for (const id in m.rows) if (plain || !m.rows[id]) if (!m.own.includes(m.rows[id]?.layers.near.file)) m.rows[id] = { ...m.rows[m.small], id };
  made['model.json'] = JSON.stringify(m); const html = readFileSync(join(ROOT, 'test/shell/stress/index.html'), 'utf8').replace('./vendor/three.module.min.js', '/node_modules/three/build/three.module.js').replace('./vendor/addons/', '/node_modules/three/examples/jsm/');
  const web = await serve((/** @type {string} */ p) => (p === '/' ? { body: html, type: 'text/html; charset=utf-8' } : p.slice(1) in made ? { body: /** @type {any} */ (made)[p.slice(1)], type: 'application/json' } : p.startsWith('/blocks/') && blocks.has(p.slice(8)) ? { body: blocks.get(p.slice(8)) } : null));
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: scale }), bad = /** @type {string[]} */ ([]); page.on('pageerror', (e) => bad.push(e.stack ?? String(e))); page.on('console', (x) => { if (/error|warning/.test(x.type())) bad.push(x.text()); });
  const ready = async () => { await page.waitForFunction(() => /** @type {any} */ (window).stress, null, { timeout: 60000, polling: 200 }); }; await page.goto(`${web.url}/`); await ready(); return { web, page, bad, ready };
}
