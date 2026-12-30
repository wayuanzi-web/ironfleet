// 放樣（loft）：沿長度變斷面的形狀。封閉、面朝外、體積對；寫錯講得出是哪一圈
import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from '../../models/lib/format.mjs';
import { openEdges, shapes } from '../../models/lib/geom.mjs';

const of = (f) => [...shapes([{ shape: 'loft', ...f }]).values()][0].p;
const volume = (p) => { let v = 0; for (let i = 0; i < p.length; i += 9) { const [a, b, c, d, e, f, g, h, k] = p.slice(i, i + 9); v += a * (e * k - f * h) + b * (f * g - d * k) + c * (d * h - e * g); } return v / 6; }; // 面朝外才是正的
const near = (p, v) => { assert.equal(openEdges(p), 0, '要封閉'); assert.ok(Math.abs(volume(p) - v) < 0.005 * v, `${volume(p)} 要是 ${v}`); return p; };
const at = (axis, d, k = 1, pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]]) => pts.map(([a, b]) => { const q = [a * k, b * k]; q.splice(axis, 0, d); return q; });
const FOIL = [[-1, 0], [-0.4, 0.12], [0.3, 0.09], [1, 0.02], [0.3, -0.01], [-0.4, -0.06]]; // [z, y]：下緣後段往內凹
const foil = (x, k, dy = 0) => FOIL.map(([z, y]) => [x, y * k + dy, z * k]);

test('放樣：沿三個方向、順著繞或反著繞都一樣封閉、面朝外、體積對', () => {
  for (const axis of [0, 1, 2]) for (const back of [false, true]) for (const flip of [false, true]) { let R = [at(axis, 0), at(axis, 3)]; if (back) R = R.reverse(); if (flip) R = R.map((r) => r.slice().reverse()); near(of({ rings: R }), 12); }
  near(of({ rings: [at(2, 0), at(2, 3, 0.5)] }), 4 * (1 + 0.5 + 0.25)); near(of({ rings: [at(0, 0), [[3, 0, 0]]] }), 4); near(of({ rings: [[[0, 0, -3]], at(2, 0), [[0, 0, 3]]] }), 8);
});
test('放樣：斷面可以凹進去；mirror 左右各一份，兩份都面朝外', () => {
  const L = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]]; for (const axis of [0, 1, 2]) near(of({ rings: [at(axis, 0, 1, L), at(axis, 2, 1, L)] }), 10);
  const one = of({ rings: [foil(0.5, 1), foil(5, 0.6, 0.4)] }); const v = volume(one); assert.ok(v > 0); const two = near(of({ rings: [foil(0.5, 1), foil(5, 0.6, 0.4)], mirror: true }), 2 * v); assert.equal(two.length, one.length * 2); const xs = two.filter((_, i) => i % 3 === 0); assert.equal(Math.min(...xs), -5); assert.equal(Math.max(...xs), 5);
});
test('機翼用放樣：下緣每一點都落在兩個翼站位的連線上，沒有階梯', () => {
  const [a, b] = [foil(0.5, 1), foil(5, 0.6, 0.4)]; const mid = a.map((p, i) => p.map((v, k) => (v + b[i][k]) / 2)); const p = of({ rings: [a, mid, b] }); const ys = new Set(); for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] - 2.75) < 1e-9) ys.add(p[i + 1].toFixed(4)); assert.deepEqual([...ys].sort(), [...new Set(mid.map((q) => q[1].toFixed(4)))].sort());
});
test('放樣寫錯會講是哪一個、哪一圈', () => {
  const bad = (b) => validate('part', { schema: 1, type: 'ship', shapes: [{ id: 'wing', shape: 'loft', ...b }] }).join('\n'); const R = [at(0, 0), at(0, 3)];
  assert.equal(bad({ rings: R, mirror: true }), ''); assert.equal(bad({ rings: [...R, [[4, 0, 0]]] }), ''); assert.match(bad({}), /放樣 wing 要寫 rings/); assert.match(bad({ rings: [R[0]] }), /至少兩圈/); assert.match(bad({ rings: [[[0, 0, 0]], [[1, 0, 0]]] }), /至少三個點/); assert.match(bad({ rings: [[[0, 0], [1, 0], [1, 1]], R[1]] }), /\[x, y, z\]/);
  assert.match(bad({ rings: [R[0], R[1].slice(1)] }), /點數要一樣/); assert.match(bad({ rings: [R[0], [[1, 0, 0]], R[1]] }), /只有頭尾/); assert.match(bad({ shape: 'box', at: [0, 0, 0], size: [1, 1, 1], mirror: true }), /只有 loft/); assert.match(bad({ rings: R, yaw: 1 }), /只有方塊/);
  assert.throws(() => of({ id: 'wing', rings: [R[0], R[1].slice().reverse()] }), /wing 第 2 圈繞的方向和前一圈相反/); assert.throws(() => of({ id: 'wing', rings: [R[0], [[3, 0, 0], [3, 1, 0], [3, 2, 0], [3, 3, 0]]] }), /第 2 圈沒有面積/);
});
