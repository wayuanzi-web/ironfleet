// 故意做壞的模型：每一種都要被抓到，訊息要說得出哪裡壞。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { sand } from './helper.mjs';
const A = 'models/sea/fake-ship-a/params.json'; const Z = 'units/fake-ship-a/zones.src.json'; const K = 'units/fake-ship-a/sink.src.json'; const only = new Set(['_fake.fake-ship-a']);
const CASES = [
  ['材質名稱不在清單上', (s) => s.edit(A, (p) => { p.blocks[0].mat = 'steel-grey'; }), /blocks\[bridge\]\.mat 要是材質/],
  ['節點名稱不認得', (s) => s.edit(A, (p) => { p.joints[0].id = 'spinner'; }), /不認得的節點 spinner/],
  ['引用沒有的零件', (s) => s.edit(A, (p) => { p.mounts[0].part = 'ghost-gun'; }), /ghost-gun/],
  ['引用沒有的共用材質', (s) => s.edit('models/sea/fake-ship-a/spec.json', (p) => { p.materials.push('gold'); }), /沒有這個共用材質：gold/],
  ['模型有分區、耐久表沒寫', (s) => s.edit(Z, (z) => { z.zones = z.zones.filter((x) => x.zone !== 'bridge'); }), /zone_bridge，zones\.src\.json 沒有寫它的耐久/],
  ['耐久表有分區、模型沒有', (s) => s.edit(A, (p) => { p.zones = p.zones.filter((x) => x.zone !== 'bridge'); }), /分區 bridge 在模型裡沒有 zone_bridge/],
  ['火煙點掛在沒有的分區', (s) => s.edit(A, (p) => { p.points.fire_mid.zone = 'attic'; }), /attic/],
  ['有彈藥庫沒有爆點', (s) => s.edit(A, (p) => { delete p.points.blast_magazine; }), /有彈藥庫，沒有 blast_ 點/],
  ['模型和沉沒資料的切面不同', (s) => s.edit(A, (p) => { p.cuts[1] += 2; }), /切面兩邊不同/],
  ['彈藥庫對不到艙', (s) => s.edit(K, (k) => { k.magazines[0].id = 'X9'; }), /彈藥庫 X9 要和一個艙同名/],
  ['艙超出船身', (s) => s.edit(K, (k) => { k.compartments[0].z0 = -80; }), /艙 B1[^]*超出船身/],
  ['切面不到三個', (s) => { s.edit(K, (k) => { k.cuts = k.cuts.slice(0, 2); }); s.edit(A, (p) => { p.cuts = p.cuts.slice(0, 2); }); }, /至少 3 個/],
  ['落點離隔壁太近', (s) => s.edit(Z, (z) => { z.aimCells = { bow: [-33], mid: [0], stern: [30] }; }), /離隔壁只有/],
  ['射界寫了沒有的砲座', (s) => s.edit(Z, (z) => { z.arcs = { 'gun-77': [-1, 1] }; }), /沒有的砲座 gun-77/],
  ['手填的分區沒有確認外形指紋', (s) => s.edit(Z, (z) => { z.zones[5].manual = true; }), /外形指紋現在是 [0-9a-f]{12}/],
  ['零件縮放超過 3%', (s) => s.edit('models/sea/fake-ship-a/detail/3.json', (d) => { d[0].scale = 1.2; }), /縮放 1\.2，只准 ±3%/],
  ['沒有授權', (s) => s.edit('models/sea/fake-ship-a/refs.json', (r) => { delete r.source.license; }), /少了 license/],
  ['沒有登記檔', (s) => fs.rmSync(s.at('models/sea/fake-ship-a/refs.json')), /沒有 refs\.json/],
  ['沒有模擬資料', (s) => fs.rmSync(s.at(K)), /是船，要有 sink\.src\.json/],
];
for (const [name, spoil, want] of CASES) test(`抓得到：${name}`, async (t) => { const s = await sand(t); spoil(s); const r = await s.check({ only, base: null }); assert.match(r.bad.join('\n'), want); });
test('差分檔指到母檔沒有的東西：抓到', async (t) => { const s = await sand(t); s.edit('models/sea/fake-ship-a-late/variant.json', (v) => { v.remove.push('ghost'); }); assert.match((await s.check({ only: new Set(['_fake.fake-ship-a-late']), base: null })).bad.join(), /ghost/); });
test('船殼有破洞、切開封不起來：抓到', async () => { const { closed } = await import('../../models/lib/rules.mjs'); const box = (n) => { const v = [[-1, -1, -5], [1, -1, -5], [1, 1, -5], [-1, 1, -5], [-1, -1, 5], [1, -1, 5], [1, 1, 5], [-1, 1, 5]]; const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 6, 2], [3, 7, 6], [0, 7, 3], [0, 4, 7], [1, 2, 6], [1, 6, 5]]; return f.slice(n).flatMap((t) => t.flatMap((i) => v[i])); }; assert.deepEqual(closed(box(0), [-2, 0, 2], 'x'), []); assert.match(closed(box(1), [0], 'x').join(), /船殼沒有封閉/); });
