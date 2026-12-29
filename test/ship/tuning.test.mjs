// 依打法換沉沒參數、三個殉爆開關、起火時反注水減半、白名單
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFlood } from '../../engine/ship/flood/index.js';
import { dice, FULL, play, unit, way } from './shots.mjs';
const F = makeFlood(); const bb = unit('yamato-1945'); const cv = unit('shokaku-1944-06'); const dd = unit('kagero-1945');
const boom = (r) => r.news.find((n) => n.kind === 'cookoff'); const M = (magazine, more = {}) => ({ ...more, magazine });
/** 同一座砲塔 n 顆炸彈，看 sec 秒 */
const bombs = (sink, tuned, n, rnd, sec = 200) => { const t = sink.turrets[1]; return play(F, sink, tuned, Array.from({ length: n }, (_, i) => [i * 2, 'bomb', [(rnd() - 0.5) * 6, 11, t.at[2] + (rnd() - 0.5) * 6]]), { sec }); };

test('換打法：同一組命中，沉的時間不同；沒寫的格子和沉沒檔一樣', () => {
  const hits = way('cap-left', dice(5)); const a = play(F, bb, {}, hits); const b = play(F, bb, { clockScale: 60, counterFloodMaxM3: 500 }, hits); const c = play(F, bb, { clockScale: bb.clockScale }, hits);
  assert.ok(a.sinks && b.sinks); assert.ok(a.sec - b.sec > 30, `${a.sec} → ${b.sec}`); assert.equal(c.sec, a.sec);
});
test('直接殉爆：打開時 3 顆就爆，兩顆不爆；倒數從第 3 顆開始', () => {
  const r = dice(6); const on = M({ direct: true, fire: false }); const x = bombs(bb, on, 3, r); assert.equal(boom(x)?.why, 'direct'); assert.equal(boom(x).magazine, 'M2'); assert.ok(Math.abs(boom(x).t - 44) < 0.2, `${boom(x).t}`);
  assert.equal(boom(bombs(bb, on, 2, r)), undefined); const start = x.news.find((n) => n.kind === 'cookoff-start'); assert.equal(start.sec, 40); assert.ok(start.t < 4.2);
});
test('火災殉爆：關掉直接，只剩火燒；先說一聲再爆', () => {
  const x = bombs(bb, M({ direct: false, fire: true }), 4, dice(7)); assert.equal(boom(x)?.why, 'fire'); assert.ok(boom(x).t > 60 && boom(x).t < 130, `${boom(x).t}`); assert.ok(x.news.find((n) => n.kind === 'cookoff-start').t < boom(x).t - 20);
});
test('兩個都關：同一座砲塔 12 顆炸彈，一次都不爆', () => { const r = dice(8); for (let i = 0; i < (FULL ? 200 : 6); i++) assert.equal(boom(bombs(bb, M({ direct: false, fire: false }), 12, r)), undefined); });
test('直接打開：3–4 顆殉爆 95% 以上', () => { const r = dice(9); const n = FULL ? 200 : 10; let k = 0; for (let i = 0; i < n; i++) if (boom(bombs(bb, M({ direct: true }), 3 + (i % 2), r, 60))) k++; assert.ok(k >= n * 0.95, `${k}/${n}`); });
test('翻覆後殉爆：打開才爆，關掉、或沒寫的船翻過去也不爆', () => {
  const over = (sink, tuned, half) => { const s = F.create(sink, { counterFloodMaxM3: 0, ...tuned }); for (let i = 0; i < 6; i++) F.hole(s, { local: [-sink.beamWlM / 2, -3, half * (-0.35 + i * 0.12)] }); const news = []; for (let n = 0; n < 20 * 600 && !s.under; n++) { F.step(s, 5000); news.push(...s.news.splice(0)); } return news.map((n) => n.kind + (n.why ? `:${n.why}` : '')); };
  const mag = (l) => l.filter((k) => k.startsWith('cookoff')); const on = over(bb, M({ capsize: true }), 131); assert.ok(on.indexOf('capsize') >= 0 && on.findIndex((k) => /^cookoff:/.test(k)) > on.indexOf('capsize'), on.join());
  const off = over(bb, M({ capsize: false }), 131); assert.ok(off.includes('capsize')); assert.deepEqual(mag(off), []);
  for (const s of [cv, dd]) { const l = over(s, { innerBreach: 0 }, 125 * (s === cv ? 1 : 0.46)); assert.deepEqual(mag(l), [], s.id); assert.equal(s.magazine.capsize, false); }
});
test('起火後反注水減半，到時間就恢復', () => {
  const s = F.create(bb, { burnPumpSec: 10, counterFloodMaxM3: 1e5 }); for (const z of [0, -25, 25, 50]) F.hole(s, { local: [-18, -3, z] }); const go = (x, sec) => { const a = x.S.cfV; for (let n = 0; n < 20 * sec; n++) F.step(x, 5000); return x.S.cfV - a; };
  go(s, 11); const fire = F.copy(s); F.fire(fire, { local: [0, 10, 100] }); const later = F.copy(fire); const dry = go(F.copy(s), 0.5); const wet = go(fire, 0.5); assert.ok(dry > 20); assert.ok(Math.abs(wet / dry - 0.5) < 0.01, `${wet} / ${dry}`);
  go(later, 10.05); const again = F.copy(later); F.fire(again, { local: [0, 10, 100] }); const back = go(later, 0.5); assert.ok(Math.abs(go(again, 0.5) / back - 0.5) < 0.01, '火燒完那段時間以後恢復全速');
});
test('白名單以外的、不合理的、少了的都擋下', () => {
  for (const [t, why] of [[{ massT: 1 }, /不能依打法改 massT/], [{ knobs: {} }, /不能依打法改/], [{ magazine: { tons: 1 } }, /不能依打法改 magazine\.tons/], [{ counterFloodMaxM3: null }, /counterFloodMaxM3 不可以是 null/], [{ innerBreach: 2 }, /innerBreach/], [{ clockScale: 0 }, /clockScale/], [{ magazine: { directHits: 0 } }, /directHits/], [{ magazine: { direct: 'yes' } }, /direct/]]) assert.throws(() => F.create(bb, t), why);
  assert.throws(() => F.create(undefined), /沒有沉沒資料/); const { stations: _, ...less } = bb; assert.throws(() => makeFlood().create(less), /少了 stations/); assert.throws(() => makeFlood().create({ ...bb, knobs: { torqA: 1 } }), /不認得的旋鈕 torqA/);
});
