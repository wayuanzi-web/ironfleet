// 試飛頁的圈飛得過去：用搖桿追下一個圈，全程不關自動拉起
import test from 'node:test';
import assert from 'node:assert/strict';
import { crossed, RINGS } from './demo/course.js';
import { battle, ME } from './stage.js';
import { SPEC } from './rig.mjs';
test('8 個圈照順序都穿得過，兩分半內飛完一輪', (t) => {
  const b = battle({ spec: { ...SPEC, loadouts: { default: [] } } }, { at: [0, 900, 0] }), clamp = (v) => Math.max(-127, Math.min(127, Math.round(v * 127))); let next = 0, was = null; b.step(90);
  for (let i = 0; i < 9000 && next < RINGS.length; i++) {
    const u = b.snapshot().units.get(ME), p = u.pos, v = u.vel; if (crossed(next, was, p)) { next++; continue; } was = [...p]; const [x, y, z] = RINGS[next], d = Math.hypot(x - p[0], z - p[2]);
    if (i % 6 === 0) { let e = Math.atan2(x - p[0], p[2] - z) - Math.atan2(v[0], -v[2]); e -= 2 * Math.PI * Math.round(e / (2 * Math.PI)); const up = Math.atan2(y - p[1], d) - Math.atan2(v[1], Math.hypot(v[0], v[2])); b.act('steer', { as: 'stick', x: clamp(e * 3), y: clamp(up * 5) }); }
    b.step(1);
  }
  t.diagnostic(`穿過 ${next} 個，${b.snapshot().t.toFixed(0)} 秒`); assert.equal(next, RINGS.length);
});
