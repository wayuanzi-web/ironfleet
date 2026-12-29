// 操作重播：同一段操作，新的飛行和經典版錄下的一樣。容許值是試搬時訂的：位置 1 公尺、速度 0.5 公尺／秒、姿態 0.5 度、G 0.05。
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixedWing as W } from '../../engine/air/index.js';
import { SEGMENTS } from './segments.mjs';
import { apart, baseline, fly } from './rig.mjs';
const TOL = { pos: 1, vel: 0.5, att: 0.5, g: 0.05 };
for (const seg of SEGMENTS) test(`${seg.id} ${seg.name}：和經典版相同；半路存檔還原，後面一個位元都不差`, (t) => {
  const base = baseline(seg.id), mine = fly(seg), m = apart(base.rows, mine); assert.equal(mine.length, base.rows.length);
  t.diagnostic(`位置 ${m.pos.toFixed(3)} 公尺、速度 ${m.vel.toFixed(3)}、姿態 ${m.att.toFixed(3)} 度、G ${m.g.toFixed(4)}`);
  for (const k in TOL) assert.ok(m[k] <= TOL[k], `${k} 差 ${m[k]}`);
  assert.deepEqual(base.rows.map((r) => r[12]), mine.map((r) => r[12]), '自動拉起的時機要一樣');
  const at = Math.round(seg.sec * 0.4) * 120, again = fly(seg, (s, i) => { if (i !== at) return s; const file = JSON.stringify(W.save?.(s) ?? s); s.body.pc = 9; s.hand.neg = 5; return JSON.parse(file); }); assert.deepEqual(again, mine);
});
test('反證：滿推改成 0.95 就抓得到', () => { const m = apart(baseline('02-full180').rows, fly({ ...SEGMENTS[1], ev: [[0.5, { ez: [0.95, 0] }]] })); assert.ok(m.pos > TOL.pos, `只差 ${m.pos}`); });
