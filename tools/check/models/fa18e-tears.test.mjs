// F/A-18E 的斷面：從斷口往裡看不會看穿、看得到深度；撕開的邊長短不一；東西都在斷口附近；整架的翼根封板還在
import assert from 'node:assert/strict';
import test from 'node:test';
import { shapes } from '../../models/patches/fa18e.mjs';
import { C, INNER, half, sAt } from '../../models/patches/fa18e-form.mjs';

const S = shapes(); const tris = (P) => [...P.m].flatMap(([mat, s]) => Array.from({ length: s.p.length / 9 }, (_, i) => ({ mat, v: [0, 3, 6].map((k) => s.p.slice(i * 9 + k, i * 9 + k + 3)) })));
const sub = (a, b) => a.map((v, i) => v - b[i]); const X = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const D = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
// 射線碰到的第一個面：多遠、是不是正面（薄板兩面都有，算正面）。shown＝背面不算，因為畫面上看不到背面
function first(T, o, d, shown = false) { let best = { t: Infinity, front: false }; for (const { v: [a, b, c] } of T) { const [e, f] = [sub(b, a), sub(c, a)]; const h = X(d, f); const n = D(e, h); if (Math.abs(n) < 1e-12) continue; const s = sub(o, a); const u = D(s, h) / n; if (u < 0 || u > 1) continue; const w = X(s, e); const v = D(d, w) / n; if (v < 0 || u + v > 1) continue; const t = D(f, w) / n; if (t < 1e-6 || t > best.t + 1e-5 || (shown && n < 0)) continue; best = { t, front: n > 0 || (t > best.t - 1e-5 && best.front) }; 
  } return best; }
// 每個斷口：哪一塊、朝外的方向、斷面裡的取樣點
const wide = (z, y) => { const P = half(z); let x = 0; for (let i = 1; i < P.length; i++) if ((P[i - 1][1] - y) * (P[i][1] - y) <= 0) x = Math.max(x, P[i - 1][0], P[i][0]); return x; };
const body = (z) => [-0.4, -0.2, 0, 0.15].flatMap((y) => [-0.8, -0.5, -0.2, 0.1, 0.4, 0.75].map((k) => [k * wide(z, C.mid(z) + y), C.mid(z) + y, z])).filter((p) => Math.abs(p[0]) > 0.02);
const wing = (s, end) => [0.05, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85, 0.93].filter((f) => f < end).map((f) => { const m = INNER.w.mid(sAt(INNER, 1.55), f); return [s * m[0], m[1] + 0.01, m[2]]; });
const CUTS = [['nose', [0, 0, 1], body(-6.6)], ['body', [0, 0, -1], body(-6.6)], ['body', [0, 0, 1], body(5)], ['tail', [0, 0, -1], body(5)], ['body', [1, 0, 0], wing(1, 1)], ['body', [-1, 0, 0], wing(-1, 1)], ['wingR', [-1, 0, 0], wing(1, 0.7)], ['wingL', [1, 0, 0], wing(-1, 0.7)]];

test('從每個斷口往裡看：都碰得到朝外的面，而且是凹進去的，不是一片平板', () => {
  for (const [k, out, at] of CUTS) { const T = [...tris(S.fixed[k]), ...tris(S.ends[k])]; const deep = []; for (const p of at) { const hit = first(T, p.map((v, i) => v + out[i] * 0.6), out.map((v) => -v)); assert.ok(hit.front && hit.t < 1.3, `${k} 朝 ${out} 從 ${p.map((v) => v.toFixed(2))} 看進去是空的或看到背面`); deep.push(hit.t - 0.6); for (const up of [0.5, -0.5]) { const slant = [-out[0], up, -out[2]]; const side = first(T, p.map((v, i) => v + out[i] * 0.004), slant, true); assert.ok(side.t < 1.5, `${k} 朝 ${out} 從 ${p.map((v) => v.toFixed(2))} 往${up > 0 ? '上' : '下'}斜看，看穿了`); } } assert.ok(deep.filter((v) => v > 0.15).length >= at.length * 0.4, `${k} 朝 ${out} 太平：${deep.map((v) => v.toFixed(2))}`); }
});
test('撕開的蒙皮長短不一：有帶塗裝的、有燒焦的，最長超過 15 公分、不超過 45 公分', () => {
  for (const [k, out] of CUTS) { const axis = out.findIndex((v) => v); const plane = axis ? (k === 'nose' || (k === 'body' && out[2] < 0) ? -6.6 : 5) : 1.55; const beyond = tris(S.ends[k]).filter(({ mat }) => ['skin', 'char'].includes(mat)).flatMap(({ v }) => v).map((p) => (axis ? (p[2] - plane) * out[2] : p[0] * out[0] - plane * (k.startsWith('wing') ? -1 : 1))).filter((q) => q > -0.02 && q < 2); const most = Math.max(...beyond); assert.ok(most > 0.15 && most < 0.45, `${k} 朝 ${out} 最長 ${most.toFixed(2)}`); assert.ok(beyond.filter((q) => q < most / 3).length > beyond.length * 0.3, `${k} 朝 ${out} 太整齊`); }
});
test('翼根封板只給整架用，切開的塊沒有', () => { assert.ok(S.plug.tris > 60); for (const k of ['body', 'wingL', 'wingR']) assert.ok(!tris(S.fixed[k]).some(({ mat, v }) => mat === 'skin' && v.every((p) => Math.abs(Math.abs(p[0]) - 1.55) < 0.006)), k); });
