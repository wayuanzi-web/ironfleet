// 掉了的零件接在真的畫面上：底座照快照畫，沒掉、掉了、倒回、清掉重讀，畫的面數都要對；影子與小窗也一起。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from './serve.mjs';
import { fixture } from './fixture.mjs';
let web, browser, fx;
before(async () => { fx = await fixture(1); web = await serve(p => { const f = fx.files.get(p.split('/').pop()); return p.startsWith('/assets/') && f ? { body: f } : null; }); browser = await launch(); });
after(async () => { await browser?.close(); await web?.close(); });
test('打壞那一區：砲塔和一段欄杆當格就不見；倒回當格又在；換一個全新的狀態讀進來，第一格就對；另一艘不受影響', async () => {
  const p = await browser.newPage({ viewport: { width: 320, height: 180 } }), bad = []; p.on('pageerror', e => bad.push(e.stack)); await p.goto(`${web.url}/page`);
  const o = await p.evaluate(async rows => {
    const { rig, until } = await import('/test/base/page.js'), { makeLook } = await import('/engine/base/look/index.js'), box = { at: [0, 10, -30], lo: [-4, 8, -45], hi: [4, 12, -25] };
    const body = { size: { lo: [-10, -8, -60], hi: [10, 12, 60] }, zones: [{ zone: 'bow', shape: 'section', y0: -8, y1: 12, z0: -60, z1: 0 }], drops: { turret: { zone: 'bow', nodes: ['turret_1'], when: 1, ...box }, rail: { zone: 'bow', mounts: ['rail#1'], when: .5, ...box } } };
    const look = makeLook({ body: () => body }), r = await rig({ rows, look }); r.base.world(r.world); const h = await r.base.scope.open('s').model('m0', 'near'); r.base.phase('s', 'fight');
    const zones = hpFrac => ({ bow: { state: hpFrac > 0 ? 'ok' : 'destroyed', hpFrac, fire: 0 } }); r.intent = { ...r.intent, mode: 'free', on: { at: [0, 0, 0] }, offset: [0, 40, 300], look: { yaw: 0, pitch: -.1 } }; r.add(1, 'm0', [0, 0, 0]); r.units.get(1).zones = zones(1);
    await until(() => { r.step(); return h.tier !== 'far' && !r.base.stat.jobs && !r.base.background.stat.running; }); await r.run(40);
    const seen = z => { r.units.get(1).zones = z; r.step(); return r.base.view.renderer.info.render.triangles; }, out = { whole: seen(zones(1)), half: seen(zones(.4)), dead: seen(zones(0)), halfBack: seen(zones(.4)), back: seen(zones(1)) };
    r.units.get(1).zones = zones(0); look.clear(); out.load = seen(structuredClone(zones(0))); look.clear(); out.loadWhole = seen(zones(1));
    r.add(2, 'm0', [60, 0, 0]); r.units.get(2).zones = zones(1); await r.run(40); out.two = seen(zones(1)); out.twoOne = seen(zones(0)); return out;
  }, fx.rows); await p.close(); assert.deepEqual(bad, []);
  const s = JSON.stringify(o); assert.ok(o.dead < o.half && o.half < o.whole, s); assert.equal(o.halfBack, o.half, s); assert.equal(o.back, o.whole, s); assert.equal(o.load, o.dead, s); assert.equal(o.loadWhole, o.whole, s); assert.equal(o.two - o.twoOne, o.whole - o.dead, s);
});
