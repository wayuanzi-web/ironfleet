// 飛行性能 6 項：要落在公開數字的合理範圍。範圍照經典版；持續轉彎率的對照值是 15.35（乾淨起始，試搬報告 1.1）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoThrottle, fly, G0, look, move } from '../../engine/air/body.js';
import { plane, tick } from './rig.mjs';
const BANDS = { vmaxSL: [0.95, 1.15], vmax12k: [1.6, 2.0], climbSL: [190, 270], susTurn: [13, 21], gmax: [7.1, 7.9], approach: [128, 145] };
const DT = 1 / 120, V = (s) => Math.hypot(...s.body.vel), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const run = (s, sec, f) => { for (let i = 0; i < sec * 120; i++) fly(s.body, f(look(s.body), i), DT); return s; };
/** 守住高度 */
const hold = (s, alt, throttle = 1, bank = 0) => (e) => move({ bank, throttle, n: (Math.cos(e.gamma) + clamp((alt - s.body.pos[1]) / 150 - e.gamma * 3, -0.4, 0.4)) / Math.cos(bank) });
const check = (t, k, v) => { t.diagnostic(`${k} ${v.toFixed(2)}（${BANDS[k].join('～')}）`); assert.ok(v >= BANDS[k][0] && v <= BANDS[k][1], `${k} ${v}`); };
test('低空、高空的極速', (t) => { let s = plane({ alt: 300, v: 250, thr: 1 }); check(t, 'vmaxSL', run(s, 240, hold(s, 300)).body.mach); s = plane({ alt: 12000, v: 350, thr: 1 }); check(t, 'vmax12k', run(s, 400, hold(s, 12000)).body.mach); });
test('低空爬升率：一秒多出來的動能換成高度', (t) => { const s = plane({ alt: 300, v: 230, thr: 1 }); run(s, 2, hold(s, 300)); const v0 = V(s); run(s, 1, hold(s, 300)); check(t, 'climbSL', V(s) * (V(s) - v0) / G0); });
test('持續轉彎率：速度不掉的最大坡度', (t) => {
  let best = 0; for (const v of [170, 200, 230, 260]) { let lo = 0.2, hi = 1.37; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2, s = plane({ v, thr: 1 }); run(s, 15, hold(s, 3000, 1, m)); if (V(s) >= v - 1 && Math.abs(s.body.pos[1] - 3000) < 150) lo = m; else hi = m; } best = Math.max(best, G0 * Math.tan(lo) / v * 57.3); }
  check(t, 'susTurn', best); assert.ok(Math.abs(best - 15.35) < 0.2, `和試搬的 15.35 差 ${best - 15.35}`);
});
test('最大過載', (t) => { const s = plane({ v: 300, thr: 1 }); let g = 0; for (let i = 0; i < 180; i++) { tick(s, { steer: { as: 'direct', x: 0, y: 127 } }); g = Math.max(g, s.body.g); } check(t, 'gmax', g); });
// 照經典版的量法：從 235 公尺沿 3.5 度下滑道飛 25 秒，量的時候在 120 公尺左右
test('進場速度：放下起落架與襟翼，自動油門維持進場攻角', (t) => { const s = plane({ alt: 235, v: 74, thr: 0.3 }), b = s.body; b.gear = b.flaps = true; run(s, 25, (e) => move({ throttle: autoThrottle(b, e, 0, DT), n: Math.cos(e.gamma) + clamp((-0.061 - e.gamma) * 4, -0.2, 0.2) })); check(t, 'approach', V(s) * 1.944); });
