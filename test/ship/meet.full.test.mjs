// 三隊隨便碰在一起四十次，每日全套跑；要自己跑：FULL=1 node --test test/ship/meet.full.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { sea, fleet, watch } from './sea.mjs';
import { dice, FULL } from './shots.mjs';
const TYPES = ['column', 'line', 'ring', 'echelon', 'vee', 'convoy', 'stair'];
for (const k of [1, 2, 3, 4]) test(`隨便三隊往同一個地方去，十次都不撞（第 ${k} 組）`, { skip: !FULL && '每日全套才跑' }, t => {
  const r = dice(100 + k), out = []; for (let n = 0; n < 10; n++) {
    const g = [], name = []; for (let i = 0; i < 3; i++) {
      const a = r() * 2 * Math.PI, R = 3000 + r() * 2500, x = Math.sin(a) * R, z = -Math.cos(a) * R, unit = r() < 0.5 ? 'dd' : 'big', count = 1 + Math.floor(r() * 3), type = TYPES[Math.floor(r() * 7)], h = Math.atan2(-x, z) + (r() - 0.5) * 0.6;
      g.push(fleet(`g${i}`, unit, count, { type, spacingM: type === 'ring' ? 1200 : 600 }, { do: 'goto', at: [x + Math.sin(h) * 30000, 0, z - Math.cos(h) * 30000] }, { at: [x, 0, z], hdg: h, speed: unit === 'dd' ? 13 : 10 })); name.push(`${unit}×${count} ${type}`);
    }
    const near = watch(sea(g), 600); out.push(near); assert.ok(near > 25, `${name.join('、')} 最近 ${near.toFixed()}`);
  } t.diagnostic(`最近的一次 ${Math.min(...out).toFixed()} 公尺`);
});
