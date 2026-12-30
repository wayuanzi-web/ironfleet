// 大和 5 級的資料：每座砲都要寫屬於哪一區、每一區都有起火或冒煙的地方、沉沒情境照經典版一個字不差。
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createHash } from 'node:crypto';
const U = new URL('../../../packs/pacific/units/yamato-1945/', import.meta.url); const J = (f) => JSON.parse(fs.readFileSync(new URL(f, U), 'utf8')); const hull = J('hull.json');
const BODY = new Set(['bow', 'mid', 'stern']);
function mountErrors(h) {
  const zones = new Map(h.zones.map((z) => [z.zone, z]));
  return h.mounts.flatMap((m) => {
    if (!m.zone) return [`${m.id} 沒有填屬於哪一區`]; const z = zones.get(m.zone); if (!z) return [`${m.id} 填了不存在的分區 ${m.zone}`]; if (BODY.has(m.zone)) return [`${m.id} 填成船身 ${m.zone}，要填它自己那一區`];
    return m.at.every((v, i) => Math.abs(v - z.at[i]) <= z.size[i] / 2 + 1) ? [] : [`${m.id} 站在 ${m.zone} 外面超過 1 公尺`];
  });
}
test('71 座砲都填了屬於哪一區，位置也對得上', () => { assert.equal(hull.mounts.length, 71); assert.deepEqual(mountErrors(hull), []); });
test('沒填、填了不存在的、填錯邊的都會擋', () => {
  const broken = (zone) => mountErrors({ ...hull, mounts: hull.mounts.map((m) => (m.id === 'aa1' ? { ...m, zone } : m)) });
  assert.deepEqual(broken(null), ['aa1 沒有填屬於哪一區']); assert.deepEqual(broken('no-such'), ['aa1 填了不存在的分區 no-such']); assert.match(broken('aa-port')[0], /外面/); assert.match(broken('mid')[0], /船身/);
});
test('主砲塔接到自己的彈藥庫', () => { for (const n of [1, 2, 3]) { const m = hull.mounts.find((x) => x.id === `T${n}`); assert.deepEqual([m.zone, m.magazine], [`turret-${n}`, `magazine-${n}`]); } });
test('艦橋分區在塔樓上，前副砲塔有自己的分區', () => {
  const z = (id) => hull.zones.find((x) => x.zone === id); const in_ = (p, b) => p.every((v, i) => Math.abs(v - b.at[i]) <= b.size[i] / 2);
  assert.ok(in_([0, 30, 2], z('bridge'))); assert.ok(!in_([0, 15, -12.7], z('bridge'))); assert.ok(in_([0, 15, -12.7], z('secondary-1')));
});
test('每一區至少一個起火或冒煙的地方，每一邊都有漏油點', () => {
  const p = Object.entries(hull.points); for (const z of hull.zones) assert.ok(p.some(([n, q]) => q.zone === z.zone && /^(fire|smoke)_/.test(n)), `${z.zone} 沒有起火或冒煙的地方`);
  const oil = p.filter(([n]) => n.startsWith('leak_oil_')).map(([, q]) => Math.sign(q.at[0])); assert.equal(oil.filter((s) => s > 0).length, 3); assert.equal(oil.filter((s) => s < 0).length, 3);
});
test('沉沒情境 8 種，和經典版完全相同', () => {
  const c = J('sink.src.json').cases; assert.deepEqual(Object.keys(c), ['hist', 'bow2', 'stern2', 'one', 'keel1', 'keel2', 'light', 'mag2']);
  assert.equal(createHash('sha256').update(JSON.stringify(c)).digest('hex').slice(0, 16), '0000dcd6fe2b05ba'); assert.deepEqual(J('sink.json').cases, c);
});
// 每一個起火、冒煙、漏油、漏汽的點，離船上最近的面不可以超過 1.5 公尺，不然火會燒在半空。爆炸點（blast_）在彈藥庫裡面，不算。
// 用原檔的網格量：甲板與塔樓沒有改過，1 秒就好；修補過、加了小件的平常版只會更近（2026-12-30 兩邊都量過）。
const NEAR = 1.5; const skin = async () => { const { open } = await import('../../models/lib/classic.mjs'); const { flatten } = await import('../../models/lib/inspect/scene.mjs'); return flatten(await open(new URL('../../../packs/pacific/models/sea/yamato-1945/source.glb', import.meta.url).pathname)).p; };
const floating = async (points, p) => {
  const { triGap } = await import('../../models/lib/inspect/touch.mjs'); const out = [];
  for (const [name, { at }] of Object.entries(points)) {
    if (name.startsWith('blast_')) continue; const q = [...at, ...at, ...at]; let best = Infinity;
    for (let t = 0; t < p.length / 9; t++) { let far = 0; for (let k = 0; k < 3; k++) { const [a, b, c] = [p[t * 9 + k], p[t * 9 + 3 + k], p[t * 9 + 6 + k]]; far = Math.max(far, Math.min(a, b, c) - at[k], at[k] - Math.max(a, b, c)); } if (far < best) best = Math.min(best, triGap(p, t * 9, q, 0)); }
    if (best > NEAR) out.push(`${name} 離最近的面 ${best.toFixed(1)} 公尺`);
  } return out;
};
test('起火、冒煙、漏油點都貼著船，沒有懸在半空；懸空的會被抓到', async () => {
  const p = await skin(); assert.ok(p.length > 9e4); assert.ok(Object.keys(hull.points).length > 40); assert.deepEqual(await floating(hull.points, p), []);
  assert.deepEqual(await floating({ fire_boiler: { at: [16.8, 33.24, 1] }, smoke_aft_bridge: { at: [0, 29, 40.5] } }, p), ['fire_boiler 離最近的面 10.3 公尺', 'smoke_aft_bridge 離最近的面 2.9 公尺']); // 第 1 輪審核抓到的兩個
});
