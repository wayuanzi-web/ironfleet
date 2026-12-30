// 在瀏覽器裡單獨開首頁與戰役頁，不帶戰場。戰役包先在這邊組好再送過去
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openCampaign } from '../../engine/schema/index.js';
import { ROOT, serve } from '../base/serve.mjs';
const read = (/** @type {string} */ p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return undefined; } };
/** 真的戰役包；兵器檔還沒寫的，那一格就沒有 @param {string} id */
export const pack = (id) => openCampaign(read, id, ['common', 'pacific']);
const HTML = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,viewport-fit=cover"><style>html,body{margin:0;height:100%;overflow:hidden;background:#24485c}#r{position:fixed;inset:0}</style><div id="r"></div>';
const words = (/** @type {string[]} */ ...files) => Object.assign({}, ...files.map(read));
export const LANG = words('packs/common/lang/zh-TW/seats.json', 'packs/common/lang/zh-TW/ui.json', 'packs/pacific/lang/zh-TW/yamato-1945.json', 'packs/_fake/lang/zh-TW/alpha-1944.json');
/** @param {import('playwright').Browser} browser @param {{ campaigns: Record<string, any>, list: any, size?: { width: number, height: number }, scale?: number, lang?: Record<string, string>, set?: any, records?: any[], resume?: any, task?: any }} o */
export async function openPage(browser, o) {
  const web = await serve((p) => (p === '/front' ? { body: HTML, type: 'text/html; charset=utf-8' } : p === '/favicon.ico' ? { body: '', type: 'image/x-icon' } : null)), page = await browser.newPage({ viewport: o.size ?? { width: 844, height: 390 }, deviceScaleFactor: o.scale ?? 1 }), bad = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => bad.push(e.stack ?? String(e))); page.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text()); });
  await page.goto(`${web.url}/front`);
  await page.evaluate(async (o) => {
    const [{ openFront }, { openPanels }, { openSave }, type] = await Promise.all([import('/engine/shell/front/index.js'), import('/engine/padkit/panels/index.js'), import('/engine/save/index.js'), fetch('/engine/padkit/type.json').then((r) => r.json())]);
    const root = document.getElementById('r'), save = openSave({ preview: true, engine: 't', schema: 1, content: () => 'c' }), missed = []; if (o.set) save.setSettings(o.set); for (const r of o.records ?? []) save.addRecord(r);
    const panels = openPanels({ root, data: { type, lang: o.lang }, settings: () => save.settings(), onMiss: (w) => missed.push(w) });
    const w = Object.assign(window, { save, missed, orders: [], front: openFront({ root, panels, save, list: o.list, open: async (id) => o.campaigns[id], go: (x) => w.orders.push(x), settings: () => {}, ...(o.task && { task: () => ({ ...o.task, open: () => w.orders.push('task') }) }), resume: o.resume && { ...o.resume, go: () => w.orders.push('resume') } }) });
  }, { campaigns: o.campaigns, list: o.list, lang: o.lang ?? LANG, set: o.set ?? null, records: o.records ?? [], resume: o.resume ?? null, task: o.task ?? null });
  /** `force`＝灰的也按，看它說什麼 */
  const tap = (/** @type {string} */ key, force = false) => page.locator(`#r [data-key="${key}"]`).last().click({ timeout: 3000, force });
  return { web, page, bad, tap };
}
