// 固定步、亂數、輸入紀錄、時鐘與倍率、存檔與還原、同一頁兩場（規定 9、10、12、24、25）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, finish, of, hands, BUSY } from './lab.js';
import { SIT, RULES, setup, parts } from './fakes.js';
import { makeCore, replay, limits } from '../index.js';
import { combine, makeClock, MAX } from '../clock.js';
import { next, stream } from '../rng.js';
const ME = { ...SIT, unit: 10 };
const same = (a, b) => { const n = Math.min(a.length, b.length); assert.ok(n > 2); assert.deepEqual(a.slice(0, n), b.slice(0, n)); };

test('同一份開場、同樣的輸入，跑兩次逐步相同；換一個種子就不同', () => {
  const go = seed => { const b = open({ ...BUSY(), seed }); run(b, 60, hands(1, ME)); return b.hash(); };
  assert.equal(go(7), go(7)); assert.notEqual(go(7), go(8));
});
test('照輸入紀錄重播：每 600 步的雜湊與最後一步都相同；改掉一筆就對不上，說得出第幾步', () => {
  const a = open(BUSY()); run(a, 45, hands(2, ME)); const log = a.log(); assert.ok(log.entries.filter(e => e.kind === 'action').length > 50);
  const b = open(BUSY()); assert.equal(replay(b, log, { until: a.clock.step, hashes: a.hashes(), hashNow: b.hash }), null); assert.equal(b.hash(), a.hash());
  const bad = structuredClone(log); bad.entries.find(e => e.a === 'steer').v.x *= -1; const c = open(BUSY()); assert.equal(replay(c, bad, { until: a.clock.step, hashes: a.hashes(), hashNow: c.hash }), 600);
});
test('每秒 20、60、120 格，1 倍與 4 倍，結果都相同（沒有玩家）', () => {
  const go = (fps, rate) => { const b = open({ ...BUSY(), player: null, roles: [], endWhen: { t: 60 } }); if (rate > 1) b.requestRate({ by: 'seat', want: rate }); for (let i = 0; i < 90 * fps && !b.result(); i++) b.advance(1 / fps); return b; };
  const base = go(60, 1); assert.ok(base.result()); for (const [f, r] of [[20, 1], [120, 1], [60, 4], [20, 4]]) { const b = go(f, r); assert.equal(b.hash(), base.hash(), `${f} 格 ${r} 倍`); same(b.hashes(), base.hashes()); }
  const c = open({ ...BUSY(), player: null, roles: [], endWhen: { t: 60 } }); while (c.step(500)); assert.equal(c.hash(), base.hash(), '不帶畫面快跑');
});
test('有玩家：不同張數錄下來的紀錄，各自重播都相同', () => {
  for (const fps of [20, 60]) { const a = open(BUSY()), h = hands(5, ME); for (let i = 0; i < 30 * fps; i++) { h(a, i * (60 / fps)); a.advance(1 / fps); } const b = open(BUSY()); assert.equal(replay(b, a.log(), { until: a.clock.step, hashes: a.hashes(), hashNow: b.hash }), null); assert.equal(b.hash(), a.hash()); }
});
test('座位離開後，照 1 倍畫面跑和「跳過」快跑到同一步，雜湊相同；離開與坐回去都在紀錄裡', () => {
  const go = fast => { const b = open(BUSY()); b.sit(ME); b.step(120); b.leave(); if (fast) b.step(600); else for (let i = 0; i < 600; i++) b.advance(1 / 60); b.sit(ME); b.step(60); return b; };
  const a = go(true), b = go(false); assert.equal(a.clock.step, b.clock.step); assert.equal(a.hash(), b.hash()); assert.deepEqual(a.log().entries.filter(e => e.kind === 'seat' || e.kind === 'leave').map(e => [e.kind, e.step]), [['seat', 0], ['leave', 120], ['seat', 720]]);
});

test('隨機挑 20 個時間點存了再還原，跑到最後雜湊相同，沒取走的輸入也接得上', () => {
  const N = 2400, a = open(BUSY()), h = hands(9, ME), rng = stream(1, 'save'), at = new Set(); while (at.size < 20) at.add(1 + Math.floor(next(rng) * (N - 100)));
  const saves = []; for (let i = 0; i < N; i++) { h(a, i); if (at.has(i)) saves.push(structuredClone(a.save())); a.step(1); }
  assert.equal(saves.length, 20); const final = a.hash(), log = a.log();
  for (const s of saves) { const b = a.core.restoreBattle(s, RULES); assert.notEqual(typeof b, 'string'); assert.equal(b.clock.step, s.step); const rest = { ...log, entries: log.entries.filter(e => e.step > s.step) }; replay(b, rest, { until: N }); assert.equal(b.hash(), final, `第 ${s.step} 步存的`); assert.deepEqual(b.log().entries.filter(e => e.kind !== 'note'), log.entries.filter(e => e.kind !== 'note')); }
});
test('存檔是純資料；引擎、格式、內容不同或壞掉，給原因、不丟例外', () => {
  const b = open(BUSY()); b.step(300); const s = b.save(); assert.deepEqual(structuredClone(s), s); assert.equal(s.step, 300);
  const core = b.core, bytes = s.bytes.slice(); bytes[200] ^= 1;
  assert.deepEqual([{ engine: 'x' }, { schema: 99 }, { content: 'x' }, { bytes }, { bytes: new Uint8Array(3) }, { step: 1 }].map(x => core.restoreBattle({ ...s, ...x }, RULES)), ['save-engine', 'save-schema', 'save-content', 'save-broken', 'save-broken', 'save-broken']);
  assert.equal(core.restoreBattle(null, RULES), 'save-engine');
});
test('結束以後存的，還原還是結束的，結果一樣', () => { const b = open({ endWhen: { t: 5 } }); const { r } = finish(b); assert.ok(r); const c = b.core.restoreBattle(b.save(), RULES); assert.deepEqual(c.result(), r); assert.equal(c.step(10), 0); });

test('同一頁兩場輪流跑，和各自單獨跑相同；沒有碰到全域', () => {
  const keys = Object.getOwnPropertyNames(globalThis).sort(), solo = s => { const b = open({ ...BUSY(), seed: s }); b.step(1500); return b.hash(); };
  const want = [solo(1), solo(2)], core = makeCore(parts()), a = core.createBattle(setup({ ...BUSY(), seed: 1 }), RULES), b = core.createBattle(setup({ ...BUSY(), seed: 2 }), RULES);
  for (let i = 0; i < 1500; i++) { a.step(1); b.step(1); if (i % 200 === 0) b.snapshot(); } assert.deepEqual([a.hash(), b.hash()], want); a.close(); assert.equal(b.step(1), 1); assert.throws(() => a.step(1));
  assert.deepEqual(Object.getOwnPropertyNames(globalThis).sort(), keys); assert.equal(typeof document, 'undefined');
});
test('表現整個拿掉（不取事件、不拍快照、表演用的事件一則都不留），結果相同', () => {
  const go = (p, look) => { const b = open(BUSY(), p); for (let i = 0; i < 1800; i++) { b.step(1); if (look && i % 3 === 0) { b.drain(); b.snapshot(); } } return b.hash(); }, none = { limits: { ...limits, guard: { ...limits.guard, showEventsPerStep: 0 } } };
  const full = go({}, true); assert.equal(go({}, false), full); assert.equal(go(none, true), full);
});
test('開場的資料不會被改到', () => { const s = setup(BUSY()), was = structuredClone(s), b = makeCore(parts()).createBattle(s, RULES); b.step(1200); assert.deepEqual(s, was); });

// ── 時鐘
test('倍率合併：0 最優先，再來最慢的，有接觸不准快轉，都沒有才取最快', () => { assert.deepEqual([combine([], false), combine([4, 0, 0.5], false), combine([4, 0.5, 0.35], true), combine([4, 2], false), combine([4, 2], true), combine([99], false)], [1, 0, 0.35, 4, 1, MAX]); });
test('暫停時一步都不跑，誰停的看得到；取消以後接著走；倍率改變有事件也有紀錄', () => {
  const b = open(BUSY()); for (let i = 0; i < 10; i++) b.advance(1 / 60); const at = b.clock.step, off = b.requestRate({ by: 'pause', want: 0 }); for (let i = 0; i < 100; i++) b.advance(1 / 60); assert.equal(b.clock.step, at); assert.equal(b.clock.rate, 0); assert.equal(b.snapshot().pausedBy, 'pause'); off(); off(); b.advance(1 / 60); assert.equal(b.clock.step, at + 1);
  assert.deepEqual(of(b.drain(), 'rate').map(e => e.data.rate), [0, 1]); assert.deepEqual(b.log().entries.filter(e => e.kind === 'rate').map(e => [e.rate, e.by]), [[0, 'pause'], [1, 'pause']]);
});
test('座位只准到它宣告的倍率；離開座位才能快轉', () => { const b = open(BUSY()); b.sit(ME); b.step(1); b.requestRate({ by: 'seat', want: 8 }); assert.equal(b.clock.rate, 1); b.leave(); b.step(1); for (let i = 0; i < 400; i++) b.advance(1 / 60); assert.equal(b.clock.rate, 8, '開場有接觸，先等 5 秒平靜'); });
test('請求只在自己那一欄的範圍裡；時間到自己取消；收尾慢慢回到 1', () => {
  let n = 0; const seen = [], c = makeClock(limits.guard, { step: () => n, run: () => { n++; return true; }, changed: (r, by) => seen.push([+r.toFixed(2), by]), note() {} });
  const off = c.request({ by: 'mode', want: 0.01 }); assert.equal(c.rate(), 0.3); off(); assert.equal(c.request({ by: 'contact', want: 0 })(), undefined); assert.equal(c.rate(), 1);
  c.request({ by: 'kill-cam', want: 0.35, forSec: 1, easeSec: 0.5 }); for (let i = 0; i < 30; i++) c.advance(1 / 60); assert.equal(+c.rate().toFixed(6), 0.35); for (let i = 0; i < 20; i++) c.advance(1 / 60); assert.ok(c.rate() > 0.6 && c.rate() < 1); for (let i = 0; i < 12; i++) c.advance(1 / 60); assert.equal(c.rate(), 1);
});
test('隔太久沒來當作暫停過；算不完就降倍率、最多欠幾步，步數不跳號', () => {
  let n = 0, t = 0; const notes = [], c = makeClock(limits.guard, { step: () => n, run: () => { n++; t += 5; return true; }, now: () => t, changed() {}, note: x => notes.push(x) });
  c.advance(3); assert.equal(n, 0); assert.equal(notes.length, 1); c.request({ by: 'seat', want: 8 }); for (let i = 0; i < 60; i++) c.advance(1 / 60); assert.ok(n >= 60 && n <= 60 * 3 + 5, String(n)); assert.ok(notes.length >= 2);
});
test('敵人有動作：快轉收回 1 倍；平靜一陣子又能快', () => { const c = makeClock(limits.guard, { step: () => 0, run: () => true, changed() {}, note() {} }); c.request({ by: 'seat', want: 8 }); assert.equal(c.rate(), 8); c.contact(); assert.equal(c.rate(), 1); for (let i = 0; i < 310; i++) c.advance(1 / 60); assert.equal(c.rate(), 8); });
test('播過場停住的前後，狀態相同', () => { const b = open(BUSY()); b.step(500); const h = b.hash(), off = b.requestRate({ by: 'cine', want: 0 }); for (let i = 0; i < 300; i++) { b.advance(1 / 60); b.snapshot(); } off(); assert.equal(b.hash(), h); });
test('畫面內插的位置在 0 到 1 之間，暫停時停在最新', () => { const b = open(BUSY()); for (let i = 0; i < 50; i++) { b.advance(1 / 144); assert.ok(b.clock.alpha >= 0 && b.clock.alpha <= 1); } b.requestRate({ by: 'pause', want: 0 }); assert.equal(b.clock.alpha, 1); });
