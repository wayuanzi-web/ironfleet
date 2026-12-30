// 螺旋槳機樣板的斷面：從斷口往裡看不會看穿、是凹進去的；撕邊長短不一；翼的斷面不碰折線、不補輪艙的洞；粗版省得夠多；沒做成品的機型也算得出來
import assert from 'node:assert/strict';
import test from 'node:test';
import { fuselage, wing } from '../../models/patches/plane/form.mjs';
import { sections } from '../../models/patches/plane/breaks.mjs';
import { PLAN as A6M5 } from '../../models/patches/a6m5/plan.mjs';
import { PLAN as A6M2 } from '../../models/patches/a6m2/plan.mjs';
import { PLAN as E13A } from '../../models/patches/e13a/plan.mjs';
import { PLAN as D3A1 } from '../../models/patches/d3a1/plan.mjs';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const X = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const D = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
const tris = (Q) => [...Q.by].flatMap(([mat, l]) => l.map((t) => ({ mat, v: t.map((p) => p.slice(0, 3)) }))); const count = (Q) => tris(Q).length;
// 沿著 d 看過去，第一個朝著眼睛的面有多遠（背面在畫面上看不到，不算）
function first(T, o, d) { let best = Infinity; for (const { v: [a, b, c] } of T) { const [e, f] = [sub(b, a), sub(c, a)]; const h = X(d, f); const n = D(e, h); if (n < 1e-12) continue; const s = sub(o, a); const u = D(s, h) / n; if (u < 0 || u > 1) continue; const w = X(s, e); const v = D(d, w) / n; if (v < 0 || u + v > 1) continue; const t = D(f, w) / n; if (t > 1e-6 && t < best) best = t; } return best; }
const PLANS = [A6M5, A6M2, E13A, D3A1]; const all = PLANS.map((P) => { const [F, W] = [fuselage(P), wing(P)]; const pick = (lite) => { const [body, wingR, aft, tail, fire, nose] = sections(P, F, W, lite).map(([, Q]) => Q); return { body, wingR, aft, tail, fire, nose }; }; return { P, F, W, fine: pick(false), lite: pick(true) }; });
// 每個斷口：朝外的方向、斷面裡的取樣點
const disc = (r, z, y = 0) => [0.35, 0.6, 0.85].flatMap((k) => range(12).map((i) => [Math.cos((i * Math.PI) / 6 + k) * r * k, y + Math.sin((i * Math.PI) / 6 + k) * r * k, z])); const range = (n) => Array.from({ length: n }, (_, i) => i);
const spots = ({ P, F, W }) => { const T = F.S(P.cuts.tail); const small = Math.min(T.w, T.top - T.yc, T.yc - T.bot) * 0.95; const x = P.cuts.wing; const chord = [0.06, 0.15, 0.25, 0.4, 0.5, 0.6, 0.7].map((c) => [x, (W.point(x, c, true)[1] + W.point(x, c, false)[1]) / 2, W.point(x, c, true)[2]]); return { body: [[1, 0, 0], chord], wingR: [[-1, 0, 0], chord], aft: [[0, 0, 1], disc(small, P.cuts.tail, T.yc)], tail: [[0, 0, -1], disc(small, P.cuts.tail, T.yc)], fire: [[0, 0, -1], disc(Math.min(F.S(P.front).w, F.S(P.front).top) * 0.9, P.front)], nose: [[0, 0, 1], disc(P.cowl.inner.at(-1)[1] * 0.95, P.cowl.z1)] }; };

test('四型每個斷口往裡看都不會看穿；翼根與後機身是凹進去的，機首後面看得到引擎', () => {
  for (const one of all) for (const lite of [false, true]) for (const [k, [out, at]] of Object.entries(spots(one))) { const T = tris(one[lite ? 'lite' : 'fine'][k]); const deep = at.map((p) => first(T, p.map((v, i) => v + out[i] * 0.4), out.map((v) => -v)) - 0.4); const what = `${one.P.id} ${k}${lite ? ' 粗版' : ''}`; assert.ok(deep.every((v) => v < 0.8), `${what} 看穿了：${deep.map((v) => v.toFixed(2))}`); if (['body', 'wingR', 'aft', 'tail'].includes(k)) assert.ok(deep.filter((v) => v > 0.12).length > at.length * 0.4, `${what} 太平：${deep.map((v) => v.toFixed(2))}`); }
});
test('撕開的蒙皮帶著塗裝、長短不一，最長 5 到 45 公分', () => {
  for (const one of all) for (const [k, [out, at]] of Object.entries(spots(one))) { if (k === 'nose') continue; const ax = out.findIndex((v) => v); const l = tris(one.fine[k]).filter(({ mat }) => mat === 'skin').flatMap(({ v }) => v).map((p) => (p[ax] - at[0][ax]) * out[ax]); const low = Math.min(...l); const most = Math.max(...l); assert.ok(most > 0.05 && most < 0.45, `${one.P.id} ${k} 最長 ${most.toFixed(2)}`); assert.ok(l.filter((v) => v - low < (most - low) / 3).length > l.length * 0.3, `${one.P.id} ${k} 太整齊`); }
});
test('機首後面有引擎附件、八根拗斷的引擎架；防火牆那一邊也有八根斷頭，位置對得上', () => {
  for (const { P, fine } of all) { const k = P.engine.k; const steel = (Q, z) => tris(Q).filter(({ mat }) => ['steel', 'soot'].includes(mat)).flatMap(({ v }) => v).filter(z); for (const i of range(8)) { const a = Math.PI / 8 + (i * Math.PI) / 4 + (i % 2 ? -0.18 : 0.18); const c = [Math.cos(a) * 0.44 * k, Math.sin(a) * 0.44 * k]; for (const [n, Q] of [['機首', fine.nose], ['防火牆', fine.fire]]) assert.ok(steel(Q, () => true).some((p) => Math.hypot(p[0] - c[0], p[1] - c[1]) < 0.06), `${P.id} ${n}第 ${i + 1} 根引擎架不見了`); } assert.ok(tris(fine.nose).filter(({ mat }) => ['engine', 'bare', 'steel', 'black'].includes(mat)).length > 1500, `${P.id} 引擎後面太空`); }
});
test('翼的斷面不伸過折線；下表面被輪艙挖掉的那一段沒有撕開的蒙皮', () => {
  for (const { P, W, fine } of all) { const x = P.cuts.wing; if (P.wing.fold) assert.ok(Math.max(...tris(fine.wingR).flatMap(({ v }) => v.map((p) => p[0]))) < P.wing.fold.x, `${P.id} 伸過折線`); const g = P.gear; if (g.kind !== 'in' || x < g.well[0] || x > g.x + 0.12) continue; const bad = tris(fine.body).filter(({ mat, v }) => mat === 'skin' && v.every((p) => p[2] > g.z - 0.08 && p[2] < g.z + 0.07 && p[1] < (W.point(x, W.frac(x, p[2]), true)[1] + W.point(x, W.frac(x, p[2]), false)[1]) / 2)); assert.equal(bad.length, 0, `${P.id} 輪艙的洞補起來了`); }
});
test('粗版不到細版的兩成，每次算出來都一樣', () => { for (const { P, F, W, fine, lite } of all) { for (const k in fine) assert.ok(count(lite[k]) < count(fine[k]) * 0.2, `${P.id} ${k} 粗版 ${count(lite[k])}／${count(fine[k])}`); assert.deepEqual(tris(sections(P, F, W)[0][1]), tris(fine.body)); } });
