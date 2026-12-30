// 拍飛機散成自己的塊。用法（在 repo 根目錄）：先 npm run models -- build 代號，再 node test/fx/own.mjs 輸出資料夾 代號 [自己的塊 own|通用外形 plain] [day|dusk|night] [第幾秒，逗號隔開] [bare＝只看塊，不畫火與煙]。環境變數 DPR 放大、PULL 鏡頭拉遠幾倍
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { launch, serve } from '../base/serve.mjs';
import { DATA, ROOT } from './rig.mjs';
import { DUSK } from './shoot.mjs';
/** 模型裡的起落架與艙門收到底是幾度：兩頭裡不是 0 的那一頭 */
const up = file => { const b = readFileSync(join(ROOT, 'out/assets', file)), J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); return Object.fromEntries(J.nodes.filter(n => /^(gear|door)/.test(n.name) && n.extras?.axis).map(n => [n.name, (n.extras.max || n.extras.min) * (Math.abs(n.extras.axis[1]) > 0.7 ? -1 : 1)])); };
const json = f => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
/** 建好的飛機：清單在 out/models，兵器資料在各包的 units */
export function planes() {
  const dir = join(ROOT, 'out/models'), out = {}; if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) { const j = json(`out/models/${f}`), [pack, id] = j.ref.split('.'), at = `packs/${pack}/units/${id}`; if (j.type !== 'air' || !existsSync(join(ROOT, at, 'hull.json'))) continue; const unit = json(`${at}/unit.json`); out[id] = { row: { flags: j.meta.flags, ...j.index }, hull: json(`${at}/hull.json`), unit: { ...unit, ...(id === 'fa18e' ? {} : { prop: {} }) }, up: up(j.index.layers.near.file) }; }
  return out;
}
export async function open({ size = [960, 540], dpr = 1, ...o } = {}) {
  const all = planes(), web = await serve(p => p === '/fx-ids.json' ? { body: JSON.stringify(Object.keys(DATA.table)), type: 'application/json' } : p === '/planes.json' ? { body: JSON.stringify(all), type: 'application/json' } : null), browser = await launch(), ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr }), page = await ctx.newPage(), bad = [];
  page.setDefaultTimeout(400000); page.on('pageerror', e => bad.push(e.stack)); page.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|Failed to load resource/.test(m.text())) bad.push(m.text().slice(0, 1200)); }); await page.goto(`${web.url}/page`);
  await page.evaluate(async o => { const { stage } = await import('/test/fx/own-stage.js'), get = async f => (await fetch(f)).json(); window.S = await stage({ canvas: document.getElementById('c'), base: location.origin + '/', limits: await get('/engine/core/limits.json'), planes: await get('/planes.json'), asset: f => `/out/assets/${f}`, ...o }); }, o);
  return { page, bad, all, close: async () => { await browser.close(); await web.close(); } };
}
/** 一架往前飛、往左傾、機身中後段中彈，散開；鏡頭跟著機身 */
export const fly = (page, type) => page.evaluate(async type => {
  const S = window.S, tier = await S.load(type), s = Math.sin(0.2), c = Math.cos(0.2), long = S.base.models.all.get(type).levels[0].radius; S.u = S.put(1, type, [0, 420, 0], [0, -6, -105], [0, 0, s, c], (u, t, dt) => { if (u.life !== 'dying') return; u.vel[1] -= 5 * dt; const k = 0.5 * dt, q = u.rot; u.rot = [q[0] - k * 0.25 * q[3], q[1] + k * 0.12 * q[3], q[2] + k * 0.7 * q[3], q[3] - k * 0.7 * q[2]]; const l = Math.hypot(...u.rot); u.rot = u.rot.map(v => v / l); });
  S.look = () => { const p = S.u.pos, t = Math.max(0, S.snap.t - S.t0); Object.assign(S.eye, { at: [p[0], p[1] - 0.6 * t, p[2] + (2 + 5 * t) * long / 9], far: long * (2.3 + 1.1 * t), yaw: 1.05, pitch: -0.2, fov: 50 }); }; S.t0 = 1e9; for (let i = 0; i < 12; i++) { S.look(); S.step(1 / 60); await new Promise(r => setTimeout(r, 0)); } return tier;
}, type);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir = 'out/fx-own', type = 'fa18e', how = 'own', hour = 'day', secs = '-1,0,0.12,0.4,1,2', bare = ''] = process.argv.slice(2), dpr = +(process.env.DPR ?? 1), w = await open({ dpr, own: how !== 'plain', env: hour === 'dusk' ? DUSK : hour === 'night' ? { time: '22:00', moon: 0.6 } : {} }); mkdirSync(dir, { recursive: true });
  try {
    console.log(type, await fly(w.page, type)); await w.page.evaluate(({ b, pull }) => { const S = window.S, look = S.look; S.look = () => { look(); S.eye.far *= pull; }; S.bare = b; window.S.look(); window.S.step(0); }, { b: !!bare, pull: +(process.env.PULL ?? 1) }); const shots = [];
    for (const sec of secs.split(',').map(Number)) {
      const r = await w.page.evaluate(sec => { const S = window.S; if (sec >= 0 && S.t0 > 1e8) { const z = S.u.zones; for (const k of Object.keys(z)) if (/^(rear|fuelAft|engineL|wingL|fuelL)$/.test(k)) z[k] = { state: 'destroyed', hpFrac: 0, fire: 0.7 }; else if (/^(body|wingtipL|engineR|finL|stabL)$/.test(k)) z[k] = { state: 'suppressed', hpFrac: 0.45, fire: 0.2 }; S.t0 = S.snap.t; S.burst(1); S.look(); S.step(0); } while (S.snap.t < S.t0 + sec - 1e-6 && sec >= 0) { const left = S.t0 + sec - S.snap.t, d = Math.min(1 / 60, left); S.look(); S.step(d, left - d > 0.12); } const i = S.base.stat; return { draws: i.draws, tris: i.tris, wrecks: S.fx.stat.wrecks, fx: S.fx.cost, notes: S.notes.slice(-2) }; }, sec);
      shots.push(await w.page.screenshot()); console.log(sec, JSON.stringify(r));
    }
    const cols = Math.min(3, shots.length), W = 960 * dpr, H = 540 * dpr; await sharp({ create: { width: W * cols, height: H * Math.ceil(shots.length / cols), channels: 3, background: '#000' } }).composite(shots.map((input, i) => ({ input, left: W * (i % cols), top: H * Math.floor(i / cols) }))).jpeg({ quality: 88 }).toFile(join(dir, `${type}-${how}-${hour}${bare && '-bare'}.jpg`)); if (w.bad.length) console.log(w.bad.slice(0, 3).join('\n'));
  } finally { await w.close(); }
}
