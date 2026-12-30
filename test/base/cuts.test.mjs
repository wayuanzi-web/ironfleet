// 切好的塊：載入時留下來、會動的零件分給最近的塊、斷口燻黑；散開的時候畫得出來，收得乾淨。
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve } from './serve.mjs';
import { BOXES, plane, rows } from './plane-fixture.mjs';
globalThis.self ??= globalThis; const { makeReader } = await import('../../engine/base/draw/gltf.js');
const load = async o => { const b = await plane(o), [l] = await makeReader({ take: async () => null })(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), {}); return l; }, near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-4);

test('五塊都留下來，平常要畫的一片沒變；中心就是那一塊的正中間', async () => {
  const l = await load(), names = l.pieces.flatMap(p => p.names); assert.deepEqual([...l.cuts.keys()].sort(), Object.keys(BOXES).sort()); assert.equal(l.pieces.length, 4); assert.ok(names.includes('intact') && !names.includes('body')); assert.equal(l.tris, 5 * 12 + 36);
  for (const [k, [lo, hi]] of Object.entries(BOXES)) { const c = l.cuts.get(k); assert.ok(near(c.at, lo.map((v, i) => (v + hi[i]) / 2)), `${k} ${c.at}`); assert.ok(c.reach > 0); }
});
test('會動的零件跟著離它最近的那一塊：螺旋槳給機首，起落架整串給左翼；每一件只分一次', async () => {
  const l = await load(), who = {}; for (const [k, c] of l.cuts) for (const p of c.pieces) for (const n of ['prop', 'gearL', 'wheelL']) if (p.names.at(-1) === n) (who[n] ??= []).push(k); assert.deepEqual(who, { prop: ['nose'], gearL: ['wingL'], wheelL: ['wingL'] });
  assert.equal([...l.cuts.values()].reduce((s, c) => s + c.tris, 0), l.tris); assert.equal(l.cuts.get('nose').movers, l.movers); assert.equal(l.cuts.get('tail').movers.length, 0);
});
test('靠近斷面的頂點記上「離斷面多遠」，整架那一片一點都沒動', async () => {
  const l = await load(), alpha = p => { const c = p.geometry.attributes.color; return Array.from({ length: c.count }, (_, i) => c.getW(i)); }; for (const p of l.pieces) assert.ok(alpha(p).every(v => v === 1)); for (const [k, c] of l.cuts) assert.ok(alpha(c.pieces[0]).some(v => v < 0.05), k); assert.ok(alpha(l.cuts.get('tail').pieces[0]).some(v => v === 1));
});
test('沒有切塊、或找不到整架那一片：沒有塊可以畫，其他照舊', async () => { assert.equal((await load({ cut: false })).cuts, null); const odd = await load({ whole: 'frame' }); assert.equal(odd.cuts, null); assert.equal(odd.pieces.length, 4); });
test('透明的不燻黑：座艙玻璃的第四格是它自己的深淺，整架飛著的時候不能變黑', async () => {
  const { MeshStandardMaterial, ShaderLib } = await import('three'), { dress } = await import('../../engine/base/look/dress.js'), { makeSheet } = await import('../../engine/base/look/body.js'), { CHAR } = await import('../../engine/base/look/glsl.js');
  const code = (name, transparent) => { const m = new MeshStandardMaterial({ transparent }); m.name = name; m.userData = { wear: true }; dress(m, { sheet: makeSheet(null, 5), shared: {}, library: null, metre: 1, tier: 2 }); const s = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s, null); return { has: s.fragmentShader.includes(CHAR), key: m.customProgramCacheKey() }; };
  const skin = code('paint', false), glass = code('glass', true); assert.equal(skin.has, true); assert.equal(glass.has, false); assert.notEqual(skin.key, glass.key);
});

let web, browser, fx;
before(async () => { fx = await rows({ a: {}, b: { cut: false } }); web = await serve(p => { const f = fx.files.get(p.split('/').pop()); return p.startsWith('/assets/') && f ? { body: f } : null; }); browser = await launch(); });
after(async () => { await browser?.close(); await web?.close(); });
test('畫面上：塊接在原位時和整架一模一樣；散開畫得到；收掉以後圖形與記憶體回到原來', async () => {
  const p = await browser.newPage({ viewport: { width: 320, height: 180 } }), bad = []; p.on('pageerror', e => bad.push(e.stack)); p.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|Failed to load resource/.test(m.text())) bad.push(m.text()); }); await p.goto(`${web.url}/page`);
  const o = await p.evaluate(async rows => {
    const { rig, until } = await import('/test/base/page.js'), r = await rig({ rows }), base = r.base; base.world(r.world); base.phase('s', 'fight'); r.intent = { ...r.intent, mode: 'free', on: { at: [0, 0, 0] }, offset: [9, 7, 20], look: { yaw: 0.4, pitch: -0.3 } };
    r.step(); const before = base.ledger.total, seg = base.scope.open('s'), h = await seg.model('a', 'near'); await (seg.model('b', 'near')); r.add(1, 'a', [0, 0, 0], 0.7, { prop: 0.4, gearL: 0.3 }); await until(() => { r.step(); return h.tier === 'near' && !base.stat.jobs; }); await r.run(20);
    const px = () => { r.step({ cut: true }); const g = document.createElement('canvas'); g.width = 320; g.height = 180; const c = g.getContext('2d'); c.drawImage(document.getElementById('c'), 0, 0); return c.getImageData(0, 0, 320, 180).data; }, tri = () => { r.step({ cut: true }); return base.view.renderer.info.render.triangles; };
    const at = base.cuts.of('a'), none = [base.cuts.of('b'), base.cuts.of('zzz')], u = r.units.get(1), T = (await import('three')), q = new T.Quaternion().fromArray(u.rot), put = (/** 往外推幾公尺 */ out) => Object.entries(at).map(([name, a]) => { const d = new T.Vector3(...a).multiplyScalar(1 + out).applyQuaternion(q); return { id: 1, type: 'a', name, p: d.toArray(), q: u.rot, about: a, scale: 1, view: { ...u } }; });
    const whole = px(), n0 = tri(); base.view.wear(1, { hide: true }); const gone = tri(); base.cuts.show(put(0)); const same = px(), n1 = tri(); base.cuts.show(put(0.6)); const apart = px(); base.cuts.show([]); const empty = tri(); base.view.wear(1, null);
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; }, out = { none, n0, n1, gone, empty, same: diff(whole, same), apart: diff(whole, apart) };
    r.units.clear(); r.step(); seg.close(); base.store.sweep(true); r.step(); out.left = base.models.all.size; out.memory = base.ledger.total - before; return out;
  }, fx.rows); await p.close(); assert.deepEqual(bad, []); const s = JSON.stringify(o);
  assert.deepEqual(o.none, [null, null]); assert.equal(o.n1, o.n0, s); assert.ok(o.gone < o.n0, s); assert.equal(o.empty, o.gone, s); assert.ok(o.same <= 6, `切換時跳了 ${s}`); assert.ok(o.apart > 300, s); assert.equal(o.left, 0, s); assert.ok(o.memory < 65536, s);
});
