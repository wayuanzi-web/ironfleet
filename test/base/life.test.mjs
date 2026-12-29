import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLife } from '../../engine/base/life/guard.js';
import { route, install } from '../../engine/base/offline/worker.js';
import { openOffline } from '../../engine/base/offline/page.js';
const settle = async () => { for (let i = 0; i < 20; i++) await null; };
function rig(o = {}) {
  const doc = Object.assign(new EventTarget(), { hidden: false }), win = new EventTarget(), canvas = new EventTarget(), log = [], waits = []; let held = 0, stamp = 0, clock = 1e9;
  const life = makeLife({ doc, win, canvas, hold: () => { held++; return () => held--; }, save: w => { log.push(`save:${w}`); }, rebuild: async () => { log.push('rebuild'); await o.rebuild?.(); }, quiet: v => log.push(`quiet:${v}`), lost: v => log.push(`lost:${v}`), reload: () => log.push('reload'),
    stamp: { get: () => stamp, set: v => { stamp = v; } }, say: (s, n) => log.push(n ? `${s}${n}` : s), now: () => clock, wait: sec => new Promise(r => waits.push({ sec, r })) });
  return { life, log, waits, canvas, win, get held() { return held; }, flip(h) { doc.hidden = h; doc.dispatchEvent(new Event('visibilitychange')); }, async pass(sec) { const i = waits.findIndex(w => w.sec === sec); assert.ok(i >= 0, `沒有在等 ${sec} 秒`); waits.splice(i, 1)[0].r(); await settle(); }, set stamp(v) { stamp = v; }, clock,
    lose() { const e = new Event('webglcontextlost', { cancelable: true }); canvas.dispatchEvent(e); return e; }, async give() { canvas.dispatchEvent(new Event('webglcontextrestored')); await settle(); } };
}
test('切到背景再回來：離開那一刻就存、停住；回來要玩家按「繼續」才動', () => {
  const r = rig(); r.life.fight(true); r.flip(true); assert.deepEqual(r.log, ['save:hidden', 'quiet:true', 'away']); assert.equal(r.held, 1);
  r.flip(false); assert.equal(r.life.state, 'wait'); assert.equal(r.held, 1); r.life.resume(); r.life.resume(); assert.equal(r.held, 0); assert.equal(r.life.state, 'run');
  r.life.fight(false); r.log.length = 0; r.flip(true); r.flip(false); assert.ok(!r.log.some(x => x.startsWith('save'))); assert.equal(r.life.state, 'run', '沒在打就不用按');
  r.life.fight(true); r.win.dispatchEvent(new Event('pagehide')); assert.ok(r.log.includes('save:pagehide'));
});
test('圖形環境中斷：攔住、停住、存、重建、倒數三秒才繼續', async () => {
  const r = rig(); r.life.fight(true); assert.ok(r.lose().defaultPrevented); await settle(); assert.equal(r.life.state, 'lost'); assert.equal(r.held, 1); assert.ok(r.log.includes('save:lost'));
  await r.give(); assert.ok(r.log.indexOf('lost:false') < r.log.indexOf('rebuild')); assert.equal(r.life.state, 'count');
  await r.pass(1); await r.pass(1); assert.equal(r.held, 1); await r.pass(1); assert.equal(r.life.state, 'run'); assert.equal(r.held, 0); assert.deepEqual(r.log.filter(x => /^count/.test(x)), ['count3', 'count2', 'count1']);
  for (const w of r.waits) w.r(); await settle(); assert.ok(!r.log.includes('reload'), '救回來了就不重載');
});
test('8 秒救不回來就重載；一分鐘內又壞就請玩家自己重開；在背景的時候不算時間', async () => {
  const r = rig(); r.life.fight(true); r.lose(); await r.pass(8); assert.ok(r.log.includes('reload'));
  const q = rig(); q.stamp = q.clock - 5000; q.life.fight(true); q.lose(); await q.pass(8); assert.equal(q.life.state, 'dead'); assert.ok(!q.log.includes('reload'));
  const b = rig(); b.life.fight(true); b.flip(true); b.lose(); await settle(); assert.equal(b.waits.length, 0); b.flip(false); assert.equal(b.life.state, 'lost'); await b.pass(8); assert.ok(b.log.includes('reload'));
  const f = rig({ rebuild: async () => { throw Error('x'); } }); f.life.fight(true); f.lose(); await settle(); await f.give(); await f.pass(8); assert.equal(f.log.filter(x => x === 'reload').length, 1, '重建失敗也會放棄');
});
test('恢復到一半又切出去：回來先等玩家按', async () => {
  const r = rig(); r.life.fight(true); r.lose(); await settle(); r.flip(true); await r.give(); assert.equal(r.held, 1); r.flip(false); assert.equal(r.life.state, 'wait'); r.life.resume(); assert.equal(r.held, 0);
});

const S = 'https://x.test/game/';
test('離線：試玩頁、別的網站、別的路徑一律不經手', () => {
  const r = (u, o = {}) => route({ url: new URL(u, S).href, method: 'GET', ...o }, S);
  assert.equal(r('preview/a/'), 'pass'); assert.equal(r('preview/a/', { mode: 'navigate' }), 'pass'); assert.equal(r('/other/'), 'pass'); assert.equal(r('https://y.test/'), 'pass'); assert.equal(r('', { method: 'POST' }), 'pass');
  assert.equal(r('?a=1', { mode: 'navigate' }), 'page'); assert.equal(r('engine/base/index.js'), 'shell'); assert.equal(r('assets/0123456789abcdef0123.glb'), 'asset'); assert.equal(r('assets/index/x.json'), 'shell');
});
function fakeWorker(version, files, store = new Map()) {
  const on = {}, open = async n => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n); return { addAll: async rs => { for (const q of rs) { const a = await globalThis.fetch(q); if (!a.ok) throw Error('404'); m.set(q.url, a); } }, match: async (u, o) => { const k = [...m.keys()].find(x => (o?.ignoreSearch ? x.split('?')[0] === u.split('?')[0] : x === u)); return m.get(k)?.clone(); }, put: async (u, a) => { m.set(u, a); }, keys: async () => [...m.keys()], delete: async k => m.delete(k) }; };
  const self = { registration: { scope: S }, caches: { open, keys: async () => [...store.keys()], delete: async k => store.delete(k) }, clients: { claim: async () => {} }, skipWaiting() { this.took = true; }, addEventListener: (k, f) => { on[k] = f; } };
  install(self, { version, files }); const fire = async (k, e = {}) => { let p; on[k]?.({ waitUntil: x => { p = x; }, ...e }); return p; };
  const ask = async (u, o = {}) => { let p = null; on.fetch({ request: { url: new URL(u, S).href, method: 'GET', cache: 'default', ...o }, respondWith: x => { p = x; } }); return p && (await p).text(); };
  return { store, self, fire, ask };
}
test('離線：整版抓齊才裝、不搶著接手、換版只清自己的舊外殼、雜湊檔抓過就不再上網', async () => {
  const real = globalThis.fetch; let up = true, n = 0, v = 'v1'; globalThis.fetch = async q => { n++; if (!up) throw Error('offline'); const u = q.url || q; return u.includes('gone') ? new Response('', { status: 404 }) : new Response(`${v}:${new URL(u).pathname}`); };
  try {
    const a = fakeWorker('1', ['', 'engine/a.js']); a.store.set('someone-else', new Map()); await a.fire('install'); await a.fire('activate'); assert.ok(!a.self.took); assert.ok(a.store.has('someone-else'));
    const file = 'assets/0123456789abcdef0123.glb'; await a.ask(file); up = false; n = 0;
    assert.equal(await a.ask('?from=home', { mode: 'navigate' }), 'v1:/game/'); assert.equal(await a.ask('engine/a.js'), 'v1:/game/engine/a.js'); assert.equal(await a.ask(file), `v1:/game/${file}`); assert.equal(n, 0, '離線全開');
    await assert.rejects(a.ask(file, { cache: 'reload' })); up = true; v = 'v2'; assert.match(await a.ask(file, { cache: 'reload' }), /^v2/);
    const b = fakeWorker('2', ['', 'engine/a.js'], a.store); await b.fire('install'); assert.equal(await a.ask('engine/a.js'), 'v1:/game/engine/a.js', '開著的那一頁還是舊的'); await b.fire('activate');
    assert.deepEqual([...a.store.keys()].sort(), ['ironfleet-files', 'ironfleet-shell-2', 'someone-else']);
    const c = fakeWorker('3', ['', 'gone.js'], a.store); await assert.rejects(c.fire('install'));
    await b.fire('message', { data: 'x' }); assert.ok(!b.self.took); await b.fire('message', { data: 'ironfleet-take-over' }); assert.ok(b.self.took);
  } finally { globalThis.fetch = real; }
});
test('離線：頁面這一邊，試玩頁不裝；等著的那一版只在開頁而且沒在打的時候換', async () => {
  const sent = [], sw = Object.assign(new EventTarget(), { controller: {}, register: async (u, o) => { sent.push([u, o.type]); return { waiting: { postMessage: m => sent.push(m) } }; } }), nav = { serviceWorker: sw }; let re = 0, busy = false;
  const go = path => openOffline({ url: '/sw.js', busy: () => busy, reload: () => re++, nav, path });
  assert.equal(await go('/game/preview/x/'), 'preview'); assert.deepEqual(sent, []); assert.equal(await go('/game/'), 'on'); assert.deepEqual(sent, [['/sw.js', 'module'], 'ironfleet-take-over']);
  sw.dispatchEvent(new Event('controllerchange')); sw.dispatchEvent(new Event('controllerchange')); assert.equal(re, 1); busy = true; sent.length = 0; await go('/game/'); assert.equal(sent.length, 1);
  assert.equal(await openOffline({ url: '', busy: () => false, nav: {}, path: '/' }), 'off');
});
