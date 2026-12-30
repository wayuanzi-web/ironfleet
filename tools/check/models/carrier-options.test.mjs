// 航空母艦樣板的選項：兩舷露天走道與封閉艦艏（upper.open）、五角形升降機（lifts 的 point、gap）、艦島煙囪一體（island.base、煙囪 slot）、起重桿
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { validate } from '../../models/lib/format.mjs';
import { CARRIERS } from '../../models/patches/ship/make.mjs';

const plan = async (id) => (await import(`../../models/patches/ship/plans/${id}.mjs`)).default; const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, `${why}：${a}，應該是 ${b}`);
const inside = (pts, x, z) => { let on = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [[a, b], [c, d]] = [pts[i], pts[j]]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) on = !on; } return on; };
const deckAt = (p, x, z) => p.blocks.filter((b) => /^flight(-corner|-nose|-tail)?(-planks)?(-\d+)?$/.test(b.id) && inside(b.pts, x, z));
const dist = ([x, z], [a, b], [c, d]) => { const t = Math.min(1, Math.max(0, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(x - a - t * (c - a), z - b - t * (d - b)); };

test('封閉艦艏：機庫前面船身一路到飛行甲板底下，機庫那一段降到機庫地板，兩舷沒有立板', async () => {
  const P = await plan('taiho-1944'); const { params } = CARRIERS['taiho-1944'](P); const under = P.flight.y - P.flight.t;
  for (const s of params.stations) if (s.z < P.upper.z0) near(s.deckY, P.upper.y, 1e-6, `船身在 ${s.z}`); else if (s.z > P.upper.z0 + 0.1) assert.ok(s.deckY <= P.hangar.floor + 1e-6, `船身在 ${s.z} 高到 ${s.deckY}`); assert.ok(under - P.upper.y < 0.1, '船身和飛行甲板之間有縫');
  assert.ok(!params.blocks.some((b) => /^(strake|side-deck|after-bulkhead)/.test(b.id))); for (const id of ['gallery-rail-post', 'flight-knee', 'hangar-shutter', 'hawse']) assert.ok(params.blocks.some((b) => b.id.startsWith(id)), `沒有 ${id}`);
  for (const [z, , w] of P.flight.nose) assert.ok(w > 1.6, `前端 ${z}`); // 甲板前端蓋得住船殼的尖
});

test('五角形升降機：開口和台面同一個形狀，四周的縫一樣寬（5 公分上下），尖頭兩邊有甲板；台面不碰導軌', async () => {
  const P = await plan('taiho-1944'); const { params } = CARRIERS['taiho-1944'](P);
  for (const [i, q] of P.lifts.entries()) {
    const j = params.joints.find((x) => x.id === `elev${i + 1}`); const top = j.shapes.find((s) => s.y1 === 0).pts.map(([x, z]) => [x + j.at[0], z + j.at[2]]); assert.equal(top.length, 5); near(j.at[0], q.x, 1e-6, '中心');
    const tip = top.reduce((a, b) => ((b[1] - a[1]) * Math.sign(q.point) > 0 ? b : a)); near(tip[0], q.x, 1e-6, `${j.id} 尖頭在中線`); near(tip[1], q.z + (Math.sign(q.point) * q.l) / 2, 1e-6, `${j.id} 尖頭`);
    for (let k = 0; k < 5; k++) { const [a, b] = [top[k], top[(k + 1) % 5]]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let n = [(b[1] - a[1]) / L, (a[0] - b[0]) / L]; if (inside(top, m[0] + n[0] * 0.1, m[1] + n[1] * 0.1)) n = n.map((v) => -v); let d = 0; while (d < 0.5 && !deckAt(params, m[0] + n[0] * d, m[1] + n[1] * d).length) d += 0.005; assert.ok(d > 0.03 && d < 0.09, `${j.id} 第 ${k + 1} 邊的縫 ${d.toFixed(3)} 公尺`); }
    assert.ok(deckAt(params, q.x + q.w * 0.47, tip[1] - Math.sign(q.point) * 0.2).length, `${j.id} 尖頭旁邊沒有甲板`);
    for (const g of params.blocks.filter((b) => b.id.startsWith('lift-guide') && Math.abs(b.pts[0][1] - q.z) < q.l / 2)) { for (const p of g.pts) assert.ok(!inside(top, ...p), `${j.id} 壓到導軌`); const d = Math.min(...g.pts.flatMap((p) => top.map((a, k) => dist(p, a, top[(k + 1) % 5])))); assert.ok(d > 0.02 && d <= 0.06, `${j.id} 離導軌 ${d}`); }
  }
});

test('艦島站在往外加寬的甲板上，煙囪從艦島頂長出來、往舷外傾，開口比艦島頂高也比艦島外側遠', async () => {
  const P = await plan('taiho-1944'); const { params } = CARRIERS['taiho-1944'](P); const base = params.blocks.find((b) => b.id === 'island-base'); const [F, I] = [P.flight.y, P.island]; near(base.y1, F, 1e-6, '底座');
  for (const q of I.levels.filter((l) => l.y0 < F)) for (const [x, z] of [[q.x0 + 0.1, q.zb - 0.1], [q.x1 - 0.1, q.zb - 0.1], [q.x1 - 0.1, (q.zf + q.zb) / 2]]) assert.ok(inside(base.pts, x, z) || deckAt(params, x, z).length, `艦島角落 ${x}、${z} 懸空`);
  const roof = Math.max(...I.levels.map((q) => q.y1)); const low = params.blocks.find((b) => b.id === 'funnel'); assert.ok(low.y0 < roof - 0.2, `煙囪底 ${low.y0} 沒有插進艦島頂 ${roof}`); const tip = params.layout.funnel; assert.ok(tip[1] > roof + 6 && tip[0] > Math.max(...I.levels.map((q) => q.x1)), `煙囪口 ${tip}`);
});

test('選項不影響原來的寫法：拿掉每一個新的格子，飛鷹的結果不變；左右對調也做得出來', async () => {
  const P = await plan('hiyo-1944'); const make = CARRIERS['hiyo-1944']; const old = make(P).params; assert.ok(!old.blocks.some((b) => /^(flight-corner|flight-planks|gallery|locker|sight|crane|island-base|hawse)/.test(b.id)));
  const same = make({ ...P, sights: [], cranes: [], hangar: { ...P.hangar, sides: [[P.hangar.z0, P.hangar.half], [P.hangar.z1, P.hangar.half]] }, flight: { ...P.flight, t: 0.36, crossLines: [] }, lifts: P.lifts.map((q) => ({ ...q, x: 0, gap: undefined })) }).params; assert.deepEqual(same, old);
  const T = await plan('taiho-1944'); const left = make({ ...T, island: { ...T.island, side: -1 }, funnel: T.funnel.map((q) => ({ ...q, side: -1 })) }).params; assert.deepEqual(validate('params', left, 'left'), []); assert.ok(left.layout.funnel[0] < -15 && left.blocks.find((b) => b.id === 'island-base').pts.every(([x]) => x < 0));
});
