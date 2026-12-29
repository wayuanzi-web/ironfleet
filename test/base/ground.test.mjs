// 底座接上真的場景：記帳有場景這一筆、最細的那一份只給一個時貼著地面看就給場景、換場景時舊的放乾淨。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from './serve.mjs';
import { fixture } from './fixture.mjs';
let web, browser, fx;
before(async () => { fx = await fixture(3); web = await serve(p => { const f = fx.files.get(p.split('/').pop()); return p.startsWith('/assets/') && f ? { body: f } : null; }); browser = await launch(); });
after(async () => { await browser?.close(); await web?.close(); });
async function page(run, arg = {}) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 180 } }), p = await ctx.newPage(), bad = []; p.on('pageerror', e => bad.push(e.stack)); p.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|Failed to load resource/.test(m.text())) bad.push(m.text()); });
  try { await p.goto(`${web.url}/page`); const out = await p.evaluate(run, { rows: fx.rows, ...arg }); assert.deepEqual(bad, []); return out; } finally { await ctx.close(); }
}
/** 一座假島，一台停在岸邊的陸上，一台在外海 */
const scene = async ({ rows, tier }) => {
  const { rig, until } = await import('/test/base/page.js'), { makeWorld } = await import('/engine/world/index.js'), { makeWorldView } = await import('/engine/world/draw/index.js'), { battle, island } = await import('/engine/world/test/island.js');
  const L = (await (await fetch('/engine/core/limits.json')).json()).view.sceneRings, r = await rig({ rows, tier }), b = battle({ env: { cloud: null } }), kit = makeWorld({ terrain: island() }), view = makeWorldView({ kit, setup: b.setup, rings: L, tier }), row = () => r.base.ledger.list().filter(x => x.label === '場景與海').map(x => x.bytes);
  const seg = r.base.scope.open('chain').open('seg'), h = await seg.model('m0', 'close'), top = kit.ground.bare(0, 0); r.add(1, 'm0', [0, top + 3, 0]); r.snap.world = b.live; r.snap.worldRev = 1; r.snap.env = b.env; r.snap.areas = []; r.base.world(view); r.base.phase('s', 'fight'); r.intent.offset = [0, 8, 70];
  await until(() => { r.step(); return h.tier === 'close' && !r.base.stat.jobs; }); await r.run(4); const land = { up: r.base.models.all.get('m0').closeUp.size > 0, near: view.near(), look: view.ground.stat.look, fine: view.ground.reachOf(r.base.view.cam)[1] > 0, booked: row(), bytes: view.bytes() };
  r.units.clear(); r.add(1, 'm0', [5000, 30, 5000]); await until(() => { r.step(); return h.tier === 'close' && !r.base.stat.jobs; }); await r.run(80); const sea = { up: r.base.models.all.get('m0').closeUp.size > 0, near: view.near(), fine: view.ground.reachOf(r.base.view.cam)[1] > 0 };
  r.base.world(null); view.dispose(); return { land, sea, after: row(), notes: r.notes };
};
test('標準檔：最細的只給一個。貼著地面看給場景，兵器近景先讓；到了海上換給兵器', async () => {
  const o = await page(scene, { tier: 'standard' }); assert.deepEqual([o.land.look, o.land.near, o.land.fine, o.land.up], ['ground', true, true, false], JSON.stringify(o)); assert.deepEqual([o.sea.near, o.sea.fine, o.sea.up], [false, false, true], JSON.stringify(o)); assert.deepEqual(o.land.booked, [o.land.bytes]); assert.deepEqual(o.after, []); assert.deepEqual(o.notes, []);
});
test('自動檔：有餘裕，場景近圈和兵器近景都給', async () => { const o = await page(scene, { tier: 'auto' }); assert.deepEqual([o.land.near, o.land.fine, o.land.up], [true, true, true], JSON.stringify(o)); assert.deepEqual(o.after, []); });
