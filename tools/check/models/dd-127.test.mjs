// 12.7 公分砲驅逐艦的共用參數：船身照排水量調、重心落在浮心上方、艙壁位置照給的、填了就用填的
import assert from 'node:assert/strict';
import test from 'node:test';
import { dd127, hullLines } from '../../models/patches/ship/dd-127.mjs';
import { form } from '../../models/patches/ship/destroyer.mjs';
import YU from '../../models/patches/ship/plans/yugumo-1945.mjs';
import AS from '../../models/patches/ship/plans/asashio-1945.mjs';
import HA from '../../models/patches/ship/plans/hatsuharu-1945.mjs';

const SHIPS = [YU, AS, HA]; const sum = (f, a, b, n = 600) => { let v = 0; for (let i = 0; i < n; i++) v += (f(a + ((b - a) * (i + 0.5)) / n) * (b - a)) / n; return v; };

test('船身：全長、寬、吃水照給的，水線下體積等於排水量', () => {
  for (const P of SHIPS) { const L = P.lines; assert.ok(Math.abs(L.at(-1)[0] - L[0][0] - P.length) < 0.15, P.id); assert.ok(Math.abs(Math.max(...L.map((q) => q[2])) * 2 - P.beam) < 0.03, P.id); assert.ok(Math.abs(Math.min(...L.map((q) => q[3])) + P.draft) < 0.02, P.id); assert.ok(Math.abs((sum(form(P), L[0][0], L.at(-1)[0]) * 1.025) / P.sink.massT - 1) < 0.005, P.id); }
  const fat = hullLines({ ...YU, massT: YU.massT * 1.05 }); assert.ok(sum(form({ lines: fat }), -59, 59) > sum(form(YU), -59, 59) * 1.04);
});

test('重量：加起來等於排水量，重心落在浮心正上方（差 5 公分以內）', () => {
  for (const P of SHIPS) { const f = form(P); const [a, b] = [P.lines[0][0], P.lines.at(-1)[0]]; const lcb = sum((z) => f(z) * z, a, b) / sum(f, a, b); const w = [...P.sink.weights.map((q) => [(q.z0 + q.z1) / 2, q.tons]), ...P.sink.spotWeights.map((q) => [q.z, q.tons]), ...P.guns.map((g) => [g.z, P.gunTons])]; const M = w.reduce((t, q) => t + q[1], 0); assert.ok(Math.abs(M - P.sink.massT) < 1, P.id); assert.ok(Math.abs(w.reduce((t, q) => t + q[0] * q[1], 0) / M - lcb) < 0.05, P.id); for (const q of P.sink.weights) assert.ok(q.z0 > a && q.z1 < b, `${P.id} 重量超出船身`); }
});

test('彈藥庫、魚雷管在對的艙裡；艙不為負、兩舷油艙一樣大', () => {
  for (const P of SHIPS) { const by = Object.fromEntries(P.sink.compartments.map((c) => [c.id, c])); for (const c of Object.values(by)) assert.ok(c.z1 > c.z0 && (c.volM3 ?? 1) > 0, `${P.id} ${c.id}`); assert.equal(by.WFP.volM3, by.WFS.volM3); assert.ok(P.guns[0].z > by.M1.z0 && P.guns[0].z < by.M1.z1, `${P.id} 1 號砲不在前彈藥庫上面`); assert.ok(P.guns.at(-1).z > by.M2.z0 && P.guns.at(-1).z < by.M2.z1, `${P.id} 最後一座砲不在後彈藥庫上面`); P.tubes.forEach((t, i) => { const m = P.sink.magazines.filter((q) => q.kind === 'tt')[i]; assert.ok(t.z >= m.z0 && t.z < m.z1, `${P.id} 魚雷管 ${i + 1}`); }); }
});

test('自己填的格優先；單改強度與耐久，別的不動', () => {
const DERIVED = ['sink', 'points', 'zones', 'damage', 'breaches', 'drops', 'lines', 'detail', 'hull']; const base = Object.fromEntries(Object.entries(YU).filter(([k]) => !DERIVED.includes(k))); const P = dd127({ ...base, kappa: 9, hp: { bridge: 77 } }); assert.equal(P.sink.knobs.kappa, 9); assert.equal(P.damage.find((q) => q[0] === 'bridge')[2], 77); assert.equal(P.damage.find((q) => q[0] === 'bow')[2], YU.damage.find((q) => q[0] === 'bow')[2]);
});
