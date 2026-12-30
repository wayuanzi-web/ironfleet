// 拍效果。用法（在 repo 根目錄）：node test/fx/shoot.mjs 輸出資料夾 [編號的正規式] [第幾秒，逗號隔開] [sea|land] [day|dusk|night] [風從哪邊吹：1 或 -1] [鏡頭拉遠幾倍]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, serve } from '../base/serve.mjs';
import { DATA } from './rig.mjs';
/** 黃昏；和舞台預設的風剛好相反的風 */
export const DUSK = { time: '17:45' }, UPWIND = [[0, 1.2 + Math.PI, 7]];
/** 開好舞台的一頁；`window.S` 是舞台 */
export async function open({ size = [844, 390], dpr = 1 } = {}) {
  const web = await serve(p => p === '/fx-ids.json' ? { body: JSON.stringify(Object.keys(DATA.table)), type: 'application/json' } : null), browser = await launch(), ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr }), page = await ctx.newPage(), bad = [];
  page.setDefaultTimeout(300000); page.on('pageerror', e => bad.push(e.stack)); page.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|Failed to load resource/.test(m.text())) bad.push(m.text().slice(0, 900)); }); await page.goto(`${web.url}/page`);
  await page.evaluate(async () => { const { stage } = await import('/test/fx/stage.js'), limits = await (await fetch('/engine/core/limits.json')).json(); window.open_ = async o => { window.S?.close(); const c = document.createElement('canvas'); c.id = 'c'; document.getElementById('c').replaceWith(c); window.S = await stage({ canvas: c, base: location.origin + '/', limits, ...o, calm: o.calm ? () => true : undefined, still: o.still ? () => true : undefined }); return window.S.notes; }; });
  return { page, bad, close: async () => { await browser.close(); await web.close(); } };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir = 'out/fx', only = '.', secs = '0.3,1,3', place = 'sea', hour = 'day', side = '1', pull = '1'] = process.argv.slice(2), w = await open(); mkdirSync(dir, { recursive: true });
  try {
    await w.page.evaluate(o => window.open_(o), { land: place === 'land', night: hour === 'night', env: { ...(hour === 'dusk' ? DUSK : {}), ...(side === '-1' ? { wind: UPWIND } : {}) } });
    for (const id of Object.keys(DATA.table)) if (new RegExp(only).test(id)) {
      await w.page.evaluate(({ id, land, pull }) => { const S = window.S; S.fx.clear(); S.id = id; const x = land ? 150 : 0, z = land ? -120 : 0, y = land ? S.ground(x, z) : 0, spec = S.D.table[id]; S.eye.at = [x, y + 8, z]; S.eye.far = Math.max(40, Math.min(900, (spec.lenM ?? (spec.lenS ?? 18) * Math.cbrt(spec.drive?.def ?? 100)) * 1.6)) * pull; const air = /flak|beehive|cluster|^trail\.(?!torpedo|wake|chain)|aircraft|balloon|funnel|fluid|star/.test(id); S.eye.at[1] = y + (air ? 25 : 8); S.h = S.fx.play(id, [x, y + (air ? 25 : /^(fire|smoke|muzzle|leak\.steam)/.test(id) ? 3 : 0), z], { seed: 7, dose: land ? { medium: air ? 'air' : 'ground', mat: 'soil' } : undefined }); S.t0 = S.snap.t; }, { id, land: place === 'land', pull: +pull });
      for (const s of secs.split(',')) { const r = await w.page.evaluate(s => { const S = window.S; while (S.snap.t < S.t0 + s - 1e-6) { const left = S.t0 + s - S.snap.t, d = Math.min(1 / 30, left); S.step(d, [], d, left - d > 0.12); } return { ...S.fx.cost, live: S.fx.stat.live }; }, +s); await w.page.screenshot({ path: join(dir, `${id}@${s}.png`) }); console.log(id, s, JSON.stringify(r)); }
      if (w.bad.length) { console.log(w.bad.slice(0, 3).join('\n')); break; }
    }
  } finally { await w.close(); }
}
