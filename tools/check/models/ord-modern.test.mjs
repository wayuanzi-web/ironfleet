// 現代彈藥：每一種都有三層、尺寸對得上查證表、面朝外、貼圖不跨格、掛架上的彈不互相插進去
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { Document } from '@gltf-transform/core';
import patch, { build, TIERS } from '../../models/patches/ord-modern.mjs';
import { RACKS, WEAPONS } from '../../models/patches/ord/form.mjs';
import { CELLS } from '../../models/patches/ord/paint.mjs';
const P = build(); const all = (g) => Object.values(g).flatMap((t) => t || []); const refs = JSON.parse(fs.readFileSync(new URL('../../../packs/common/models/air/ord-modern/refs.json', import.meta.url)));
const box = (tris) => { const lo = [9, 9, 9]; const hi = [-9, -9, -9]; for (const t of tris) for (const p of t) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } return { lo, hi, size: hi.map((v, k) => v - lo[k]) }; };
const reach = (tris) => Math.max(...tris.flat().map((p) => Math.hypot(p[0], p[1])));
const NAME = { aim9x: 'AIM-9X', aim120c: 'AIM-120C', agm65: 'AGM-65', agm84: 'AGM-84D', bomb: 'Mk 83', gbu32: 'GBU-32', gbu31: 'GBU-31', gbu38: 'GBU-38', agm154: 'AGM-154' };
const row = (id) => { const d = refs.dims.find((x) => x.item.includes(NAME[id])); const [, heads] = d.item.split('：'); const v = d.value.split('、').map((x) => Number(x.split('–').at(-1))); return Object.fromEntries(heads.split('、').map((h, i) => [h, v[i]])); };
test('查證表上的每一種彈都有模型，長、徑、翼展、重對得上', () => {
  assert.equal(refs.dims.length, Object.keys(NAME).length);
  for (const id of Object.keys(NAME)) { const want = row(id); const w = WEAPONS[id]; const near = all(P[id][0]); assert.ok(Math.abs(box(near).size[2] - want['長']) < 0.03, `${id} 長 ${box(near).size[2]}`); assert.equal(w.kg, want['重'], id); if (want['徑']) assert.ok(Math.abs(w.R * 2 - want['徑']) < 0.003, `${id} 徑`);
    const span = want['尾翼展'] || (id === 'agm154' ? 0 : want['翼展']); if (span) { const fins = near.filter((t) => t.every((p) => Math.hypot(p[0], p[1]) > w.R * 0.2 && Math.abs(Math.abs(p[0]) - Math.abs(p[1])) < 0.05)); assert.ok(Math.abs(reach(fins) * 2 - span) < 0.02, `${id} 翼展 ${reach(fins) * 2}`); } }
  assert.ok(Math.abs(box(all(P['agm154-open'][0])).size[0] - row('agm154')['翼展']) < 0.1);
});
test('三層一層比一層省，外框相近，都以彈軸中央為原點', () => {
  for (const [id, tiers] of Object.entries(P)) { const n = tiers.map((g) => all(g).length); assert.ok(n[0] > n[1] && n[1] > n[2], `${id} ${n}`); const b = tiers.map((g) => box(all(g))); for (const q of [1, 2]) for (const k of [0, 1, 2]) assert.ok(b[q].size[k] > b[0].size[k] * 0.72, `${id} 第 ${q} 層第 ${k} 軸 ${b[q].size[k]}／${b[0].size[k]}`); if (WEAPONS[id]) for (const x of b) assert.ok(Math.abs(x.lo[2] + x.hi[2]) < 0.04, `${id} 原點`); }
});
// 進氣口方盒埋進彈體的那一面朝內是對的，佔不到 3%；滑翔武器是方的，疊在背上的翼有朝下的面，放到 6%
test('彈體的面朝外、機頭朝 −Z', () => {
  for (const id of Object.keys(WEAPONS)) for (const g of P[id]) { let [good, bad] = [0, 0]; for (const [a, b, c] of g.paint) { const m = [0, 1].map((k) => (a[k] + b[k] + c[k]) / 3); const r = Math.hypot(...m); if (Math.abs(r / WEAPONS[id].R - 1) > 0.09) continue; const [u, v] = [[0, 1, 2].map((k) => b[k] - a[k]), [0, 1, 2].map((k) => c[k] - a[k])]; const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const A = Math.hypot(...n); const d = n[0] * m[0] + n[1] * m[1]; if (Math.abs(d) < A * r * 0.7) continue; if (d > 0) good += A; else bad += A; } assert.ok(good > 0 && bad < good * (id.startsWith('agm154') ? 0.06 : 0.03), `${id} 朝外 ${good}、朝內 ${bad}`); const z = (f) => { const t = g.paint.flat().filter((p) => f(p[2])); return Math.max(...t.map((p) => Math.hypot(p[0], p[1]))); }; const L = WEAPONS[id].L; assert.ok(z((v) => v < -L * 0.46) < z((v) => v > L * 0.4), `${id} 機頭`); }
});
test('貼圖：每一格不重疊，每個三角形都在同一格裡', () => {
  const C = [...CELLS.values()]; for (const [i, a] of C.entries()) for (const b of C.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.name} 和 ${b.name}`);
  for (const [id, tiers] of Object.entries(P)) for (const g of tiers) for (const t of g.paint) { const q = t.map((p) => [p[3] * 4096, p[4] * 2048]); assert.ok(C.some((c) => q.every(([x, y]) => x >= c.x - 1 && x <= c.x + c.w + 1 && y >= c.y - 1 && y <= c.y + c.h + 1)), `${id} 有三角形跨格 ${q}`); }
});
test('掛架：認得的彈都有，並排的彈體不互相插進去，彈也不插進掛架的樑', () => {
  for (const [id, r] of Object.entries(RACKS)) for (const w of r.fit.split(' ')) { assert.ok(WEAPONS[w], `${id} 的 ${w}`); const R = WEAPONS[w].R; r.spots.forEach((a, i) => { for (const b of r.spots.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > R * 2 + 0.03, `${id} 的 ${w} 太近`); for (const t of P[id][0].paint) for (const p of t) assert.ok(Math.hypot(p[0] - a[0], p[1] - a[1]) > R - 0.002, `${id} 插進 ${w}：${p.slice(0, 3)}`); }); assert.ok(Math.abs(box(all(P[id][0])).hi[1] - 0.27) < 0.01, `${id} 頂面`); }
});
test('成品：零件齊、近層只有三種材質、遠的只有一種，陳列和零件用同一份網格', async () => {
  const d = new Document(); d.createBuffer(); d.createScene().addChild(d.createNode('LOD0')); await patch(d); const by = new Map(d.getRoot().listNodes().map((n) => [n.getName(), n]));
  for (const id of Object.keys(P)) for (const [q, t] of TIERS.entries()) { const n = by.get(`part_${id}${t}`); assert.ok(n, `part_${id}${t}`); const m = n.getMesh().listPrimitives().map((p) => p.getMaterial().getName()); assert.ok(q ? m.join() === 'paint' : m.length <= 3 && m.every((x) => ['paint', 'metal', 'glass'].includes(x)), `${id}${t} ${m}`); }
  for (const id of Object.keys(P)) assert.equal(by.get(`${id}_m`).getMesh(), by.get(`part_${id}`).getMesh()); for (const k of ['aim9x', 'aim120c', 'agm65', 'agm84', 'bomb']) assert.ok(by.get(`part_${k}`), '舊的零件代號要留著');
});
