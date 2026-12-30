// 炸彈吃風：落點和獨立算的公式比，有風、無風的落點差相差 5% 以內；落點圈和真的那一顆對得上。
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './cases.mjs';
import { flight, sea, weapon } from './rig.mjs';
import { bomb, impact } from '../../engine/weapons/bomb/index.js';
const G = 9.81, w = weapon('bomb');
/** 四階龍格－庫塔，每步 1/600 秒：加速度＝重力 − k·|對空速度|·對空速度 */
function exact(pos, vel, k, wind) {
  let s = [...pos, ...vel], t = 0; const h = 1 / 600, f = (x) => { const a = x[3] - wind[0], b = x[4] - wind[1], c = x[5] - wind[2], m = k * Math.hypot(a, b, c); return [x[3], x[4], x[5], -m * a, -G - m * b, -m * c]; }, add = (x, y, m) => x.map((v, i) => v + y[i] * m);
  for (;;) { const a = f(s), b = f(add(s, a, h / 2)), c = f(add(s, b, h / 2)), d = f(add(s, c, h)), n = s.map((v, i) => v + (a[i] + 2 * b[i] + 2 * c[i] + d[i]) * h / 6); if (n[1] <= 0) { const q = s[1] / (s[1] - n[1]); return { sec: t + h * q, at: s.slice(0, 3).map((v, i) => v + (n[i] - v) * q) }; } s = n; t += h; }
}
const WINDS = [[12, 0, 0], [0, 0, 20], [-25, 0, 15]], CASES = Array.from({ length: 24 }, (_, i) => scene('bomb', i));
test('沒有阻力就是拋物線：落地時間與距離和算式差不到千分之一', () => {
  for (const s of CASES) { const r = flight(bomb, { ...w, dragK: 0 }, s), h = s.pos[1] - 1, v = s.vel[1], T = (v + Math.sqrt(v * v + 2 * G * h)) / G; assert.ok(Math.abs(r.sec / T - 1) < 1e-3, `${r.sec} ${T}`); assert.ok(Math.abs(Math.hypot(r.at[0], r.at[2]) / (Math.hypot(s.vel[0], s.vel[2]) * T) - 1) < 1e-3); }
});
test('有風和無風的落點差，和公式相差 5% 以內；阻力是 0 的完全不受風', (t) => {
  let worst = 0; for (const k of [w.dragK, 1e-4]) for (const s of CASES) { const x = { ...w, dragK: k }, p = [s.pos[0], s.pos[1] - 1, s.pos[2]], calm = flight(bomb, x, s).at, c0 = exact(p, s.vel, k, [0, 0, 0]).at;
    for (const wind of WINDS) { const a = flight(bomb, x, s, { world: sea(wind) }).at.map((v, i) => v - calm[i]), b = exact(p, s.vel, k, wind).at.map((v, i) => v - c0[i]), size = Math.hypot(b[0], b[2]), off = Math.hypot(a[0] - b[0], a[2] - b[2]); if (size > 0.2) worst = Math.max(worst, off / size); } }
  t.diagnostic(`最多差 ${(worst * 100).toFixed(2)}%`); assert.ok(worst <= 0.05, `${worst}`);
  const s = CASES[0], free = { ...w, dragK: 0 }; assert.deepEqual(flight(bomb, free, s, { world: sea([30, 0, 0]) }).at, flight(bomb, free, s).at);
});
test('落點圈和真的那一顆：有風、有阻力也差不到 1 公尺', () => { for (const s of CASES) for (const wind of [[0, 0, 0], ...WINDS]) { const out = [0, 0, 0], world = sea(wind), T = impact(w, s, world, out), r = flight(bomb, w, s, { world }); assert.ok(Math.hypot(out[0] - r.at[0], out[2] - r.at[2]) < 1, `${out} ${r.at}`); assert.ok(Math.abs(T - r.sec) < 0.05); } });
