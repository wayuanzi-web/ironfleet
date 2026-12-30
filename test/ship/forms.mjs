// 七種隊形共用的測法：八艘直走、右轉、掉頭，量最近的船身距離與最後離位置多遠。
import test from 'node:test';
import assert from 'node:assert/strict';
import { sea, fleet, watch, units, wrap, UNITS, RAD } from './sea.mjs';
import { station } from '../../engine/core/roster.js';

const WAYS = { 直走: [0, 0, -60000], 右轉: [60000, 0, 0], 掉頭: [1, 0, 60000] };
/** 每一艘離自己該在的位置幾公尺：隊形跟著現在的朝向擺回去，取最合的那一個朝向 */
function misfit(l, f) {
  let best = Infinity; for (let a = 0; a < 360; a += 2) { const c = Math.cos(a * RAD), s = Math.sin(a * RAD), p = l.map((_, i) => { const [r, b] = station(f, i, l.length); return [c * r - s * b, s * r + c * b]; }), mean = q => [q.reduce((n, v) => n + v[0], 0) / q.length, q.reduce((n, v) => n + v[1], 0) / q.length], m = mean(p), w = mean(l.map(u => [u.pos[0], u.pos[2]])); best = Math.min(best, Math.max(...l.map((u, i) => Math.hypot(u.pos[0] - w[0] - p[i][0] + m[0], u.pos[2] - w[1] - p[i][1] + m[1])))); } return best;
}
/** 一種隊形一個測試；分在三個檔，好同時跑 */
export const forms = types => { for (const type of types) test(`隊形 ${type}：八艘直走、右轉 90 度、掉頭，各跑 3 分鐘都不互撞；之後五到七分鐘內回到間距的三成以內`, () => {
  for (const [unit, spacingM] of type === 'ring' ? [['dd', 1500]] : [['dd', 600], ['big', 700]]) for (const way in WAYS) {
    const f = { type, spacingM }, b = sea([fleet('a', unit, 8, f, { do: 'goto', at: WAYS[way] })]), near = watch(b, 180); assert.ok(near > UNITS[unit].size.hi[2], `${unit} ${way} 最近 ${near.toFixed()}`); watch(b, type === 'column' ? 420 : 300); const l = units(b), off = misfit(l, f);
    assert.ok(off < spacingM * (type === 'ring' ? 0.2 : 0.3), `${unit} ${way} 離位置 ${off.toFixed()}`); assert.ok(l.every(u => Math.abs(wrap(u.hdg - Math.atan2(WAYS[way][0], -WAYS[way][2]))) < 0.45 && u.speed > 6), `${unit} ${way} ${l.map(u => (u.hdg / RAD).toFixed()).join(' ')}`);
  }
}); };
