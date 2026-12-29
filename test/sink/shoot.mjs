// 拍沉沒的演出。用法（在 repo 根目錄）：node test/sink/shoot.mjs 輸出資料夾 船 沉法 片子第幾秒[:鏡位],…。要先有 out/assets（見 docs/HANDOFF-09-1-6c.md）
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, serve } from '../base/serve.mjs';
import { DATA } from '../fx/rig.mjs';
import { ships } from './load.mjs';
export async function open({ size = [844, 390], dpr = 1, models = true, ...o } = {}) {
  const all = ships({ models }), web = await serve(p => p === '/fx-ids.json' ? { body: JSON.stringify(Object.keys(DATA.table)), type: 'application/json' } : p === '/sink-ships.json' ? { body: JSON.stringify(all), type: 'application/json' } : null), browser = await launch(), ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr }), page = await ctx.newPage(), bad = [];
  page.setDefaultTimeout(400000); page.on('pageerror', e => bad.push(e.stack)); page.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|Failed to load resource/.test(m.text())) bad.push(m.text().slice(0, 1200)); }); await page.goto(`${web.url}/page`);
  await page.evaluate(async o => { const { stage } = await import('/test/sink/stage.js'), get = async f => (await fetch(f)).json(); window.S = await stage({ canvas: document.getElementById('c'), base: location.origin + '/', limits: await get('/engine/core/limits.json'), ships: await get('/sink-ships.json'), asset: f => `/out/assets/${f}`, ...o }); }, o);
  return { page, bad, close: async () => { await browser.close(); await web.close(); } };
}
/** 一艘照一種沉法沉下去，開始放映 */
export const roll = (page, ship, way, x = {}) => page.evaluate(async ({ ship, way, x }) => { const S = window.S; S.drop(); await S.load(ship); S.put(1, ship, [0, 0, 0], x.yaw ?? 0.4); for (let i = 0; i < 3; i++) S.step(1 / 60); const life = S.doom(1, way, x.verdict); if (!life) return { life }; S.step(1 / 60, true); const t = performance.now(); let got = S.sink.show(1, { brief: x.brief ?? false, hold: true }); while (S.sink.cine?.state === 'wait' && performance.now() - t < 90000) { await new Promise(r => setTimeout(r, 30)); S.step(1 / 60, true); got = S.sink.cine?.state; } const s = S.sink.ships.get(1); return { life, got, wait: Math.round(performance.now() - t), dur: S.sink.cine?.dur, ...S.sink.stat, bodies: s.rec?.bodies.length, ev: s.rec?.ev.filter(e => /mag|split|capsize|submerged|breakDone/.test(e.type)).map(e => `${e.type}@${e.t}`).join(' '), notes: S.notes.slice(-6) }; }, { ship, way, x });
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, ship, way, secs] = process.argv.slice(2), dpr = +(process.env.DPR ?? 1), w = await open({ dpr, night: !!process.env.NIGHT }); mkdirSync(dir, { recursive: true });
  try {
    console.log(JSON.stringify(await roll(w.page, ship, way)));
    for (const [s, eye] of secs.split(',').map(x => x.split(':'))) {
      const r = await w.page.evaluate(async ({ s, eye }) => { const S = window.S; S.sink.eye(eye ?? null); while (S.sink.cine.f < s - 1e-6) { const left = s - S.sink.cine.f, d = Math.min(1 / 20, left); S.step(d, left - d > 0.1); } S.step(1e-4); await new Promise(r => requestAnimationFrame(r)); S.step(1e-4); return { f: S.sink.cine.f, shot: S.sink.cine.shot, say: S.sink.cine.say, ms: +S.frameMs.toFixed(0), draws: S.sink.stat.draws, all: S.base.stat.draws, fx: S.fx?.cost.particles }; }, { s: +s, eye }); await w.page.screenshot({ path: join(dir, `${ship}-${way}-${s}${eye ? `-${eye}` : ''}.png`) }); console.log(s, JSON.stringify(r)); if (w.bad.length) { console.log(w.bad.slice(0, 3).join('\n')); break; }
    }
  } finally { await w.close(); }
}
