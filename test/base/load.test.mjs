import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MB, makeLedger, screenBytes, textureBytes } from '../../engine/base/ledger.js';
import { LoadError, hashIn, makeFetcher, sha20 } from '../../engine/base/load/fetch.js';
import { makeStore } from '../../engine/base/load/scope.js';
import { due, makeBackground } from '../../engine/base/load/plan.js';
const tick = (n = 8) => new Promise(r => { const f = () => (n-- ? setImmediate(f) : r()); f(); });
const MARKS = { startAt: 0.8, stopAt: 0.72, codeMB: 120 };

test('記帳：手算的數字', () => {
  assert.equal(textureBytes(2048, 2048), Math.round(2048 * 2048 * 4 * 4 / 3));
  // 844×390 三倍解析度，四重取樣：每點 40 位元組
  assert.equal(screenBytes(2532, 1170, 4), 2532 * 1170 * 40); assert.equal(screenBytes(2532, 1170, 1), 2532 * 1170 * 16);
});
test('記帳：主緩衝與程式也算；到八成才放、照順序、放到七成二就停、一次提示一回', () => {
  const told = [], l = makeLedger(800, MARKS, r => told.push(r)), asked = [];
  l.add('target', 113 * MB, '主畫面'); assert.equal(Math.round(l.total / MB), 233);
  const mine = [100, 100, 100].map((mb, i) => l.add('mesh', mb * MB, `近景${i}`));
  l.onPressure([{ id: 'a', free: () => { asked.push('a'); mine[0](); return 0; } }, { id: 'b', free: () => { asked.push('b'); mine[1](); return 0; } }, { id: 'c', free: () => { asked.push('c'); mine[2](); return 0; } }]);
  l.add('texture', 100 * MB, 't'); assert.deepEqual(asked, [], '633 MB 還不到八成');
  const off = l.add('texture', 20 * MB, 'u'); assert.deepEqual(asked, ['a'], '653 → 553，到七成二（576）就不問下一個');
  assert.deepEqual(told.map(t => [t.by, t.short]), [[['a'], false]]);
  off(); off(); assert.equal(Math.round(l.total / MB), 533, '放兩次只算一次');
  assert.throws(() => l.add('mesh', NaN, 'x'));
});
test('記帳：全部問過還是放不下來，不會每一筆都白問一輪', () => {
  let n = 0; const l = makeLedger(200, MARKS); l.onPressure([{ id: 'a', free: () => { n++; return 0; } }]);
  l.add('mesh', 50 * MB, 'x'); assert.equal(n, 1); l.add('mesh', 1000, 'y'); assert.equal(n, 1); l.add('mesh', 3 * MB, 'z'); assert.equal(n, 2);
});

const body = s => new TextEncoder().encode(s).buffer, name = s => createHash('sha256').update(s).digest('hex').slice(0, 20);
const net = (reply, o = {}) => { const calls = [], waits = []; return { calls, waits, f: makeFetcher({ retrySec: [1, 2, 4], sleep: async (s, sig) => { waits.push(s); if (sig?.aborted) throw new LoadError('closed'); }, fetch: async (url, i) => { calls.push([url, i?.cache]); const r = await reply(calls.length, url); if (r instanceof Error) throw r; return new Response(r.body, { status: r.status || 200 }); }, ...o }) }; };
test('下載：失敗重試三次，隔 1、2、4 秒，都做完才算失敗', async () => {
  const n = net(() => Error('offline')); await assert.rejects(n.f.get('/a'), e => e.why === 'net');
  assert.equal(n.calls.length, 4); assert.deepEqual(n.waits, [1, 2, 4]);
  const m = net(i => (i < 3 ? { status: 503, body: '' } : { body: 'ok' })); assert.equal(new TextDecoder().decode(await m.f.get('/a')), 'ok'); assert.deepEqual(m.waits, [1, 2]);
});
test('下載：檔名的雜湊不對，馬上繞過快取再抓一次', async () => {
  const url = `/assets/${name('good')}.glb`; assert.equal(hashIn(url), name('good')); assert.equal(await sha20(body('good')), name('good'));
  const n = net(i => ({ body: i === 1 ? 'bad' : 'good' })); await n.f.get(url); assert.deepEqual(n.calls.map(c => c[1]), [undefined, 'reload']); assert.deepEqual(n.waits, []);
  const m = net(() => ({ body: 'bad' })); await assert.rejects(m.f.get(url), e => e.why === 'hash');
});
test('下載：重要的先、同時不超過六個、關掉的馬上停而且不算錯', async () => {
  const gates = [], n = net(() => new Promise(r => gates.push(() => r({ body: 'x' }))), { parallel: 2 });
  const jobs = ['/a', '/b', '/late', '/first'].map((u, i) => n.f.get(u, { rank: [0, 0, 9, 1][i] })); await tick(); assert.equal(n.f.running, 2);
  gates.shift()(); await tick(20); assert.equal(n.calls[2][0], '/first');
  const stop = new AbortController(), dead = n.f.get('/z', { signal: stop.signal }); stop.abort(); await assert.rejects(dead, e => e.why === 'closed');
  while (gates.length || n.f.running) { gates.shift()?.(); await tick(20); } await Promise.all(jobs);
});

function world() {
  const live = new Set(); let roomy = true; const opened = [];
  const kinds = { model: (id, signal) => { opened.push(id); live.add(id); return { value: id === 'bad' ? Promise.reject(Error('x')) : id === 'slow' ? new Promise((_, no) => signal.addEventListener('abort', () => no(Error('abort')))) : Promise.resolve(id), free: () => live.delete(id), solo: id === 'terrain' }; } };
  const s = makeStore({ kinds, roomy: () => roomy }); return { live, opened, s, root: s.root(), tight: () => { roomy = false; } };
}
test('釋放：連續換 10 個場景，手上的東西回到起點', async () => {
  const w = world(), chain = w.root.open('chain'); await chain.model('own', 'near'); let sizes = [];
  for (let i = 0; i < 10; i++) { const seg = chain.open('seg'); await Promise.all(['own', 'terrain', `a${i}`, `b${i}`].map(x => seg.model(x, 'far'))); assert.ok(w.live.has('terrain')); seg.close(); assert.ok(!w.live.has('terrain'), '地形不留兩份'); sizes.push(w.live.size); }
  assert.ok(Math.max(...sizes) <= 5, `越留越多：${sizes}`); chain.close(); w.s.sweep(true); assert.deepEqual([...w.live], []);
});
test('釋放：下一段用得到的不重抓；記憶體緊就立刻放；失敗的不留', async () => {
  const w = world(), c = w.root.open('chain'); let g = c.open('seg'); await g.model('a', 'far'); g.close(); g = c.open('seg'); await g.model('a', 'far'); assert.deepEqual(w.opened, ['a']);
  w.tight(); g.close(); assert.equal(w.live.size, 0);
  await assert.rejects(c.model('bad', 'far'), e => e.why === 'parse'); await assert.rejects(c.model('bad', 'far')); assert.equal(w.opened.filter(x => x === 'bad').length, 2);
});
test('釋放：抓到一半被關、關掉以後才叫，都是「正常收場」；監聽、計時一起收；收尾丟例外不影響別人', async () => {
  const w = world(), g = w.root.open('seg'), p = g.model('slow', 'far'), t = new EventTarget(); let n = 0, order = [];
  g.on(t, 'x', () => n++); g.onClose(() => order.push(1)); g.onClose(() => { throw Error('boom'); }); g.onClose(() => order.push(2)); t.dispatchEvent(new Event('x'));
  g.close(); g.close(); t.dispatchEvent(new Event('x')); assert.equal(n, 1); assert.deepEqual(order, [2, 1]);
  await assert.rejects(p, e => e.why === 'closed'); await assert.rejects(g.model('a', 'far'), e => e.why === 'closed'); assert.equal(w.live.size, 0);
});

test('下載計畫：四種時機', () => {
  const now = { seg: 's', state: 'fight', nearM: g => (g === 'g' ? 5000 : Infinity), target: 't', doomed: g => g === 'd' }, b = when => ({ seg: 's', when, bytes: 1, files: [] });
  assert.ok(due(b('start'), now)); assert.ok(!due(b('start'), { ...now, state: 'load' }), '載入頁不抓背景的'); assert.ok(!due(b('start'), { ...now, seg: 'x' }));
  assert.ok(due(b({ near: 'g', withinM: 6000 }), now)); assert.ok(!due(b({ near: 'g', withinM: 4000 }), now)); assert.ok(due(b({ near: 't', withinM: 1 }), now), '選成目標就算');
  assert.ok(due(b({ doomed: 'd' }), now)); assert.ok(!due(b({ doomed: 'g' }), now)); assert.ok(due(b('between'), { ...now, state: 'between' })); assert.ok(!due(b('between'), now));
});
test('背景下載：開打前不動；同一刻不超過 16 MB、整場不超過 32 MB；放掉的騰得出位子；不限的只看記憶體', async () => {
  let t = 0, room = true; const g = makeBackground({ holdMB: 16, totalMB: 32, room: () => room, now: () => t }), ran = [];
  const want = (k, mb, r = 0) => g.want(k, mb * MB, () => r, async () => { ran.push(k); });
  for (let i = 0; i < 6; i++) want(`f${i}`, 6, i); await tick(); assert.deepEqual(ran, []);
  g.begin(); await tick(); assert.deepEqual(ran, ['f0', 'f1']); assert.equal(g.stat.hold, 12 * MB); assert.ok(g.stat.over);
  g.drop('f0'); g.pump(); await tick(); g.drop('f1'); g.pump(); await tick(); g.drop('f2'); g.pump(); await tick(); assert.deepEqual(ran, ['f0', 'f1', 'f2', 'f3', 'f4']); g.drop('f3'); g.drop('f4'); g.pump(); await tick();
  assert.equal(ran.length, 5, '第六個會超過 32 MB'); assert.ok(g.stat.peak <= 16 * MB && g.stat.total <= 32 * MB);
  room = false; g.cap(false); await tick(); assert.equal(ran.length, 5); room = true; g.pump(); await tick(); assert.equal(ran.length, 6);
});
test('背景下載：抓不到安靜等 20 秒再試，不算進累計；時機沒到的不抓、不擋別人', async () => {
  let t = 0, ok = false, when = Infinity; const g = makeBackground({ holdMB: 16, totalMB: 32, room: () => true, now: () => t }); let n = 0;
  g.want('later', MB, () => when, async () => { n += 100; }); g.want('a', MB, () => 0, async () => { n++; if (!ok) throw Error(); }); g.begin(); await tick(); assert.equal(n, 1); assert.equal(g.stat.total, 0);
  t = 19; g.pump(); await tick(); assert.equal(n, 1); t = 21; ok = true; g.pump(); await tick(); assert.equal(n, 2); assert.equal(g.state('a'), 'held'); when = 1; g.pump(); await tick(); assert.equal(n, 102);
});
