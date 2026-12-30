// 零式水上偵察機：尺寸照資料、三個人與浮筒都在、折翼不撞、甲板上那一架和會飛的是同一份參數
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import { shapes } from '../../models/lib/geom.mjs';
import { deck, FILE, text } from '../../models/patches/e13a/deck.mjs';
import { float } from '../../models/patches/e13a/floats.mjs';
import { PLAN } from '../../models/patches/e13a/plan.mjs';
import { SWAP } from '../../models/patches/e13a.mjs';
import { wing } from '../../models/patches/plane/form.mjs';
import { shape } from '../../models/patches/plane/make.mjs';
import { materials } from '../../models/patches/plane/materials.mjs';

const KEEL = PLAN.gear.axle[1] - PLAN.gear.tyre; // 浮筒底；patch.json 的 groundY 就是它
const PATCH = JSON.parse(fs.readFileSync(new URL('../../../packs/pacific/models/air/e13a/patch.json', import.meta.url), 'utf8'));
const px = new Uint8Array([0]); const find = (d, name) => d.getRoot().listNodes().find((n) => n.getName() === name);
const plane = (() => { const d = new Document(); d.createBuffer(); d.createScene().addChild(d.createNode('LOD0')); shape(d, find(d, 'LOD0'), PLAN, materials(d, { color: px, normal: px }, PLAN), SWAP); return d; })();
const tris = function* (n, mat) { const t = n.getWorldTranslation(); for (const p of n.getMesh().listPrimitives()) { if (mat && p.getMaterial() !== mat) continue; const [P, I] = [p.getAttribute('POSITION'), p.getIndices()]; for (let i = 0; i < I.getCount(); i += 3) yield [0, 1, 2].map((j) => P.getElement(I.getScalar(i + j), []).map((v, a) => v + t[a])); } };
const box = (pts) => { const lo = [99, 99, 99]; const hi = [-99, -99, -99]; for (const q of pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } return [lo, hi]; };
const points = (l) => l.flatMap((t) => t); const whole = () => points(find(plane, 'LOD0').listChildren().filter((n) => n.getMesh() && !n.getExtras().piece).flatMap((n) => [...tris(n)]));

test('全長、翼展、全高、翼面積照查到的', () => {
  const [lo, hi] = box(whole()); const size = hi.map((v, i) => v - lo[i]); [[14.5, 0.05], [4.7, 0.03], [11.3, 0.03]].forEach(([want, gap], i) => assert.ok(Math.abs(size[i] - want) < gap, `第 ${i} 軸 ${size[i]}，要 ${want}`));
  const W = wing({ ...PLAN, wing: { ...PLAN.wing, ext: [0, 0] } }); let area = 0; for (let i = 0; i < 2000; i++) { const s = ((i + 0.5) / 2000) * 7.25; area += ((W.te(s) - W.le(s)) * 7.25) / 1000; } assert.ok(Math.abs(area - 36) < 0.5, `翼面積 ${area}`);
});
test('三個人前後坐，都在座艙罩裡面', () => {
  const fine = find(plane, 'fine'); const face = fine.getMesh().listPrimitives().map((p) => p.getMaterial()).find((m) => m.getBaseColorFactor()[0] > m.getBaseColorFactor()[2] * 1.8 && m.getName() === 'canvas'); assert.ok(face); const heads = [...tris(fine, face)].map((t) => t[0]).filter((q) => q[1] > 0.7); const at = [-1, PLAN.middle.z - 0.03, PLAN.cockpit.rear.z + 0.05].map((z) => heads.filter((q) => Math.abs(q[2] - z) < 0.35).length); assert.ok(at.every((n) => n > 20), at.join('、'));
  for (const [, y] of heads) assert.ok(y < 1.12, `頭頂 ${y}`);
});
test('浮筒：撐得起整架、不跨過斷翼的切面；支柱上端插進機翼', () => {
  const list = float(PLAN, wing(PLAN)); const [lo, hi] = box(points(list.flatMap(([, t]) => t))); assert.ok(Math.abs(lo[1] - KEEL) < 0.02, `浮筒底 ${lo[1]}`); assert.ok(hi[0] < PLAN.cuts.wing, '浮筒跨過斷翼的切面'); const [near] = PATCH.steps[0].drops.float_r.pick; ['x', 'y', 'z'].forEach((k, i) => assert.ok(lo[i] > near[k][0] && hi[i] < near[k][1], `浮筒與支柱有一段在圈起來的方塊外面，掉的時候會留下：${k} ${lo[i]}～${hi[i]}`)); assert.ok(hi[1] > -0.72, `支柱頂 ${hi[1]}`);
  // 排水量：用每一站的斷面積加起來（公尺³）；兩個浮筒至少要全重 3.64 公噸的 1.6 倍
  const R = PLAN.floats.rows; const area = ([, k, c, h, d]) => h * (c - k) + 2 * h * (d - c) * 0.9; let v = 0; for (let i = 1; i < R.length; i++) v += ((R[i][0] - R[i - 1][0]) * (area(R[i]) + area(R[i - 1]))) / 2; assert.ok(2 * v > 3.64 * 1.6 && 2 * v < 3.64 * 2.4, `兩個共 ${2 * v}`);
});
test('折翼收到底，左右不相撞、不碰座艙罩', () => {
  const j = find(plane, 'foldR').getExtras(); const [c, s] = [Math.cos(j.max), Math.sin(j.max)]; let inner = 99; let low = 99; for (const n of [find(plane, 'foldR'), find(plane, 'ailR')]) for (const t of tris(n)) for (const q of t) { const [x, y] = [q[0] - j.pivot[0], q[1] - j.pivot[1]]; const X = x * c - y * s + j.pivot[0]; inner = Math.min(inner, X); if (X < 0.6) low = Math.min(low, x * s + y * c + j.pivot[1]); } assert.ok(inner > 0.3, `折起來最靠近中線 ${inner}`); assert.ok(low > 1.3, `座艙罩上方 ${low}`);
});
test('甲板上停的那一架：零件檔就是同一份參數算出來的，大小也和會飛的一樣', () => {
  assert.equal(fs.readFileSync(FILE, 'utf8'), text(deck(PLAN)), 'plan.mjs 改了：重跑 node tools/models/patches/e13a/deck.mjs'); const p = [...shapes(deck(PLAN).shapes).values()].flatMap((s) => s.p); const [lo, hi] = box(Array.from({ length: p.length / 3 }, (_, i) => p.slice(i * 3, i * 3 + 3)));
  const [a, b] = box(whole()); lo.forEach((v, i) => { const up = i === 1 ? -KEEL : 0; assert.ok(Math.abs(v - a[i] - up) < 0.08 && Math.abs(hi[i] - b[i] - up) < 0.08, `第 ${i} 軸 ${v}～${hi[i]}，會飛的 ${a[i] + up}～${b[i] + up}`); });
});
test('照三視圖量的比例：浮筒頭比槳帽尖還前面，槳葉打不到浮筒；停放高度跟著浮筒底', () => {
  const bow = PLAN.floats.rows[0][0]; assert.ok(PLAN.nose - bow > 0.35 && PLAN.nose - bow < 0.55, `差 ${PLAN.nose - bow}`); const deckAt = PLAN.floats.rows.find((r) => r[0] > PLAN.prop.at[2])[4]; assert.ok(-PLAN.prop.r - deckAt > 0.08, '槳葉碰到浮筒'); assert.ok(Math.abs(PATCH.groundY + KEEL) < 1e-6);
});
