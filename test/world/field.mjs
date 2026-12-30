// 拍地面的圖，也給 earth.test.mjs 開頁用。用法（在 repo 根目錄）：node test/world/field.mjs 輸出資料夾 [只拍名字符合的，正規式] [倍率]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open as page0 } from './page.mjs';

/** @param {{ dpr?: number }} [o] */
export async function open(o) { const v = await page0(o); await v.page.evaluate(() => import(/** @type {any} */ ('/engine/world/test/field.js'))); return v; }
const cloud = { cover: .45, baseM: 900, topM: 2300, holes: 0 }, E = (/** @type {any} */ x = {}) => ({ date: '2001-03-20', time: '09:30', sea: 3, visibilityKm: 40, cloud, wind: [[0, 1.2, 8]], ...x });
const TANA = '/packs/pacific/terrain/tanambogo-1942', LUNGA = '/packs/pacific/terrain/lunga-1942', PEARL = '/packs/pacific/terrain/pearl-harbor-1941';
/** 以（x, z）為中心撒 `n` 個彈坑 */
const pits = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ n, wide = 60) => Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = wide * Math.sqrt((i + .5) / n), big = 3 + (i * 7 % 5) * 1.3; return { id: i + 1, kind: 'crater', at: [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], radiusM: big, depthM: big * .32 }; });
/** 名字 → 畫面；沒寫 `from` 的是假島 */
export const SHOTS = /** @type {Record<string, any>} */ ({
  island: { env: E(), at: [-1700, 260, 1500], hdg: 48, pitch: -7 }, beach: { env: E({ sea: 2 }), at: [-1120, 6, 560], hdg: 50, pitch: 0 }, above: { env: E(), at: [0, 3000, 2600], hdg: 0, pitch: -42 },
  sand: { env: E({ sea: 3 }), at: [-740, 0, 60], up: 3, hdg: 190, pitch: -6 }, pits: { env: E(), at: [-150, 0, 260], up: 14, hdg: 40, pitch: -14, live: { marks: pits(150, -30, 24) } }, hill: { env: E(), at: [-250, 0, 300], up: 40, hdg: 55, pitch: -8, live: { marks: pits(120, 0, 16) } },
  crater: { env: E({ time: '08:00' }), at: [-330, 0, 330], up: 3, hdg: 45, pitch: -9, live: { marks: pits(-318, 318, 12, 14) } },
  'islet-low': { from: TANA, env: E({ sea: 2 }), at: [-330, 0, -60], up: 3, hdg: 20, pitch: -1 }, 'islet-pass': { from: TANA, env: E({ sea: 2 }), at: [-900, 220, 200], hdg: 65, pitch: -12, live: { marks: pits(-190, -230, 20, 90), props: [{ id: 0, state: 'destroyed', hp: 0 }] } }, 'islet-shore': { from: TANA, env: E({ sea: 3, time: '08:00' }), at: [-150, 0, -180], up: 2.2, hdg: 300, pitch: -3 }, 'palms-low': { from: LUNGA, env: E(), at: [900, 0, -60], up: 4, hdg: 100, pitch: 0 }, 'palms-pass': { from: LUNGA, env: E(), at: [-1500, 420, -1500], hdg: 140, pitch: -12 }, harbor: { from: PEARL, env: E(), at: [3500, 900, 3500], hdg: 320, pitch: -14 },
});
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir = 'out/field', only = '', k = '1'] = process.argv.slice(2), { page, close } = await open({ dpr: Number(k) }); mkdirSync(dir, { recursive: true });
  try { for (const [name, x] of Object.entries(SHOTS)) if (new RegExp(only).test(name)) { const r = await page.evaluate((/** @type {any} */ o) => /** @type {any} */ (window).show(o), { ...x, dpr: Number(k) }); await page.screenshot({ path: join(dir, `${name}.png`) }); console.log(name, JSON.stringify(r)); if (r.bad.length) break; } } finally { await close(); }
}
