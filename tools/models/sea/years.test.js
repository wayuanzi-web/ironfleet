// 年代版本（翔鶴型三份、陽炎一份）：砲位數量、會掉的零件、甲板字、共用檔雜湊。位置本身由母檔的測試管
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ROOT = new URL('../../../', import.meta.url); const read = (p) => readFileSync(new URL(p, ROOT)); const json = (p) => JSON.parse(read(p));
const hull = (id) => json(`packs/pacific/units/${id}/hull.json`);
const count = (id) => { const n = {}; for (const m of hull(id).mounts) n[m.part] = (n[m.part] || 0) + 1; return n; };
const EARLY = ['shokaku-1942-05', 'zuikaku-1942-05']; const CARRIERS = [...EARLY, 'zuikaku-1944-06'];

for (const id of CARRIERS) {
  const mother = 'shokaku-1944-06';
  test(`${id}：共用的四個檔改過，最後一行的雜湊要跟著換`, () => {
    const all = Buffer.concat(['class', 'moving', 'close', 'years'].map((k) => read(`tools/models/patches/shokaku-${k}.mjs`)));
    assert.equal(read(`tools/models/patches/${id}.mjs`).toString().trim().split('\n').at(-1), `// 共用檔 ${crypto.createHash('sha256').update(all).digest('hex').slice(0, 12)}`);
  });
  test(`${id}：留下來的砲和母檔同一個代號、同一個位置與射界；接點、破口、分區都和母檔一樣`, () => {
    const a = hull(id); const b = hull(mother); const of = Object.fromEntries(b.mounts.map((m) => [m.id, m]));
    for (const m of a.mounts) assert.deepEqual(m, of[m.id], m.id);
    assert.deepEqual(a.joints, b.joints); assert.deepEqual(a.breaches, b.breaches); assert.deepEqual(a.zones, b.zones);
  });
}
for (const id of EARLY) test(`${id}：三聯裝 12 座、高角砲 8 座、沒有單裝；艦橋前後與艦首尾那 8 座還沒裝`, () => {
  assert.deepEqual(count(id), { 'jp-25mm-triple': 12, 'jp-127mm-twin': 8 });
  const ids = hull(id).mounts.map((m) => m.id); for (let i = 17; i <= 24; i++) assert.ok(!ids.includes(`aa${i}`), `aa${i}`);
});
test('zuikaku-1944-06：三聯裝 20 座、高角砲 8 座、單裝 10 挺', () => assert.deepEqual(count('zuikaku-1944-06'), { 'jp-25mm-triple': 20, 'jp-127mm-twin': 8, 'jp-25mm-single-open': 10 }));
test('1942 年的兩份沒有左舷那一具電探，會掉的零件少那一件，其他都在', () => {
  const all = Object.keys(hull('shokaku-1944-06').drops); assert.ok(all.includes('radar_port'));
  for (const id of EARLY) assert.deepEqual(Object.keys(hull(id).drops), all.filter((k) => k !== 'radar_port'), id);
  assert.deepEqual(Object.keys(hull('zuikaku-1944-06').drops), all);
});
test('旗：瑞鶴 1942-05 是少將旗、1944-06 是中將旗；翔鶴 1942-05 不是旗艦，沒有將旗', () => {
  const src = (id) => read(`tools/models/patches/${id}.mjs`).toString();
  assert.match(src('zuikaku-1942-05'), /radm/); assert.match(src('zuikaku-1944-06'), /vadm/); assert.doesNotMatch(src('shokaku-1942-05'), /radm|vadm/);
});
test('kagero-1942：主砲三座都會轉、各兩根砲口，第三座面向艦尾；機砲只有兩座雙聯裝', () => {
  const h = hull('kagero-1942'); assert.deepEqual(Object.keys(h.joints).filter((k) => /^T\d+$/.test(k)).sort(), ['T1', 'T2', 'T3']);
  for (const t of ['T1', 'T2', 'T3']) assert.equal(Object.values(h.muzzles).filter((m) => m.joint === t || new RegExp(`^${t}g\\d$`).test(m.joint)).length, 2, t);
  assert.ok(h.joints.T3.at[1] > h.joints.T2.at[1] + 2, '第三座要高過後面那一座'); assert.ok(h.muzzles.T3_0.dir[2] > 0.99);
  const aa = h.mounts.filter((m) => !/^TT?\d+$/.test(m.id)); assert.deepEqual(aa.map((m) => m.id).sort(), ['aa3', 'aa4']); for (const m of aa) assert.equal(m.muzzles.length, 2, m.id);
});
test('kagero-1942：T1、T2 的接點和母檔一樣', () => { const a = hull('kagero-1942').joints; const b = hull('kagero-1945').joints; for (const k of ['T1', 'T2']) assert.deepEqual(a[k], b[k]); });
