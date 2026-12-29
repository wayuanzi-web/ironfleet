// 翔鶴、瑞鶴：位置表、產生出來的骨架單、共用檔的雜湊要一致。年代版本拿這兩艘當母檔，砲位代號改了別人會接錯
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CLASS } from '../patches/shokaku-class.mjs';
import { MOVING } from '../patches/shokaku-moving.mjs';

const ROOT = new URL('../../../', import.meta.url); const read = (p) => readFileSync(new URL(p, ROOT));
const SHIPS = [['shokaku-1944-06', 10], ['zuikaku-1944-10', 36]];
const hull = (id) => JSON.parse(read(`packs/pacific/units/${id}/hull.json`));
const near = (a, b, m) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.011, `${m}：${a} 應該是 ${b}`));

for (const [id, singles] of SHIPS) {
  test(`${id}：共用檔改過，最後一行的雜湊要跟著換（不換會拿到舊的暫存檔）`, () => {
    const all = Buffer.concat(['class', 'moving', 'close'].map((k) => read(`tools/models/patches/shokaku-${k}.mjs`)));
    const want = crypto.createHash('sha256').update(all).digest('hex').slice(0, 12);
    assert.equal(read(`tools/models/patches/${id}.mjs`).toString().trim().split('\n').at(-1), `// 共用檔 ${want}`);
  });
  test(`${id}：三聯裝 20 座、高角砲 8 座、單裝 ${singles} 挺`, () => {
    const count = {}; for (const m of hull(id).mounts) count[m.part] = (count[m.part] || 0) + 1;
    assert.equal(count['jp-25mm-triple'], 20); assert.equal(count['jp-127mm-twin'], 8); assert.equal(count['jp-25mm-single-open'], singles);
  });
  test(`${id}：砲座的代號對到位置表，左右沒有放反`, () => {
    const at = Object.fromEntries(hull(id).mounts.map((m) => [m.id, m.at])); const { ha, aa } = CLASS;
    ha.z.forEach((z, i) => { near(at[`ha${2 * i + 1}`], [ha.x, ha.y, z], `ha${2 * i + 1}`); near(at[`ha${2 * i + 2}`], [-ha.x, ha.y, z], `ha${2 * i + 2}`); });
    aa.right.forEach((z, i) => near(at[`aa${2 * i + 1}`], [aa.x, aa.y, z], `aa${2 * i + 1}`)); aa.left.forEach((z, i) => near(at[`aa${2 * i + 2}`], [-aa.x, aa.y, z], `aa${2 * i + 2}`));
    for (const [k, p] of Object.entries(CLASS.isle)) near(at[k], p, k);
    for (const k of ['aa13', 'aa14', 'aa15', 'aa16', 'aa25', 'aa26', 'aa27', 'aa28', 'aa29']) assert.ok(!at[k], `${k} 應該拿掉`);
  });
  test(`${id}：每座砲都有砲口、射界、仰角，也屬於真的分區；代號不重複`, () => {
    const h = hull(id); const zones = new Set(h.zones.map((z) => z.zone)); assert.equal(new Set(h.mounts.map((m) => m.id)).size, h.mounts.length);
    for (const m of h.mounts.filter((x) => /^(aa|ha)/.test(x.id))) { assert.ok(zones.has(m.zone), `${m.id} 的分區 ${m.zone}`); assert.ok(m.muzzles.length, `${m.id} 沒有砲口`); assert.equal(m.arc.length, 2); assert.equal(m.elev.length, 2); }
  });
  test(`${id}：任兩座砲不疊在一起`, () => {
    const g = hull(id).mounts; const gap = (a, b) => Math.hypot(...a.at.map((v, i) => v - b.at[i]));
    g.forEach((a, i) => g.slice(i + 1).forEach((b) => assert.ok(gap(a, b) > 1.2, `${a.id} 和 ${b.id} 只差 ${gap(a, b).toFixed(2)} 公尺`)));
  });
  test(`${id}：舷側的砲不會往船內開火，也不會打到旁邊的砲`, () => {
    const deg = (v) => (v * 180) / Math.PI; const g = hull(id).mounts.filter((x) => /^(aa|ha)/.test(x.id)); const covers = (m, bearing) => { const [a, b] = m.arc.map((v) => deg(v + m.yaw)); return [-360, 0, 360].some((k) => bearing + k > a && bearing + k < b); };
    for (const m of g) if (Math.abs(m.at[0]) > 14) for (const b of [30, 60, 90, 120, 150]) assert.ok(!covers(m, m.at[0] > 0 ? b : -b), `${m.id} 會隔著船身往 ${b} 度開火`);
    for (const m of g) for (const o of g) { const [dx, dy, dz] = o.at.map((v, i) => v - m.at[i]); const far = Math.hypot(dx, dz); if (o !== m && far < 8 && Math.abs(dy) < 2) assert.ok(!covers(m, deg(Math.atan2(-dx, -dz))), `${m.id} 會打到 ${far.toFixed(1)} 公尺外的 ${o.id}`); }
  });
  test(`${id}：三座升降機、四具螺旋槳、兩片舵都有接點`, () => {
    const names = JSON.stringify(hull(id).joints); for (const k of [...MOVING.lifts.map((l) => l.id), 'prop1', 'prop2', 'prop3', 'prop4', 'rud1', 'rud2']) assert.ok(names.includes(`"${k}"`), `少了 ${k}`);
    
  });
}
for (const [id] of SHIPS) test(`${id}：有旗，材質用引擎認得的名字`, () => {
  const m = JSON.parse(read(`packs/pacific/models/sea/${id}/meta.json`)); assert.ok(m.materials.includes('canvas'), '旗的材質不見了'); assert.ok(read(`tools/models/patches/${id}.mjs`).toString().includes("flags(d, ['ensign'"), '沒有掛軍艦旗');
});
test('瑞鶴沿用翔鶴的砲位：兩艘都有的代號，位置相同', () => {
  const [a, b] = SHIPS.map(([id]) => Object.fromEntries(hull(id).mounts.map((m) => [m.id, m.at]))); for (const k of Object.keys(a)) near(b[k], a[k], k);
});
