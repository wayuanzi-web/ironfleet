// 外觀接在底座上、要真的瀏覽器才驗得到的。假模型只有船殼一種材質，身體資料由這裡給。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from './serve.mjs';
import { fixture } from './fixture.mjs';
let web, browser, fx;
before(async () => { fx = await fixture(3); web = await serve(p => { const f = fx.files.get(p.split('/').pop()); return p.startsWith('/assets/') && f ? { body: f } : null; }); browser = await launch(); });
after(async () => { await browser?.close(); await web?.close(); });
async function page(run, allow = /$^/) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 180 } }), p = await ctx.newPage(), bad = [];
  p.on('pageerror', e => bad.push(e.stack)); p.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|Failed to load resource/.test(m.text()) && !allow.test(m.text())) bad.push(m.text()); });
  await p.addInitScript(() => {
    window.start = async (rows, o = {}) => {
      const { rig, until, apart, next } = await import('/test/base/page.js'), { makeLook } = await import('/engine/base/look/index.js'), deck = [[-60, 8, 4, 3], [0, 8, 10, 9], [60, 8, 8, 7]];
      const body = { layout: { deck, funnel: [0, 16, 5, 2] }, size: { lo: [-10, -8, -60], hi: [10, 12, 60] }, zones: [{ zone: 'bow', shape: 'section', y0: -8, y1: 12, z0: -60, z1: 0 }, { zone: 'stern', shape: 'section', y0: -8, y1: 12, z0: 0, z1: 60 }] };
      const look = makeLook({ body: () => body, wind: () => ({ x: -6, y: 0, z: 2 }), ...o.look }), r = await rig({ rows, look, ...o.rig }); r.base.world(r.world);
      const zones = (bow, stern, fire = 0) => ({ bow: { state: bow >= 1 ? 'destroyed' : 'ok', hpFrac: 1 - bow, fire: bow ? fire : 0 }, stern: { state: stern >= 1 ? 'destroyed' : 'ok', hpFrac: 1 - stern, fire: stern ? fire : 0 } });
      const settle = async h => { const ok = await until(() => { r.step(); return h.every(x => x.tier !== 'far') && !r.base.stat.jobs && !r.base.background.stat.running; }); await r.run(6); return ok; };
      return { r, look, until, apart, next, zones, settle };
    };
  });
  try { await p.goto(`${web.url}/page`); const out = await p.evaluate(run, { rows: fx.rows }); assert.deepEqual(bad, []); return out; } finally { await ctx.close(); }
}

test('同型 24 台各自受損：繪製次數和 1 台一樣多，每一台看起來各是各的；船在走，白沫與煙全部一起只多兩次', async () => {
  const o = await page(async ({ rows }) => {
    const { r, look, zones, settle, apart } = await start(rows), seg = r.base.scope.open('s'), h = await seg.model('m0', 'near'); r.base.phase('s', 'fight'); r.intent = { ...r.intent, mode: 'free', on: { at: [0, 0, 0] }, offset: [0, 0, 420], look: { yaw: 0, pitch: -0.7 } };
    r.add(1, 'm0', [0, 0, 0]); await settle([h]); r.step(); const one = r.base.stat.draws;
    for (let i = 1; i < 24; i++) { r.add(i + 1, 'm0', [(i % 2 ? 1 : -1) * Math.ceil(i / 2) * 6, 0, 0]); } await r.run(3); const many = r.base.stat.draws; const clean = r.look();
    for (let i = 0; i < 24; i++) r.units.get(i + 1).zones = i % 2 ? zones(i / 24, 0, 1) : zones(0, i / 24); r.snap.t += 1; await r.run(3); const hurt = r.base.stat.draws, dirty = r.look();
    for (const u of r.units.values()) u.vel = [0, 0, -12]; await r.run(3); return { one, many, hurt, sail: r.base.stat.draws, units: look.marks.stat.units, diff: apart(clean, dirty), notes: r.notes };
  });
  assert.equal(o.many, o.one, JSON.stringify(o)); assert.equal(o.hurt, o.one); assert.equal(o.sail, o.one + 2, JSON.stringify(o)); assert.equal(o.units, 24); assert.ok(o.diff > .5, `畫面差 ${o.diff}`); assert.deepEqual(o.notes, []);
});
test('三級受損一級比一級重，只髒壞掉的那一段；修好就回到原樣；三檔切換不重編著色器', async () => {
  const o = await page(async ({ rows }) => {
    const { r, look, zones, settle, apart } = await start(rows), seg = r.base.scope.open('s'), h = await seg.model('m0', 'near'); r.base.phase('s', 'fight'); r.add(1, 'm0', [0, 0, 0]); r.intent = { ...r.intent, mode: 'free', on: { at: [0, 0, 0] }, offset: [0, 0, 85], look: { yaw: Math.PI / 2, pitch: -0.2 } }; await settle([h]);
    const u = r.units.get(1), shot = async z => { u.zones = z; r.snap.t += 1; await r.run(2); return r.look(); }, clean = await shot(zones(0, 0)), step = []; for (const k of [.35, .7, 1]) step.push(apart(clean, await shot(zones(k, 0))));
    const half = (a, b, side) => { let s = 0, n = 0; for (let y = 0; y < 18; y++) for (let x = side ? 20 : 0; x < (side ? 32 : 12); x++) { const i = (y * 32 + x) * 4; s += Math.abs(a[i] - b[i]); n++; } return s / n; }, one = await shot(zones(1, 0)), sides = [half(clean, one, 0), half(clean, one, 1)], back = apart(clean, await shot(zones(0, 0)));
    const p = r.info().programs; for (const n of [0, 1, 2]) { look.level(n); await r.run(2); } return { step, sides, back, before: p, after: r.info().programs, notes: r.notes };
  });
  assert.ok(o.step[0] > .3 && o.back < o.step[0] / 3 && o.step[1] > o.step[0] && o.step[2] > o.step[1], JSON.stringify(o.step)); assert.ok(Math.max(...o.sides) > 4 * Math.min(...o.sides), JSON.stringify(o.sides)); assert.ok(o.back < .3, `${o.back}`); assert.equal(o.after, o.before); assert.deepEqual(o.notes, []);
});
test('換場景不漏、圖形環境中斷再回來畫面一樣', async () => {
  const o = await page(async ({ rows }) => {
    const { r, look, zones, settle, apart, until } = await start(rows), log = []; let h;
    for (let i = 0; i < 4; i++) { const seg = r.base.scope.open(`s${i}`); h = [await seg.model('m0', 'near'), await seg.model('m1', 'near')]; r.units.clear(); r.add(1, 'm0', [0, 0, 0]); r.add(2, 'm1', [60, 0, -150]); r.units.get(1).zones = zones(.6, .2); r.base.phase(`s${i}`, 'fight'); await settle(h); if (i === 3) break; r.units.clear(); r.base.phase(`s${i}`, 'between'); seg.close(); r.base.store.sweep(true); await r.run(1); log.push({ ...r.info(), mem: r.base.ledger.total }); }
    r.snap.t += 1; await r.run(3); const a = r.look(), gl = r.base.view.renderer.getContext().getExtension('WEBGL_lose_context'); gl.loseContext(); await until(() => r.base.life.state === 'lost'); setTimeout(() => gl.restoreContext(), 200); await until(() => { r.step(); return r.base.life.state === 'run'; }, 9000); await settle(h); r.base.world(r.world); await r.run(20); const diff = apart(a, r.look()), bakes = look.env.bakes;
    return { log, diff, bakes, notes: r.notes };
  }, /CONTEXT_LOST|context lost/i);
  assert.deepEqual([o.log[2].geometries, o.log[2].textures], [o.log[1].geometries, o.log[1].textures], JSON.stringify(o.log)); assert.ok(Math.abs(o.log[2].mem / o.log[1].mem - 1) < .01); assert.ok(o.diff < 1.5, `畫面差 ${o.diff}`); assert.ok(o.bakes >= 2, '反射有重烘'); assert.deepEqual(o.notes, []);
});
test('關掉以後外觀自己的東西都還回去：帳本裡沒有留下外觀的帳', async () => {
  const o = await page(async ({ rows }) => {
    const { rig, until } = await import('/test/base/page.js'), out = []; for (const on of [false, true]) { document.getElementById('c').replaceWith(Object.assign(document.createElement('canvas'), { id: 'c' })); const { r } = on ? await start(rows) : { r: await rig({ rows }) }; const h = await r.base.scope.open('s').model('m0', 'near'); r.base.phase('s', 'fight'); r.add(1, 'm0', [0, 0, 0]); await until(() => { r.step(); return h.tier === 'near' && !r.base.stat.jobs && !r.base.background.stat.running && !r.base.background.stat.waiting; }); r.base.close(); out.push([...new Set(r.base.ledger.list().map(x => x.label))]); } return out;
  });
  assert.deepEqual(o[1].filter(x => !o[0].includes(x)), []);
});
