// 開測試小畫面：起一個只給本機的伺服器、開一個瀏覽器。用法（在 repo 根目錄）：node test/world/page.mjs 輸出資料夾 [只拍名字符合的，正規式] [倍率]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), TYPE = /** @type {Record<string, string>} */ ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' });
const HTML = '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#000}canvas{display:block}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><script type="module" src="/engine/world/test/view.js"></script>';
/** @returns {Promise<{ page: any, close: () => Promise<void> }>} 沒有瀏覽器就丟例外 */
export async function open({ dpr = 1 } = {}) {
  const { chromium } = await import('playwright'), browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const server = createServer((q, a) => { const p = normalize(decodeURIComponent((q.url ?? '/').split('?')[0])); if (p === '/') return void a.writeHead(200, { 'content-type': 'text/html' }).end(HTML); try { a.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(join(root, p))); } catch { a.writeHead(404).end(); } });
  await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(null))); const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: dpr }); page.setDefaultTimeout(300000);
  const errors = /** @type {string[]} */ ([]); page.on('pageerror', e => errors.push(String(e))); await page.goto(`http://127.0.0.1:${/** @type {any} */ (server.address()).port}/`); await page.waitForFunction('window.ready', null, { timeout: 30000 }).catch(() => { throw new Error('小畫面沒有起來：' + errors.join('；')); });
  return { page, close: async () => { await browser.close(); server.close(); } };
}
const cloud = { cover: .45, baseM: 900, topM: 2300, holes: 0 }, full = { cover: 1, baseM: 1200, topM: 2200, holes: 3 }, rain = { id: 'r', kind: 'rain', at: [900, 0, -3800], radiusM: 1100, topM: 900, drift: [0, 0], blocks: ['eye', 'lock'] }, smoke = { id: 's', kind: 'smoke', at: [-260, 0, -900], radiusM: 170, topM: 170, drift: [0, 0], blocks: ['eye', 'lock'] };
const E = (/** @type {any} */ x = {}) => ({ date: '2001-03-20', time: '09:30', sea: 3, visibilityKm: 40, cloud, wind: [[0, 1.2, 8]], ...x }), sea = { world: { latLon: [15, 165] } };
const TANA = '/packs/pacific/terrain/tanambogo-1942', LUNGA = '/packs/pacific/terrain/lunga-1942', PEARL = '/packs/pacific/terrain/pearl-harbor-1941';
/** 以（x, z）為中心撒 `n` 個彈坑 */
const pits = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ n, wide = 60) => Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = wide * Math.sqrt((i + .5) / n), big = 3 + (i * 7 % 5) * 1.3; return { id: i + 1, kind: 'crater', at: [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], radiusM: big, depthM: big * .32 }; });
/** 名字 → 畫面 */
export const SHOTS = /** @type {Record<string, any>} */ ({
  'day-low': { ...sea, env: E(), at: [0, 9, 0], hdg: 20, pitch: -1, ships: [[70, 0, -330, 60]] }, 'day-high': { ...sea, env: E(), at: [0, 4200, 0], hdg: 60, pitch: -14 }, 'day-mid': { ...sea, env: E(), at: [0, 420, 0], hdg: 90, pitch: -8, ships: [[900, 0, -30, 30]] },
  dawn: { ...sea, env: E({ time: '06:15', sea: 2 }), at: [0, 14, 0], hdg: 85, pitch: 2, ships: [[420, 0, -60, 10]] }, dusk: { ...sea, env: E({ time: '17:35' }), at: [0, 120, 0], hdg: 275, pitch: 0 }, moon: { ...sea, env: E({ time: '23:00', moon: 1, cloud: { ...cloud, cover: .25 } }), at: [0, 14, 0], hdg: 120, pitch: 6, ships: [[330, 0, 190, 20]] }, dark: { ...sea, env: E({ time: '00:30', moon: 0, cloud: null }), at: [0, 14, 0], hdg: 20, pitch: 6, ships: [[70, 0, -330, 60]] },
  over: { ...sea, env: E({ cloud: full, visibilityKm: 18, sea: 5 }), at: [0, 14, 0], hdg: 10, pitch: 3, ships: [[70, 0, -430, 60]] }, holes: { ...sea, env: E({ cloud: { ...full, holes: 6 } }), at: [0, 6500, 7000], hdg: 0, pitch: -30 }, inside: { ...sea, env: E({ cloud: full }), at: [0, 1500, 0], hdg: 0, pitch: 0, ships: [[30, 1490, -120, 60, .3], [30, 1490, -900, 60]] }, storm: { ...sea, env: E({ sea: 6, visibilityKm: 9, cloud: full }), at: [0, 16, 0], hdg: 40, pitch: 0, ships: [[260, 0, -330, 60]] },
  squall: { ...sea, env: E(), live: { areas: [rain, smoke] }, at: [0, 30, 0], hdg: 0, pitch: 1, ships: [[-120, 0, -560, 80], [-420, 0, -1240, 90], [900, 0, -1700, 30]] }, rainy: { ...sea, env: E({ cloud: full }), live: { areas: [{ ...rain, at: [0, 0, 0] }] }, at: [0, 14, 0], hdg: 0, pitch: 0, ships: [[20, 0, -40, 90, .2], [60, 0, -800, 60]] }, smoky: { ...sea, env: E(), live: { areas: [smoke] }, at: [-900, 260, -500], hdg: 58, pitch: -10 },
  island: { land: true, env: E(), at: [-1700, 260, 1500], hdg: 48, pitch: -7 }, beach: { land: true, env: E({ sea: 2 }), at: [-1120, 6, 560], hdg: 50, pitch: 0 }, above: { land: true, env: E(), at: [0, 3000, 2600], hdg: 0, pitch: -42 },
  sand: { land: true, env: E({ sea: 3 }), at: [-740, 0, 60], up: 3, hdg: 190, pitch: -6 }, pits: { land: true, env: E(), at: [-150, 0, 260], up: 14, hdg: 40, pitch: -14, live: { marks: pits(150, -30, 24) } }, hill: { land: true, env: E(), at: [-250, 0, 300], up: 40, hdg: 55, pitch: -8, live: { marks: pits(120, 0, 16) } },
  crater: { land: true, env: E({ time: '08:00' }), at: [-330, 0, 330], up: 3, hdg: 45, pitch: -9, live: { marks: pits(-318, 318, 12, 14) } },
  'islet-low': { from: TANA, env: E({ sea: 2 }), at: [-330, 0, -60], up: 3, hdg: 20, pitch: -1 }, 'islet-pass': { from: TANA, env: E({ sea: 2 }), at: [-900, 220, 200], hdg: 65, pitch: -12, live: { marks: pits(-190, -230, 20, 90), props: [{ id: 0, state: 'destroyed', hp: 0 }] } }, 'islet-shore': { from: TANA, env: E({ sea: 3, time: '08:00' }), at: [-150, 0, -180], up: 2.2, hdg: 300, pitch: -3 }, 'palms-low': { from: LUNGA, env: E(), at: [900, 0, -60], up: 4, hdg: 100, pitch: 0 }, 'palms-pass': { from: LUNGA, env: E(), at: [-1500, 420, -1500], hdg: 140, pitch: -12 }, harbor: { from: PEARL, env: E(), at: [3500, 900, 3500], hdg: 320, pitch: -14 },
});
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir = 'out/world', only = '', k = '1'] = process.argv.slice(2), { page, close } = await open({ dpr: Number(k) }); mkdirSync(dir, { recursive: true });
  try { for (const [name, x] of Object.entries(SHOTS)) if (new RegExp(only).test(name)) { const t = Date.now(), r = await page.evaluate((/** @type {any} */ o) => /** @type {any} */ (window).show(o), { ...x, dpr: Number(k) }); await page.screenshot({ path: join(dir, `${name}.png`) }); console.log(name, JSON.stringify(r), `${Date.now() - t}ms`); if (r.bad.length) break; } } finally { await close(); }
}
