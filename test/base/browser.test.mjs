// 要真的瀏覽器才驗得到的：只開一個瀏覽器，一條一條跑。畫面用軟體算，所以這裡的速度不代表手機。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from './serve.mjs';
import { fixture } from './fixture.mjs';
let web, browser, fx, rule = () => null;
before(async () => { fx = await fixture(11); web = await serve((p, q) => { const x = rule(p, q); if (x) return x; const f = fx.files.get(p.split('/').pop()); if (p.startsWith('/assets/') && f) return { body: f }; if (p === '/sw.js') return { body: sw(), type: 'text/javascript' }; return null; }); browser = await launch(); });
after(async () => { await browser?.close(); await web?.close(); });
let shellFiles = [];
const sw = () => `import { install } from '/engine/base/offline/worker.js'; install(self, { version: 'test', files: ${JSON.stringify(shellFiles)} });`;
/** 開一頁跑一段程式；頁面丟的錯、顯示卡的警告都算不過 */
async function page(run, { allow = /$^/, ...arg } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 180 } }), p = await ctx.newPage(), bad = [];
  p.on('pageerror', e => bad.push(e.stack)); p.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|Failed to load resource/.test(m.text()) && !allow.test(m.text())) bad.push(m.text()); });
  try { await p.goto(`${web.url}/page`); web.hits.length = 0; const out = await p.evaluate(run, { rows: fx.rows, ...arg }); assert.deepEqual(bad, []); return out; } finally { await ctx.close(); rule = () => null; }
}
const hits = () => new Set(web.hits.filter(h => h.startsWith('/assets/')).map(h => h.split('/').pop())), L = (id, k) => { const l = fx.rows[id].layers[k]; return Array.isArray(l) ? l.map(x => x.file) : l.file; };

test('開打前只下載遠層（自己那一台多一層）；開打後才在背景補平常層、原尺寸貼圖、近景；補上時最長一格 ≤100 毫秒', async () => {
  const own = L('m0', 'near'); let early, now; rule = p => { if (p === '/fight') early = hits(); else if (p === '/more') now = hits(); else return null; return { body: '1' }; };
  // 別的程式搶處理器只會讓時間變長，不會變短：補三次，取最順的那一次
  const o = await page(async ({ rows, own }) => {
    const { rig, until } = await import('/test/base/page.js'), r = await rig({ rows }), chain = r.base.scope.open('chain'), seg = chain.open('seg');
    r.base.plan({ chain: 'c', before: { bytes: 0, files: [own] }, batches: [] }); const h = []; for (const id of ['m0', 'm1', 'm2']) h.push(await seg.model(id, 'close'));
    const first = h.map(x => x.tier), pts = h[0].points.has('muzzle_1'); r.add(1, 'm0', [0, 0, 0]); r.add(2, 'm1', [90, 0, -200]); r.add(3, 'm2', [-200, 0, -700]); await fetch('/fight');
    r.step(); const boxes = r.base.stat.boxes, worst = []; r.worst = 0; r.base.phase('seg', 'fight'); r.intent.offset = [0, 6, 75]; const ok = await until(() => { r.step(); return h.every(x => x.tier !== 'far') && h[0].tier === 'close' && !r.base.stat.jobs; });
    await r.run(30); worst.push(r.worst); const tiers = h.map(x => x.tier); await fetch('/more');
    for (const id of ['m3', 'm4']) { const g = await seg.model(id, 'near'); r.add(2, id, [90, 0, -200]); r.step(); r.worst = 0; await until(() => { r.step(); return g.tier === 'near' && !r.base.stat.jobs; }); await r.run(10); worst.push(r.worst); }
    return { first, pts, boxes, ok, tiers, worst, notes: r.notes };
  }, { own });
  assert.deepEqual(early, new Set([own, ...['m0', 'm1', 'm2'].map(i => L(i, 'far')), fx.rows.m0.tex.half['hull-col'].file])); assert.deepEqual(o.first, ['near', 'far', 'far']); assert.ok(o.pts); assert.equal(o.boxes, 0);
  assert.ok(o.ok, JSON.stringify(o)); for (const f of [L('m1', 'near'), L('m2', 'near'), ...L('m0', 'close'), fx.rows.m0.tex.full['hull-col'].file]) assert.ok(now.has(f)); assert.ok(!now.has(L('m0', 'wreck')), '沒有人要殘骸就不抓');
  assert.deepEqual(o.tiers, ['close', 'near', 'near'], '近景預設同時只有一種模型'); assert.ok(Math.min(...o.worst) <= 100, `最長一格 ${o.worst} 毫秒`); assert.deepEqual(o.notes, []);
});

test('連續換 10 次場景：網格、貼圖、帳本回到起點', async () => {
  const o = await page(async ({ rows }) => {
    const { rig, until } = await import('/test/base/page.js'), r = await rig({ rows }), chain = r.base.scope.open('chain'), log = []; r.base.world(r.world); await chain.model('m0', 'near');
    for (let i = 0; i < 11; i++) {
      const seg = chain.open('seg'), id = `m${1 + i % 10}`; await seg.model('m0', 'near'); const h = await seg.model(id, 'close'); r.units.clear(); r.add(1, 'm0', [0, 0, 0]); r.add(2, id, [60, 0, -150]);
      r.base.phase(`s${i}`, 'fight'); await until(() => { r.step(); const b = r.base.background.stat; return h.tier !== 'far' && !r.base.stat.jobs && !b.running && !b.waiting; }); await r.run(4); r.base.phase(`s${i}`, 'between'); seg.close(); r.base.store.sweep(true); await r.run(1, {}); log.push({ ...r.info(), mem: r.base.ledger.total });
    }
    return log;
  });
  assert.deepEqual([o.at(-1).geometries, o.at(-1).textures], [o[0].geometries, o[0].textures], JSON.stringify(o)); assert.ok(Math.abs(o.at(-1).mem / o[0].mem - 1) <= 0.01);
});

test('圖形環境中斷：畫面停住並存檔，8 秒內回來，每一層都在、畫面和中斷前一樣', async () => {
  const o = await page(async ({ rows }) => {
    const { rig, until, apart } = await import('/test/base/page.js'); let held = 0; const r = await rig({ rows, life: { hold: () => { held++; return () => held--; } } }), seg = r.base.scope.open('chain').open('seg'); r.base.world(r.world);
    const h = [await seg.model('m0', 'near'), await seg.model('m1', 'near')]; r.add(1, 'm0', [0, 0, 0]); r.add(2, 'm1', [60, 0, -150]); r.base.phase('s', 'fight'); r.base.tell({ target: 2 }); await until(() => { r.step(); return h.every(x => x.tier === 'near') && !r.base.stat.jobs; }); await r.run(20);
    const a = r.look(), blank = apart(a, a.map((_, i) => a[i % 4])), info = r.info(), ext = r.base.view.renderer.getContext().getExtension('WEBGL_lose_context'), t = performance.now();
    ext.loseContext(); await until(() => r.base.life.state === 'lost'); const mid = { held, saves: [...r.saves] }; r.step(); setTimeout(() => ext.restoreContext(), 200);
    await until(() => { r.step(); return r.base.life.state === 'count'; }); const back = performance.now() - t; await until(() => { r.step(); return r.base.life.state === 'run'; }, 9000); await r.run(20); return { diff: apart(a, r.look()), blank, mid, held, back, all: performance.now() - t, tiers: h.map(x => x.tier), says: r.says, info, now: r.info(), restored: r.restored, notes: r.notes };
  }, { allow: /CONTEXT_LOST|context lost/i });
  assert.ok(o.blank > 5, '本來就要有東西'); assert.equal(o.mid.held, 1); assert.ok(o.mid.saves.includes('lost')); assert.equal(o.held, 0); assert.ok(o.back < 8000 && o.all < 8000, `${o.back} ${o.all}`); assert.deepEqual(o.tiers, ['near', 'near']); assert.ok(o.diff < 1.5, `畫面差 ${o.diff}`); assert.equal(o.restored, 1); assert.ok(!o.says.includes('reload')); assert.deepEqual(o.notes, []);
});

test('切到背景再回來：停住、存檔、聲音停；回來等玩家按，畫面和帳本都一樣', async () => {
  const o = await page(async ({ rows }) => {
    const { rig, apart } = await import('/test/base/page.js'), r = await rig({ rows }), seg = r.base.scope.open('seg'); await seg.model('m0', 'far'); r.add(1, 'm0', [0, 0, 0]); r.base.phase('s', 'fight'); r.base.sound.unlock(); await r.run(5); const a = r.look(), mem = r.base.ledger.total;
    let hidden = false; Object.defineProperty(document, 'hidden', { get: () => hidden }); const flip = v => { hidden = v; document.dispatchEvent(new Event('visibilitychange')); }; flip(true); await new Promise(s => setTimeout(s, 300)); const off = { state: r.base.life.state, sound: r.base.sound.stat.state, saves: [...r.saves] }; flip(false); const wait = r.base.life.state; r.base.life.resume(); await new Promise(s => setTimeout(s, 300)); return { off, wait, state: r.base.life.state, sound: r.base.sound.stat.state, diff: apart(a, r.look()), mem: r.base.ledger.total - mem };
  });
  assert.deepEqual(o.off, { state: 'away', sound: 'suspended', saves: ['hidden'] }); assert.equal(o.wait, 'wait'); assert.equal(o.state, 'run'); assert.equal(o.sound, 'running'); assert.ok(o.diff < 0.5); assert.equal(o.mem, 0);
});

test('下載失敗：壞兩次照樣開得起來；較細的層抓不到就留在遠層，不丟例外；最粗的都沒有才拒絕', async () => {
  const n = new Map(), first = L('m0', 'far'), near = L('m0', 'near'), gone = L('m1', 'far'); rule = p => { const f = p.split('/').pop(); if (f === near || f === gone) return { status: 503, body: '' }; if (f === first) { n.set(f, (n.get(f) || 0) + 1); if (n.get(f) < 3) return n.get(f) === 1 ? { status: 503, body: '' } : { body: Buffer.from('broken') }; } return null; };
  const o = await page(async ({ rows }) => {
    const { rig } = await import('/test/base/page.js'), r = await rig({ rows, limits: v => { v.view.download.retrySec = [0.05, 0.05, 0.05]; return v; } }), seg = r.base.scope.open('seg'); const h = await seg.model('m0', 'near'); r.add(1, 'm0', [0, 0, 0]); r.base.phase('s', 'fight'); await r.run(40); const why = await seg.model('m1', 'near').catch(e => e.why); return { tier: h.tier, why, state: r.base.background.state('m0:near'), boxes: r.base.stat.boxes };
  });
  assert.deepEqual(o, { tier: 'far', why: 'net', state: 'failed', boxes: 0 });
});

test('固定畫質檔：背景同一刻 ≤16 MB、整場累計 ≤32 MB', async () => {
  const rows = structuredClone(fx.rows); for (const r of Object.values(rows)) r.layers.near.bytes = 7 * 1048576;
  const o = await page(async ({ rows }) => {
    const { rig, until } = await import('/test/base/page.js'), r = await rig({ rows, tier: 'standard' }), chain = r.base.scope.open('chain'), seen = []; r.base.plan({ chain: 'c', before: { bytes: 0, files: [] }, batches: [] });
    for (let k = 0; k < 4; k++) { const seg = chain.open('seg'); r.units.clear(); for (let i = 0; i < 3; i++) { const id = `m${k * 2 + i}`; await seg.model(id, 'near'); r.add(i + 1, id, [i * 60, 0, 0]); } r.base.phase(`s${k}`, 'fight'); await until(() => { r.step(); return !r.base.background.stat.running && !r.base.stat.jobs; }); await r.run(10); seen.push(r.base.background.stat); r.base.phase('', 'between'); seg.close(); r.base.store.sweep(true); }
    return seen;
  }, { rows });
  assert.ok(Math.max(...o.map(s => s.peak)) <= 16 * 1048576); assert.ok(o.at(-1).total <= 32 * 1048576 && o.at(-1).total >= 24 * 1048576, JSON.stringify(o)); assert.ok(o.at(-1).over);
});

test('40 公里外：座艙、機身和在原點畫出來一樣，不抖；小窗畫得出來；座艙是另外一趟', async () => {
  const o = await page(async ({ rows }) => {
    const { rig, until, apart } = await import('/test/base/page.js'), r = await rig({ rows }), seg = r.base.scope.open('seg'); r.base.world(r.world); await seg.model('m0', 'far'); await seg.model('m1', 'far');
    const at = x => { r.units.clear(); r.add(1, 'm0', [x, 0, x]); r.add(2, 'm1', [x + 60, 0, x - 150]); r.world.object.position.set(x, -1, x); return r.look(); }; at(0); await r.run(20); const a = at(0), b = at(28284.3);
    r.base.pip({ intent: { ...r.intent, on: { unit: 2 }, offset: [0, 20, 90] }, rect: { x: 200, y: 10, w: 100, h: 60 } }); const pip = apart(b, r.look()); r.base.pip(null); const gone = apart(b, r.look());
    r.base.models.all.get('m0').levels.forEach(l => { l.radius = 10; }); const calls = r.base.stat.draws; const c = r.look({ mode: 'cockpit', offset: [0, 25, 40], look: { yaw: 0, pitch: -0.3 } }); return { far: apart(a, b), pip, gone, inside: apart(c, b), draws: [calls, r.base.stat.draws], p: r.base.project([28284.3, 0, 28284.3 - 200]) };
  });
  assert.ok(o.far < 1.5, `差 ${o.far}`); assert.ok(o.pip > 1); assert.ok(o.gone < 0.5); assert.ok(o.inside > 2); assert.ok(o.p && Math.abs(o.p[0] - 160) < 2);
});

test('聲音跑成波形：3 公里外的爆炸在 8.8 秒出現；8 倍時只剩警告', async () => {
  const o = await page(async () => {
    const { makeSound } = await import('/engine/base/sound/index.js'); const ledger = { add: () => () => {}, total: 0, limit: 1, onPressure() {} };
    const go = async (sec, rate, set) => { const ctx = new OfflineAudioContext(2, sec * 44100, 44100); let now = 0; const s = makeSound({ ledger, recipes: {}, tier: 'auto', get: async () => new ArrayBuffer(0), context: () => ctx, clock: () => now }); set(s); for (let t = 0; now < sec; t += rate / 60, now += 1 / 60) s.frame({ cam: { pos: [0, 0, 0], rot: [0, 0, 0, 1], fovDeg: 60, medium: 'air', nearM: 1, farM: 1 }, t, rate, own: 1, dt: 1 / 60, where: () => null }); return (await ctx.startRendering()).getChannelData(0); };
    const loud = (w, a, b) => { let m = 0; for (let i = Math.floor(a * 44100); i < b * 44100; i++) m = Math.max(m, Math.abs(w[i])); return m; };
    const a = await go(11, 1, s => s.play('blast.xl', { at: [3000, 0, 0] }, { blast: true })), first = a.findIndex(v => Math.abs(v) > 1e-3) / 44100; const b = await go(2, 8, s => { for (let i = 0; i < 30; i++) s.play('blast.l', { at: [100, 0, 0] }, { blast: true }); }), c = await go(2, 8, s => { s.play('blast.l', { at: [100, 0, 0] }, { blast: true }); s.play('alert.incoming', { bus: 'alert' }); }); return { first, blasts: loud(b, 0, 2), alert: loud(c, 0, 1) };
  });
  assert.ok(Math.abs(o.first - 3000 / 340) <= 0.05, `${o.first}`); assert.ok(o.blasts < 1e-4); assert.ok(o.alert > 0.05);
});

test('離線：打開過一次以後，斷網重新整理照樣開得起來、畫得出模型', async () => {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 180 } }), p = await ctx.newPage(); const draw = async () => p.evaluate(async rows => { const { rig } = await import('/test/base/page.js'), r = await rig({ rows }), seg = r.base.scope.open('seg'), h = await seg.model('m0', 'far'); r.add(1, 'm0', [0, 0, 0]); r.base.phase('s', 'fight'); await r.run(5); return [h.tier, r.base.stat.boxes, r.base.stat.draws > 0]; }, fx.rows);
  try {
    await p.goto(`${web.url}/page`); web.hits.length = 0; await draw(); shellFiles = ['page', ...new Set(web.hits.filter(h => !h.startsWith('/assets/')).map(h => h.slice(1))), 'engine/base/offline/page.js', 'engine/base/offline/worker.js'];
    const got = await p.evaluate(async file => { const { openOffline, haveAll } = await import('/engine/base/offline/page.js'); const r = await openOffline({ url: '/sw.js', busy: () => true }); await navigator.serviceWorker.ready; await new Promise(s => setTimeout(s, 200)); await fetch(`/assets/${file}`); return [r, !!navigator.serviceWorker.controller, await haveAll([`/assets/${file}`]), await haveAll(['/assets/none'])]; }, fx.rows.m0.layers.far.file); assert.deepEqual(got, ['on', true, true, false]);
    await p.reload(); await draw(); await ctx.setOffline(true); await p.goto(`${web.url}/page?again=1`); assert.deepEqual(await draw(), ['far', 0, true]);
  } finally { await ctx.close(); }
});
