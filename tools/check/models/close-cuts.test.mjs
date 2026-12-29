// 近景分段：匯入的（大和）與自己做的走同一段程式
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { buildAny } from '../../models/lib/check.mjs';
import { buildGallery } from '../../models/lib/gallery/build.mjs';
import { camera } from '../../models/lib/gallery/shots.mjs';
import { apply, find, nodes, roots } from '../../models/lib/doc.mjs';
import { jointDiff } from '../../models/lib/inspect/checks.mjs';
import { mountsOf } from '../../models/lib/mounts.mjs';
import { joints } from '../../models/lib/meta.mjs';
import { checkCuts, joined, segOf } from '../../models/lib/segment.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
import { sand, ship } from './helper.mjs';
import { level5, open, own } from './close-helper.mjs';
const STILL = ['hull', 'deck', 'super', 'fine', 'flags', 'planes'];
// 船身這些不會動的：每個三角形的世界座標、面積，照段分（平常版看附加資料 seg，近景看在哪個檔）
function still(root, i = null) { const out = []; for (const { node } of nodes(null, [root])) { if (!STILL.includes(node.getName())) continue; const m = node.getWorldMatrix(); for (const p of node.getMesh().listPrimitives()) { const ix = p.getIndices().getArray(); const P = p.getAttribute('POSITION'); const s = p.getExtras().seg; const [a, b] = i === null ? [0, ix.length] : [s[i], s[i + 1]]; for (let k = a; k < b; k += 3) out.push([0, 1, 2].map((q) => apply(m, P.getElement(ix[k + q], [])))); } } return out; }
const area = (l) => l.reduce((t, [a, b, c]) => { const [u, v] = [b, c].map((q) => q.map((x, i) => x - a[i])); return t + Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; }, 0); const same = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol * Math.max(a, b), `${why}：${a} 和 ${b}`);
// 切面上的點，投影到船的橫剖面
const rim = (l, z) => new Set(l.flat().filter((p) => Math.abs(p[2] - z) < 0.004).map((p) => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)}`));
async function look(s, whole, r, cuts) {
  const [near, one] = [await open(s, r.index.layers.near), await open(s, whole.index.layers.close[0])]; const docs = await Promise.all(r.index.layers.close.map((l) => open(s, l))); const { close } = r.index.layers; assert.equal(close.length, cuts.length + 1); assert.deepEqual(r.rules.bad, []);
  assert.deepEqual(close.slice(1).map((c) => c.z0), cuts); assert.deepEqual(close.slice(0, -1).map((c) => c.z1), cuts); assert.ok(close[0].z0 < cuts[0] && close.at(-1).z1 > cuts.at(-1)); assert.equal(new Set(close.map((c) => c.file)).size, close.length);
  // 船身：加起來是整艘，每一段都在自己的範圍裡，切口兩邊的點對得起來
  const parts = docs.map((d) => still(find(d, 'CLOSE'))); const all = still(find(one, 'CLOSE')); same(parts.reduce((t, l) => t + area(l), 0), area(all), 0.0005, '近景各段的面積加起來等於整艘');
  const crossing = all.reduce((t, q) => t + cuts.filter((z) => q.some((p) => p[2] < z) && q.some((p) => p[2] > z)).length, 0); const more = parts.reduce((t, l) => t + l.length, 0) - all.length; assert.ok(more > 0 && more <= 2 * crossing + 50, `多出來的只有切口：多 ${more}，跨過切面的 ${crossing}`);
  parts.forEach((l, i) => { const [a, b] = [cuts[i - 1] ?? -Infinity, cuts[i] ?? Infinity]; assert.ok(l.length && l.every((q) => q.every((p) => p[2] > a - 0.02 && p[2] < b + 0.02)), `第 ${i + 1} 段沒有伸出切面`); }); cuts.forEach((z, i) => { const [a, b] = [rim(parts[i], z), rim(parts[i + 1], z)]; const miss = [...a].filter((k) => { const [x, y] = k.split(',').map(Number); return ![-1, 0, 1].some((u) => [-1, 0, 1].some((v) => b.has(`${x + u},${y + v}`))); }); assert.ok(a.size > 10 && miss.length === 0, `切口 ${z} 兩邊接得起來：${miss.length}／${a.size}`); });
  // 接點、砲座：拼回來一個不多一個不少；砲塔整座在轉軸那一段
  const back = joined(docs); assert.deepEqual(jointDiff(joints(one, 'CLOSE'), joints(back, 'CLOSE')), []); assert.deepEqual(jointDiff(joints(near, 'LOD0'), joints(back, 'CLOSE')), []); const ids = (d) => mountsOf(find(d, 'CLOSE').getExtras()).map((q) => q.id).sort(); assert.deepEqual(docs.flatMap(ids).sort(), ids(one));
  docs.forEach((d, i) => { const C = find(d, 'CLOSE'); assert.deepEqual(C.listChildren().map((n) => n.getName()), [`SEG_${'ABC'[i]}`]); for (const n of C.listChildren()[0].listChildren()) if (n.getExtras().axis) { assert.equal(segOf(n.getWorldTranslation()[2], cuts), i); assert.equal(own(n), own(find(one, n.getName())), `${n.getName()} 整座都在`); } const use = new Set(mountsOf(C.getExtras()).map((q) => q.part)); for (const p of use) if (find(one, `part_${p}`)) assert.ok(find(d, `part_${p}`), `第 ${i + 1} 段帶著自己要用的 ${p}`); });
  // 只載一段：另外幾段用平常版的範圍補，加起來是整艘，不重疊也不缺
  const flat = still(find(near, 'LOD0')); const ranges = docs.map((_, i) => still(find(near, 'LOD0'), i)); same(ranges.reduce((t, l) => t + area(l), 0), area(flat), 1e-9, '平常版的範圍不重複不漏'); ranges.forEach((l, i) => assert.ok(l.length && l.every((q) => q.every((p) => p[2] > (cuts[i - 1] ?? -Infinity) - 0.02 && p[2] < (cuts[i] ?? Infinity) + 0.02)), `平常版第 ${i + 1} 段的範圍`)); same(area(flat), area(still(find(await open(s, whole.index.layers.near), 'LOD0'))), 0.0005, '平常版只多切口'); return { docs, one, near };
}
test('匯入的大和：切成三段，接點逐字相同；只載一段，其他段用平常版補得起來', async (t) => {
  const x = await ship(t, [], { close: true }); const whole = await x.build(); assert.deepEqual([whole.index.layers.close[0].z0, whole.index.layers.close[0].z1], [null, null]); writeJson(`${x.d}/patch.json`, { ...readJson(`${x.d}/patch.json`), closeCuts: [-42, 28] }); const r = await x.build(); const { docs, one, near } = await look(x.s, whole, r, [-42, 28]);
  assert.deepEqual(docs.map((d) => ['T1', 'T2', 'T3', 'S1', 'S2'].filter((n) => find(d, n))), [['T1'], ['T2', 'S1'], ['T3', 'S2']]); const wires = (d) => JSON.parse(find(d, 'CLOSE').getExtras().wires).length; assert.equal(docs.reduce((n, d) => n + wires(d), 0), wires(one)); assert.ok(find(near, 'LOD0')); assert.equal(r.index.note, undefined);
  const g = await buildGallery(x.s.repo(), { out: x.s.out, only: x.only }); const c = await camera(g.dir, { w: 320, h: 200 }); t.after(() => c.close()); const shot = async (seg) => (await c.shot({ ref: '_fake.big', view: 'near', az: 60, zoom: 0.3, seg })).info.tris; const [n0, a, b, n1] = [await shot(''), await shot('A'), await shot('B'), await shot('')]; assert.ok(a < n0 && b < n0 && a !== b, `只換一段：${[n0, a, b]}`); assert.equal(n1, n0, '還原得回來');
});
test('自己做的船：params.json 寫 closeCuts，走同一段程式', async (t) => {
  const s = await sand(t); const d = s.at('models/sea/fake-ship-a'); level5(d); const lock = { id: 'locker-9', part: 'fake-locker', at: [2.2, 'deck', 6], yaw: 0, why: '多一個箱子', src: '測試', conf: '假設' }; writeJson(`${d}/detail/5.json`, [lock]); const build = () => { const R = s.repo(); return buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); };
  const whole = await build(); s.edit('models/sea/fake-ship-a/params.json', (p) => { p.closeCuts = [-10, 14]; }); const r = await build(); const { docs, one } = await look(s, whole, r, [-10, 14]); const boxes = (q) => (find(q, 'CLOSE').getExtras().placed?.['fake-locker'] || []).length; assert.equal(docs.reduce((n, q) => n + boxes(q), 0), boxes(one)); assert.equal(docs[2] && r.meta.tris['CLOSE'], r.index.layers.close.reduce((n, c) => n + c.tris, 0));
});
test('closeCuts 寫錯就停；沒有近景的只提醒，平常版不動', async (t) => {
  const box = { lo: [0, 0, -100], hi: [0, 0, 100] }; assert.throws(() => checkCuts([28, -42], box), /由船頭往船尾寫/); assert.throws(() => checkCuts([-42, 128], box), /128 在船外面/); checkCuts([-42, 28], box); const s = await sand(t); const build = () => { const R = s.repo(); return buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); };
  const a = await build(); s.edit('models/sea/fake-ship-a/params.json', (p) => { p.closeCuts = [-10]; }); const b = await build(); assert.equal(b.index.layers.near.file, a.index.layers.near.file); assert.match(b.rules.warn.join('\n'), /還沒有近景可以分段/); assert.ok(roots(await open(s, b.index.layers.near)).length && fs.existsSync(s.out));
});
