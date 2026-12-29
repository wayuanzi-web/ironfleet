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

// ── 玩法零件的狀態也要逐步相同：它讀得到單位、收得到每一件事
/** 什麼都記的玩法零件：每收到一件就數一次，並把那個單位這一刻的樣子抄下來 */
const NOSY = { id: 'strike', start: c => ({ n: 0, kinds: {}, saw: [], at0: c.units.size }), end: (_c, s) => s,
  onEvent(c, s, e) { s.n++; s.kinds[e.kind] = (s.kinds[e.kind] ?? 0) + 1; if (e.kind === 'life') { const u = c.units.get(e.who ?? e.target); s.saw.push([e.step, e.data.life, u?.life ?? null, u?.rest ?? null]); } },
  tick(c, s) { s.alive = [...c.units.values()].filter(u => u.life === 'ok').length; } };
test('玩法零件看到的單位是這一步剛算完的：畫面有沒有拍快照、除錯模式開不開，都一樣', () => {
  const go = (look, p) => { const b = open(BUSY(), p, NOSY), got = []; for (let i = 0; i < 6000; i++) { if (look) b.snapshot(); if (!b.step(1)) break; if (i % 600 === 599) got.push(b.hash()); } return { got, saw: b.save() && b.core.restoreBattle(b.save(), NOSY) && b }; };
  const a = go(false), b = go(true); assert.deepEqual(b.got, a.got); assert.deepEqual(go(true, { freeze: true }).got, a.got);
  const seen = []; const c = open(BUSY(), {}, { ...NOSY, onEvent(x, s, e) { NOSY.onEvent(x, s, e); if (e.kind === 'life' && e.data.life !== 'gone') seen.push([e.data.life, x.units.get(e.who ?? e.target)?.life]); } }); for (let i = 0; i < 6000 && c.step(1); i++) c.snapshot();
  assert.ok(seen.length > 0); for (const [told, saw] of seen) assert.equal(saw, told, '事件說的和看到的是同一刻');
});
const FAST = () => { const T = setup().tables; return { ...BUSY(), tables: { ...T, units: { ...T.units, jet: { ...T.units.jet, seats: [{ ...T.units.jet.seats[0], timeScale: [1, 4] }] } } } }; };
test('坐著快轉時碰到敵人：玩法零件一件事都不漏，1 倍、4 倍、重播三個雜湊相同', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const go = want => { const b = open({ ...FAST(), seed }, {}, NOSY); b.sit(ME); b.step(1); if (want > 1) b.requestRate({ by: 'seat', want }); while (b.clock.step < 2400) b.advance(1 / 60 + 1e-12); b.step(2412 - b.clock.step); return b; };
    const one = go(1), four = go(4), rates = four.log().entries.filter(e => e.kind === 'rate'); assert.ok(rates.some(e => e.rate === 4) && rates.some(e => e.by === 'contact'), '真的快轉過，也真的被打斷過');
    assert.equal(four.hash(), one.hash(), `種子 ${seed}：4 倍`); const c = open({ ...FAST(), seed }, {}, NOSY); assert.equal(replay(c, four.log(), { until: 2412 }), null); assert.equal(c.hash(), four.hash(), `種子 ${seed}：重播`);
  }
});
test('倍率那一件事不交給玩法零件；外殼照樣收得到，排在同一步的事件後面', () => {
  const b = open(FAST(), {}, NOSY); b.sit(ME); b.step(1); b.requestRate({ by: 'seat', want: 4 }); const ev = []; while (b.clock.step < 1200) { b.advance(1 / 60); ev.push(...b.drain()); }
  assert.ok(of(ev, 'rate').length > 1); const step = ev.map(e => e.step); assert.deepEqual(step, [...step].sort((x, y) => x - y)); assert.equal(new Set(ev.map(e => e.id)).size, ev.length); const s = b.core.restoreBattle(b.save(), NOSY); assert.equal(s.hash(), b.hash());
});
test('同一格裡搖桿動了又動回來＝沒動過，重播相同；放手以後再按住不會被吃掉', () => {
  const stick = (x, y = 0) => ({ as: 'stick', x, y });
  const go = (frame, more = () => {}) => { const b = open({ groups: [] , goal: null, endWhen: null }); b.sit({ ...SIT, unit: 1 }); b.step(1); b.act('steer', stick(5)); b.step(60); b.act('auto', 'helm'); b.step(60); frame(b); b.step(600); more(b); const c = open({ groups: [], goal: null, endWhen: null }); replay(c, b.log(), { until: b.clock.step }); assert.equal(c.hash(), b.hash()); return b; };
  const none = go(() => {}), back = go(b => { b.act('steer', stick(6)); b.act('steer', stick(5)); }); assert.equal(back.hash(), none.hash()); assert.deepEqual(back.snapshot().player.auto, ['helm'], '自動駕駛沒有被打斷');
  const moved = go(b => { b.act('steer', stick(6)); b.act('steer', stick(7)); }); assert.deepEqual(moved.snapshot().player.auto, []); assert.equal(moved.log().entries.filter(e => e.a === 'steer').at(-1).v.x, 7);
  const up = b => b.log().entries.filter(e => e.a === 'steer').slice(1).map(e => e.up ? 'up' : e.v.x);
  assert.deepEqual(up(go(b => { b.act('steer', undefined, true); b.act('steer', stick(5)); })), ['up', 5]); assert.deepEqual(up(go(b => { b.act('steer', stick(6)); b.act('steer', undefined, true); })), [6, 'up']);
  assert.deepEqual(up(go(b => { b.act('steer', stick(6)); b.act('steer', undefined, true); b.act('steer', stick(5)); })), [6, 'up', 5]);
});
test('方向量化一次就定了：正上、正下、正後方錄下來再放，還是同一個方向', () => {
  for (const dir of [[0, 1, 0], [0, -1, 0], [0, 0, 1], [1e-9, 0, 1], [0.3, 0.99999, -0.2], [0.6, -0.5, 0.4]]) {
    const b = open({ groups: [] , goal: null, endWhen: null }); b.sit({ ...SIT, unit: 1 }); b.step(1); b.act('steer', { as: 'stick', x: 1, y: 2, dir }); b.step(3); const c = open({ groups: [], goal: null, endWhen: null }); replay(c, b.log(), { until: 4 }); assert.equal(c.hash(), b.hash(), String(dir));
    const got = b.log().entries.at(-1).v.dir, n = Math.hypot(...dir); assert.ok(Math.hypot(...got.map((v, i) => v - dir[i] / n)) < 2e-4, `${dir} → ${got}`);
  }
});
