// 整場雜湊：值不變；正式遊玩不在哪一步停下來算。
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, run, BUSY } from './lab.js';
import { group, BEHAVIORS } from './fakes.js';
import { encode, decode, hash, hashBytes } from '../codec.js';
import { limits } from '../index.js';
import { replay } from '../replay.js';

const none = { more: { ammo: {} } };
const FULL = { player: null, roles: [], goal: null, groups: [group('a', 'red', 'hull', [0, 0, 0], { count: 12, speed: 10, ...none }), group('p', 'red', 'post', [2000, 0, 0], { count: 24, ...none }), group('j', 'blue', 'jet', [0, 800, 9000], { count: 24, speed: 150, ...none }), group('v', 'red', 'track', [5000, 0, 0], { count: 12, ...none }), group('s', 'red', 'team', [7000, 0, 0], { count: 12 })] };
/** 規格寫法：先把鍵排好再抄成位元組 */
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' && !ArrayBuffer.isView(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;

test('雜湊的值和「先排好鍵再算」一樣，和鍵的先後無關；特別的數字也分得出來', () => {
  const odd = { b: 1, a: [0, -0, NaN, Infinity, -Infinity, 1e300, 0x3ffffffe, 0x3fffffff, -5], 10: 'x', 2: 'y', '01': 'z', 中: { z: null, y: undefined, x: true }, t: new Float32Array([1.5, -2]), s: 'x'.repeat(300000), e: {}, l: [] };
  assert.equal(hash(odd), hashBytes(encode(sorted(odd)))); assert.equal(hash(odd), hash(Object.fromEntries(Object.entries(odd).reverse()))); assert.deepEqual(decode(encode(odd)), odd); assert.notEqual(hash({ a: 0 }), hash({ a: -0 }));
  const b = open(BUSY()); run(b, 25); const S = decode(b.save().bytes.subarray(16)).S; assert.equal(hash(S), hashBytes(encode(sorted(S)))); assert.equal(hash(S), b.hash());
});

test('關掉每 600 步的雜湊：走出來的每一步都一樣，重播照樣對得起來', () => {
  const on = open(BUSY()), off = open(BUSY(), { marks: false }); assert.deepEqual(run(off, 40), run(on, 40)); assert.equal(off.hash(), on.hash()); assert.equal(on.hashes().length, 4); assert.deepEqual(off.hashes(), []);
  const again = open(BUSY()); assert.equal(replay(again, off.log(), { until: 2400, hashes: on.hashes(), hashNow: again.hash }), null); assert.equal(again.hash(), off.hash());
});

test('關掉以後，走的時候一次都不抄整場狀態；開著才會', () => {
  const go = marks => { let n = 0; const count = Object.fromEntries(Object.entries(BEHAVIORS).map(([k, b]) => [k, { ...b, save: s => { n++; return b.save ? b.save(s) : s; } }])), b = open(FULL, { behaviors: count, marks }); b.step(1300); return n; };
  assert.equal(go(false), 0); assert.equal(go(true), 84 * 3);
});

test('滿名額 84 個：每一步都在門檻內，不只看平均', () => {
  // 同一場跑好幾遍，每一步取最快的一次：別的程式搶走時間的那幾步會被洗掉，每次都慢的留得下來
  const best = new Float64Array(1300).fill(Infinity), worst = () => Math.max(...best.subarray(100));
  for (let k = 0; k < 8 && !(worst() <= limits.guard.stepMs); k++) { const b = open(FULL, { marks: false }); for (let i = 0; i < best.length; i++) { const t = performance.now(); b.step(1); best[i] = Math.min(best[i], performance.now() - t); if (i % 60 === 0) b.drain(); } }
  assert.ok(worst() <= limits.guard.stepMs, `最慢的一步 ${worst().toFixed(2)} 毫秒`);
});
