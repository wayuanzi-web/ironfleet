// 螺旋槳機樣板：不同外形的飛機接不接得住（九九艦爆的骨架）、切七塊、折翼、參數寫錯會說清楚
import assert from 'node:assert/strict';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { expect } from '../../models/lib/classic.mjs';
import { PLAN as A6M5 } from '../../models/patches/a6m5/plan.mjs';
import { PLAN as D3A1 } from '../../models/patches/d3a1/plan.mjs';
import { ready, stab, wing } from '../../models/patches/plane/form.mjs';
import { make, shape } from '../../models/patches/plane/make.mjs';
import { materials } from '../../models/patches/plane/materials.mjs';
import { gear } from '../../models/patches/plane/parts.mjs';
import { seed } from '../../models/patches/plane/seed.mjs';

const blank = () => { const d = new Document(); d.createBuffer(); d.createScene().addChild(d.createNode('LOD0')); return d; }; const px = new Uint8Array([0]); const find = (d, name) => d.getRoot().listNodes().find((n) => n.getName() === name);
const only = (P) => { const d = blank(); shape(d, find(d, 'LOD0'), P, materials(d, { color: px, normal: px }, P)); return d; };
const again = (P, more) => ready({ ...P, uv: undefined, ...more }); // 拿一架改幾格重算
const tris = function* (n, pick = () => true) { const t = n.getWorldTranslation(); for (const p of n.getMesh().listPrimitives()) { if (!pick(p.getMaterial())) continue; const [P, U, I] = [p.getAttribute('POSITION'), p.getAttribute('TEXCOORD_1'), p.getIndices()]; for (let i = 0; i < I.getCount(); i += 3) { const k = [0, 1, 2].map((j) => I.getScalar(i + j)); yield { p: k.map((j) => P.getElement(j, []).map((v, a) => v + t[a])), uv: U ? k.map((j) => U.getElement(j, [])) : null }; } } };
const box = (list) => { const lo = [99, 99, 99]; const hi = [-99, -99, -99]; for (const n of list) for (const { p } of tris(n)) for (const q of p) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } return [...lo, ...hi]; };
const near = (a, b, gap, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < gap, `${what} 第 ${i} 格 ${v.toFixed(3)} 和 ${b[i].toFixed(3)}`));
// 從斷口往裡看：每個點在 25 公分以內要碰到東西，不會看穿整塊
const sealed = (n, axis, at, side, pts) => { const [u, v] = [0, 1, 2].filter((k) => k !== axis); const T = [...tris(n)].map(({ p }) => p); return pts.filter(([a, b]) => !T.some((t) => { const e = (i, j) => (t[j][u] - t[i][u]) * (b - t[i][v]) - (t[j][v] - t[i][v]) * (a - t[i][u]); const w = [e(1, 2), e(2, 0), e(0, 1)]; const s = w[0] + w[1] + w[2]; if (!s || w.some((x) => x / s < 0)) return false; const d = side * ((w[0] * t[0][axis] + w[1] * t[1][axis] + w[2] * t[2][axis]) / s - at); return d > -0.2 && d < 0.25; })); };
const slice = (P, x) => { const W = wing(P); return [0.06, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88].flatMap((c) => { const [a, b] = [W.point(x, c, true), W.point(x, c, false)]; return [0.25, 0.5, 0.75].map((t) => [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }); };
const val = (async () => { const d = blank(); await make(d, D3A1); return d; })();

test('九九艦爆骨架：該有的會動零件都有，沒有的不會多出來；尺寸照參數', async () => {
  const d = await val; for (const n of ['prop', 'ailL', 'ailR', 'flapL', 'flapR', 'elevL', 'elevR', 'rudR', 'hook', 'canopy', 'foldL', 'foldR', 'brakeLL', 'brakeLR', 'bombArm', 'rearGun']) { const x = find(d, n)?.getExtras(); assert.ok(x?.pivot && x.axis && x.max > x.min, `${n} 沒有轉軸或角度`); } for (const n of ['gearML', 'gearT', 'doorML', 'part_drop-tank']) assert.equal(find(d, n), undefined, n);
  const b = box(find(d, 'LOD0').listChildren().filter((n) => n.getMesh() && !n.getExtras().piece)); assert.ok(Math.abs(b[3] - b[0] - 14.36) < 0.03, `翼展 ${b[3] - b[0]}`); assert.ok(Math.abs(D3A1.tail - D3A1.nose - 10.19) < 1e-6 && Math.abs(b[5] - D3A1.tail) < 0.06, `機尾 ${b[5]}`);
  const W = wing(D3A1); let area = 0; for (let i = 0; i < 2000; i++) { const s = ((i + 0.5) / 2000) * D3A1.wing.span; area += ((W.te(s) - W.le(s)) * D3A1.wing.span) / 1000; } assert.ok(Math.abs(area - 34.9) < 0.9, `翼面積 ${area}`); // 含翼根圓角
});
test('九九艦爆骨架：座標都是數字，塗裝每個三角形都在自己那一格', async () => {
  const d = await val; const { cells, scale, px: size } = D3A1.atlas; const C = Object.values(cells); let all = 0; let bad = 0;
  C.forEach((a, i) => { assert.ok((a.at[0] + a.size[0]) * scale <= size[0] + 1 && (a.at[1] + a.size[1]) * scale <= size[1] + 1, '超出貼圖'); for (const b of C.slice(i + 1)) assert.ok(a.at[0] >= b.at[0] + b.size[0] || b.at[0] >= a.at[0] + a.size[0] || a.at[1] >= b.at[1] + b.size[1] || b.at[1] >= a.at[1] + a.size[1], '兩格重疊'); });
  for (const n of d.getRoot().listNodes()) if (n.getMesh()) for (const { p } of tris(n)) assert.ok(p.flat().every(Number.isFinite), n.getName());
  for (const n of [...find(d, 'LOD0').listChildren(), find(d, 'foldR')]) if (n.getMesh()) for (const { uv } of tris(n, (m) => m.getNormalTexture())) { all++; const q = uv.map(([x, y]) => [(x * size[0]) / scale, (y * size[1]) / scale]); if (!C.some((r) => q.every(([x, y]) => x > r.at[0] - 0.02 && y > r.at[1] - 0.02 && x < r.at[0] + r.size[0] + 0.02 && y < r.at[1] + r.size[1] + 0.02))) bad++; } assert.ok(all > 5000); assert.equal(bad, 0);
});
test('折翼：折線以外不留在機身上；遠處的切塊把折起來的那一段補回去', async () => {
  const d = await val; const { x } = D3A1.wing.fold; const b = box([find(d, 'intact')]); assert.ok(b[3] < x + 0.01 && b[0] > -x - 0.01, `intact 到 ${b[3]}`); assert.ok(box([find(d, 'foldR')])[3] > 7.15); assert.ok(box([find(d, 'wingR_m')])[3] > 7.1 && box([find(d, 'wingL_m')])[0] < -7.1);
  const P = again(A6M5, { wing: { ...A6M5.wing, fold: { x: 2.47 } } }); const f = only(P); for (const s of ['L', 'R']) { assert.equal(find(f, `ail${s}`).getParentNode().getName(), `fold${s}`); near(find(f, `ail${s}`).getWorldTranslation(), find(only(A6M5), `ail${s}`).getWorldTranslation(), 1e-6, '副翼'); }
});
test('切五塊、七塊：合起來就是整架，斷口看不穿', () => {
  const P = again(A6M5, { cuts: { ...A6M5.cuts, outer: 3.4 }, breaks: undefined }); for (const [Q, names] of [[A6M5, ['nose', 'body', 'tail', 'wingL', 'wingR']], [D3A1, ['nose', 'body', 'tail', 'wingL', 'wingR']], [P, ['nose', 'body', 'tail', 'wingL', 'wingR', 'wingLo', 'wingRo']]]) {
    const d = only(Q); const kids = find(d, 'LOD0').listChildren().filter((n) => n.getExtras().piece); assert.deepEqual(kids.map((n) => n.getName()).sort(), [...names].sort()); near(box(kids), box([find(d, 'intact')]), 0.02, `${Q.id} ${names.length} 塊的外框`);
    const w = Q.cuts.wing; const o = Q.cuts.outer; for (const [n, at, side] of [['body', w, -1], ['wingR', w, 1], ...(o ? [['wingR', o, -1], ['wingRo', o, 1]] : [])]) assert.deepEqual(sealed(find(d, n), 0, at, side, slice(Q, at)), [], `${Q.id} ${n} 在 ${at} 看得穿`);
    const ring = (z) => { const F = [0.2, 0.5, 0.8]; const c = (Q.cuts.tail === z ? 0.1 : 0); return F.flatMap((k) => [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i) * 0.3 * k, c + Math.sin(i) * 0.3 * k])); }; for (const [n, at, side] of [['body', Q.cuts.nose, 1], ['tail', Q.cuts.tail, 1], ['body', Q.cuts.tail, -1]]) { const T = [...tris(find(d, n))].map(({ p }) => p); const open = ring(at).filter(([a, b]) => !T.some((t) => { const e = (i, j) => (t[j][0] - t[i][0]) * (b - t[i][1]) - (t[j][1] - t[i][1]) * (a - t[i][0]); const v = [e(1, 2), e(2, 0), e(0, 1)]; const s = v[0] + v[1] + v[2]; if (!s || v.some((x) => x / s < 0)) return false; const h = side * ((v[0] * t[0][2] + v[1] * t[1][2] + v[2] * t[2][2]) / s - at); return h > -0.2 && h < 0.6; })); assert.deepEqual(open, [], `${Q.id} ${n} 在 z ${at} 看得穿`); }
  }
});
test('固定起落架的整流罩朝外，輪子包在裡面、底下露出來', () => {
  const got = []; gear(D3A1, new Proxy({}, { get: (_, k) => k }), { pair: (m, t) => got.push([m, t]) }, wing(D3A1)); const vol = (T) => T.reduce((s, [a, b, c]) => s + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6, 0); const under = got.filter(([m, t]) => m === 'under' && t.length > 50); assert.equal(under.length, 2); for (const [, t] of under) assert.ok(vol(t) > 0.02, `朝裡：${vol(t)}`);
  const lim = (T, k, f) => f(...T.flat().map((p) => p[k])); const [rub] = got.filter(([m]) => m === 'rubber'); const pant = under[1][1]; assert.ok(lim(pant, 0, Math.max) > lim(rub[1], 0, Math.max) && lim(pant, 1, Math.min) > lim(rub[1], 1, Math.min) + 0.05);
});
test('空白原檔的外框就是整架，印出來的 expect 對得上', () => { const d = seed(D3A1); assert.equal(expect(d, 'airframe', { tris: 12, box: [[-7.18, -1.98, -3.9], [7.18, 1.9, 6.29]], at: [0, 0, 0] }, 'd3a1'), null); });
test('參數：補過的原樣退回；少了、互相衝突的會說清楚', () => {
  assert.equal(ready(D3A1), D3A1); assert.ok(stab(D3A1).point(1, 0, true).every(Number.isFinite)); const { wing: w, ...rest } = A6M5; void w; assert.throws(() => ready({ ...rest, uv: undefined }), /少了：wing/); const bad = (more, why) => assert.throws(() => again(A6M5, more), why);
  bad({ wing: { ...A6M5.wing, fold: { x: 3 } } }, /副翼.*中間/); bad({ wing: { ...A6M5.wing, fold: { x: 2.47 } }, cuts: { ...A6M5.cuts, outer: 3.4 } }, /不能同時用/); bad({ gear: { ...A6M5.gear, kind: 'back' } }, /不會 back/); bad({ wing: { ...A6M5.wing, flap: { kind: 'fowler', at: [1, 2] } } }, /沒有 fowler/); bad({ cuts: { ...A6M5.cuts, outer: 3.4 } }, /兩個斷面/);
});
// 從 a 往 u 打一條線，只算面向這邊的面（背面畫不出來，看起來就是破洞）；回傳最近的距離
const seen = (list, a, u) => {
  const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; let best = Infinity;
  for (const [A, B, C] of list) { const [e, f, s] = [B, C, a].map((q) => q.map((x, i) => x - A[i])); const h = cr(u, f); const k = dot(e, h); if (k < 1e-9) continue; const v = dot(s, h) / k; const g = cr(s, e); const w = dot(u, g) / k; const t = dot(f, g) / k; if (v >= 0 && w >= 0 && v + w <= 1 && t > 1e-4) best = Math.min(best, t); }
  return best;
};
test('飛行員的肩膀和身體是同一片布：從脖子旁邊到上臂，高度沒有溝也沒有階', () => {
  for (const [name, P] of [['五二型', A6M5], ['九九艦爆', D3A1]]) {
    const d = only(P); const cloth = [...tris(find(d, 'fine'), (m) => m.getName() === 'canvas')].map(({ p }) => p); const top = P.cockpit.at[1] + 0.7; const mid = P.cockpit.at[2] + 0.02;
    for (const s of [-1, 1]) for (const dz of [-0.03, 0, 0.03]) { const y = []; for (let x = 0.12; x < 0.256; x += 0.01) y.push(-seen(cloth, [s * x, top, mid + dz], [0, -1, 0])); y.slice(1).forEach((v, i) => assert.ok(v <= y[i] + 0.002, `${name} 肩膀在 ${(0.13 + i * 0.01).toFixed(2)} 公尺處往上翹`)); for (let i = 1; i + 1 < y.length; i++) assert.ok(Math.abs(y[i - 1] - 2 * y[i] + y[i + 1]) < 0.012, `${name} 肩膀在 ${(0.12 + i * 0.01).toFixed(2)} 公尺處折了一下`); }
  }
});
test('輪艙裡往上看不透光：艙頂和艙壁交接的一圈都看得到東西', () => {
  const d = only(A6M5); const g = A6M5.gear; const [x, z] = g.well; const W = wing(A6M5); const y = (W.point(x, W.frac(x, z), true)[1] + W.point(x, W.frac(x, z), false)[1]) / 2; const all = ['intact', 'body'].map((n) => find(d, n)).filter(Boolean).flatMap((n) => [...tris(n)].map(({ p }) => p)); const near = all.filter((t) => t.some((v) => Math.hypot(v[0] - x, v[2] - z) < 1)); let miss = 0;
  for (let i = 0; i < 48; i++) for (let e = 0.02; e < 0.5; e += 0.02) { const a = (i / 48) * Math.PI * 2; if (Math.cos(a) > 0.3) continue; const u = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; if (seen(near, [x, y - 0.02, z], u) > 0.7) miss++; }
  assert.equal(miss, 0, `${miss} 個方向看穿了`);
});
