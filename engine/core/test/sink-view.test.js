// 快照的 `sink`：進入沉沒中那一步行為模組交一次，核心原樣帶給畫面。船的浮沉用假的，真的由船的行為填。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, named, of } from './lab.js';
import { ship, group, parts } from './fakes.js';

/** 會交船況的假船；`deep` 開場就在進水，幾秒後沉。`calls` 記交了幾次 */
const kinds = (calls, give = true) => ({ behaviors: { ...parts().behaviors, surface: { ...ship, pose(s, b) { ship.pose(s, b); if (!give || s.life !== 'dying' || b.sink) return; calls.push(1); b.sink = { flood: { t: s.flood, holes: [{ m2: s.hole, at: [-3, 1.5, 0] }], warn: null }, depth: [900, 910, 920], verdict: { sinkClass: s.sinkClass, also: [...b.also] }, at: 1.25 }; } } } });
const SINKS = () => ({ player: null, roles: [], groups: [group('lc', 'blue', 'hull', [0, 0, 0], { more: { initial: { flood: [{ zone: 'a', frac: 3.9 }] } } }), group('dry', 'blue', 'hull', [900, 0, 0]), group('foe', 'red', 'post', [30000, 0, 0])], endWhen: { t: 600 } });
/** 跑到那一艘進入沉沒中 */
const doom = (b, max = 120) => { const ev = []; for (let i = 0; i < max * 60 && named(b, 'lc')[0].life !== 'dying'; i++) ev.push(...run(b, 1 / 60)); assert.equal(named(b, 'lc')[0].life, 'dying'); return ev; };

test('沉沒中以前沒有這一格，進去那一步就有，之後同一份不變；沒沉的船一直沒有', () => {
  const calls = [], b = open(SINKS(), kinds(calls)); run(b, 1 / 60); assert.equal('sink' in named(b, 'lc')[0], false); const ev = doom(b), v = named(b, 'lc')[0], first = v.sink, was = JSON.stringify(first);
  assert.deepEqual(Object.keys(first).sort(), ['at', 'depth', 'flood', 'verdict']); assert.deepEqual(first.verdict, { sinkClass: of(ev, 'sink-verdict')[0].data.sinkClass, also: of(ev, 'sink-verdict')[0].data.also });
  run(b, 5); assert.equal(named(b, 'lc')[0].life, 'dying'); assert.equal(named(b, 'lc')[0].sink, first); assert.equal(JSON.stringify(first), was); assert.equal(calls.length, 1); assert.equal('sink' in named(b, 'dry')[0], false);
});
test('沉沒中存檔、讀回來，那一格一模一樣，行為模組不用再交', () => {
  const calls = [], b = open(SINKS(), kinds(calls)); doom(b); run(b, 2); const back = b.core.restoreBattle(b.save(), b.rules);
  assert.deepEqual(named(back, 'lc')[0].sink, named(b, 'lc')[0].sink); run(b, 3); run(back, 3); assert.equal(back.hash(), b.hash()); assert.deepEqual(named(back, 'lc')[0].sink, named(b, 'lc')[0].sink); assert.equal(calls.length, 1);
});
test('沉完了（不再是沉沒中）就拿掉；結果裡也不帶這一包', () => {
  const b = open(SINKS(), kinds([])); doom(b); for (let i = 0; i < 1500 && named(b, 'lc')[0]?.life === 'dying'; i++) run(b, 1); assert.equal(named(b, 'lc')[0].life, 'gone'); assert.equal('sink' in named(b, 'lc')[0], false); run(b, 700); const u = b.result().units.find(x => x.group === 'lc'); assert.equal('sink' in u, false);
});
test('行為模組沒交就沒有這一格，其他照舊；交不交，打出來的一樣', () => {
  const a = open(SINKS(), kinds([], false)), b = open(SINKS(), kinds([])); doom(a); doom(b); assert.equal('sink' in named(a, 'lc')[0], false); assert.equal('sink' in named(b, 'lc')[0], true); const ea = run(a, 700), eb = run(b, 700); assert.deepEqual(ea, eb); assert.deepEqual(a.result().units, b.result().units);
});
test('除錯時快照凍住：改那一包會丟例外，模擬那一份不受影響', () => {
  const b = open(SINKS(), { ...kinds([]), freeze: true }); doom(b); const v = named(b, 'lc')[0]; assert.throws(() => { v.sink.at = 9; }, TypeError); assert.throws(() => { v.sink.flood.holes.push(1); }, TypeError); assert.equal(named(b, 'lc')[0].sink.at, 1.25);
});
