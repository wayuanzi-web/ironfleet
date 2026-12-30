// 彈的分格：先篩一遍，不能漏掉任何一個碰得到、擦得到的；先後照編號；彈少或彈太快就全部比。
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, FEW } from '../grid.js';
import { next, stream } from '../rng.js';

const unit = (id, pos, reach, prev = pos, x = {}) => ({ id, entered: true, left: null, body: { pos, prevPos: prev, reach, rest: null }, ...x });
test('亂數擺 60 個單位、2,000 枚彈：全部比會碰到的，分格裡一定有，而且照編號排', () => {
  const rng = stream(11, 'grid'), r = k => (next(rng) - 0.5) * 2 * k, g = makeGrid(); let hit = 0, seen = 0;
  for (let round = 0; round < 20; round++) {
    const wide = round % 4 === 3 ? 3e6 : 3000, units = Array.from({ length: 60 }, (_, i) => { const p = [r(wide), r(300), r(wide)]; return unit(i + 1, p, 5 + next(rng) * 140, p.map(v => v + r(6))); }); g.fill(units, 100);
    for (let i = 0; i < 100; i++) {
      const u = units[Math.floor(next(rng) * 60)], s = next(rng) * 60, far = u.body.reach + s + 50, pos = u.body.pos.map(v => v + r(far)), l = g.by(pos, s); seen += l.length;
      for (const x of units) { const b = x.body, m = Math.hypot(...b.pos.map((v, k) => v - b.prevPos[k])); if (Math.hypot(...b.pos.map((v, k) => v - pos[k])) <= b.reach + s + 50 + m) { hit++; assert.ok(l.includes(x), `第 ${round} 輪：漏了 ${x.id}`); } }
      for (let k = 1; k < l.length; k++) assert.ok(l[k].id > l[k - 1].id);
    }
  }
  assert.ok(hit > 1000, String(hit)); assert.ok(seen < 2000 * 60 / 3, `沒有真的篩：${seen}`);
});
test('不在場的不放；上一步的不留；彈少、彈一步飛太遠就全部比', () => {
  const g = makeGrid(), a = unit(1, [0, 0, 0], 10), out = unit(2, [0, 0, 0], 10, [0, 0, 0], { left: 'withdrawn' }), wait = unit(3, [0, 0, 0], 10, [0, 0, 0], { entered: false }), all = [a, out, wait];
  g.fill(all, FEW + 1); assert.deepEqual(g.by([0, 0, 0], 10), [a]); assert.deepEqual(g.by([90000, 0, 0], 10), []); assert.equal(g.by([0, 0, 0], 61), all); assert.equal(g.by([0, 0, 0], NaN), all);
  a.body.pos = [9000, 0, 0]; a.body.prevPos = [9000, 0, 0]; g.fill(all, FEW + 1); assert.deepEqual(g.by([0, 0, 0], 10), []); assert.deepEqual(g.by([9000, 0, 0], 10), [a]); g.fill(all, FEW); assert.equal(g.by([0, 0, 0], 10), all);
});
