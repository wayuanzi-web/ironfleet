// 故意做壞的模型：每一種都要被抓到，訊息要說得出哪裡壞。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { sand } from './helper.mjs';
import { buildAny } from '../../models/lib/check.mjs';
import { find } from '../../models/lib/doc.mjs';
import { read } from '../../models/lib/process.mjs';
import { hashOf } from '../../models/lib/sinkcheck.mjs';
import { readJson, writeJson } from '../../models/lib/util.mjs';
const A = 'models/sea/fake-ship-a/params.json'; const Z = 'units/fake-ship-a/zones.src.json'; const K = 'units/fake-ship-a/sink.src.json'; const D3 = 'models/sea/fake-ship-a/detail/3.json'; const only = new Set(['_fake.fake-ship-a']);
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
  ['船少了分區來源，產不出 hull.json', (s) => fs.rmSync(s.at(Z)), /是船，要有 zones\.src\.json/],
  ['分區是什麼做的拼錯', (s) => s.edit(Z, (z) => { z.zones[0].mat = 'stell'; }), /zones\[bow\]\.mat 要是 ?steel/],
  ['同一份細節檔裡同代號', (s) => s.edit(D3, (d) => { d[1].id = d[0].id; }), /零件 locker-1 重複/],
  ['細節零件和砲座同代號', (s) => s.edit(D3, (d) => { d[0].id = 'gun-1'; }), /gun-1 和砲座同代號/],
  ['沒有模擬資料', (s) => fs.rmSync(s.at(K)), /是船，要有 sink\.src\.json/],
];
for (const [name, spoil, want] of CASES) test(`抓得到：${name}`, async (t) => { const s = await sand(t); spoil(s); const r = await s.check({ only, base: null }); assert.match(r.bad.join('\n'), want); });
test('差分檔指到母檔沒有的東西：抓到', async (t) => { const s = await sand(t); s.edit('models/sea/fake-ship-a-late/variant.json', (v) => { v.remove.push('ghost'); }); assert.match((await s.check({ only: new Set(['_fake.fake-ship-a-late']), base: null })).bad.join(), /ghost/); });
test('船殼有破洞、切開封不起來：抓到', async () => { const { closed } = await import('../../models/lib/rules.mjs'); const box = (n) => { const v = [[-1, -1, -5], [1, -1, -5], [1, 1, -5], [-1, 1, -5], [-1, -1, 5], [1, -1, 5], [1, 1, 5], [-1, 1, 5]]; const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 6, 2], [3, 7, 6], [0, 7, 3], [0, 4, 7], [1, 2, 6], [1, 6, 5]]; return f.slice(n).flatMap((t) => t.flatMap((i) => v[i])); }; assert.deepEqual(closed(box(0), [-2, 0, 2], 'x'), []); assert.match(closed(box(1), [0], 'x').join(), /船殼沒有封閉/); });

// ---- 第 1 輪審核自己做的壞樣本 ----
const T = 'models/parts/fake-turret/params.json'; const SA = 'models/sea/fake-ship-a/spec.json'; const LATE = 'models/sea/fake-ship-a-late'; const signed = (r) => r.rows.map((x) => x.code).filter(Boolean).map((c) => `主控看過：${c}`).join('\n');
const locker = (id, o = {}) => ({ id, part: 'fake-locker', at: [2.2, 'deck', 6], yaw: 0, why: '多一個箱子', src: '測試', conf: '假設', ...o });
test('共用砲塔零件的外形放大 1.5 倍：每一艘都是約定變更', async (t) => {
  const s = await sand(t); s.edit(T, (p) => { for (const x of p.shapes) { if (x.size) x.size = x.size.map((v) => v * 1.5); if (x.r) x.r *= 1.5; } }); await s.write(); const r = await s.check(); const use = r.rows.filter((x) => s.repo().affected('part:_fake.fake-turret').includes(`model:${x.ref}`)); assert.ok(use.length >= 2);
  for (const x of use) { assert.equal(x.kind, 'contract', x.ref); assert.match(x.items.join(), /接點 T1 位置或大小差/); } assert.deepEqual((await s.check({ body: signed(r) })).bad, []);
});
test('零件只變高、最長邊沒變：一樣抓得到', async () => { const { classify } = await import('../../models/lib/classify.mjs'); const m = (h) => ({ joints: { T1: { kind: 'joint', at: [0, 0, 0], lenM: 10, size: [4, h, 10] } }, size: { x: 4, y: 4, z: 40 }, materials: [] }); assert.equal(classify({ meta: m(3) }, { meta: m(3.5) }).kind, 'contract'); assert.equal(classify({ meta: m(3) }, { meta: m(3.05) }).kind, 'minor'); });
test('整個模型刪掉，兵器表還在用：擋下，列出誰受影響', async (t) => {
  const s = await sand(t); fs.rmSync(s.at('models/sea/fake-ship-b'), { recursive: true }); const r = await s.check(); const text = r.bad.join('\n'); assert.match(text, /_fake\.fake-ship-b 是約定變更，擋下。受影響：[^\n]*戰役 _fake\.fake-one[^\n]*兵器 _fake\.fake-ship-b/); assert.match(text, /模型 _fake\.fake-ship-b 不見了/); assert.match(text, /兵器 _fake\.fake-ship-b 的 model 還寫著 fake-ship-b/); assert.doesNotMatch(text, /fake-two/); assert.ok((await s.check({ body: signed(r) })).bad.length, '還有人用，簽了也不放行');
});
test('整份兵器資料刪掉，戰役還寫著：擋下；戰役也改好、主控簽了才放行', async (t) => {
  const s = await sand(t); fs.rmSync(s.at('units/fake-ship-a'), { recursive: true }); let r = await s.check(); const text = r.bad.join('\n'); assert.match(text, /兵器資料 _fake\.fake-ship-a 整份不見了/); assert.match(text, /戰役 _fake\.fake-one 還寫著 fake-ship-a：\.segments/); assert.doesNotMatch(text, /fake-two/); assert.ok((await s.check({ body: signed(r) })).bad.length);
  for (const c of ['one', 'two']) { const f = s.at(`campaigns/fake-${c}.json`); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll('"fake-ship-a"', '"fake-ship-b"')); } r = await s.check(); assert.match(r.bad.join(), /主控看過/); assert.deepEqual((await s.check({ body: signed(r) })).bad, []);
});
test('搬到別的包（pack.json 的 moved）不算刪掉；搬的時候改壞一樣抓得到', async (t) => {
  const s = await sand(t); const to = `${s.dir}/packs/_next`; for (const k of ['models/sea', 'units']) { fs.mkdirSync(`${to}/${k}`, { recursive: true }); fs.renameSync(s.at(`${k}/fake-ship-b`), `${to}/${k}/fake-ship-b`); } fs.cpSync(s.at('models/parts'), `${to}/models/parts`, { recursive: true }); fs.rmSync(`${to}/models/parts`, { recursive: true }); writeJson(`${to}/pack.json`, { id: '_next', schema: 1, note: '搬家測試' });
  s.edit('pack.json', (p) => { p.moved = { '_fake.fake-ship-b': '_next.fake-ship-b' }; }); const full = (v) => (Array.isArray(v) ? v.map(full) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'part' ? `_fake.${x}` : full(x)])) : v); const P = `${to}/models/sea/fake-ship-b/params.json`; writeJson(P, full(readJson(P))); const S = `${to}/models/sea/fake-ship-b/spec.json`; const sp = readJson(S); if (sp.parts) sp.parts = sp.parts.map((x) => `_fake.${x}`); writeJson(S, sp);
  await s.write(); let r = await s.check(); assert.doesNotMatch(r.bad.join('\n'), /不見了/); assert.deepEqual(r.bad, []); writeJson(P, { ...readJson(P), eyes: {} }); await s.write(); r = await s.check(); assert.match(r.bad.join('\n'), /_next\.fake-ship-b 是約定變更[^]*座位眼睛/);
});
test('兵器表改指到沒有的模型：抓到', async (t) => { const s = await sand(t); s.edit('units/fake-ship-b/unit.json', (u) => { u.model = 'fake-shp'; }); assert.match((await s.check()).bad.join('\n'), /兵器 _fake\.fake-ship-b 的 model 寫 fake-shp，沒有這個模型/); });
test('登記過沉沒驗收，之後只改分區耐久與裝甲：驗收過期，主控簽了也擋', async (t) => {
  const s = await sand(t); const M = 'models/sea/fake-ship-b/meta.json'; const ZB = 'units/fake-ship-b/zones.src.json'; const build = async () => { const R = s.repo(); return (await buildAny(R, R.models.get('_fake.fake-ship-b'), { out: s.out })).units; }; const log = async (hash) => s.edit(M, (m) => { m.sinkCheck = { sinkHash: hash, runs: [] }; }); await log(hashOf(await build())); s.commit('登記'); s.repo(); const { git } = await import('./helper.mjs'); git(s.dir, 'branch', '-f', 'main', 'HEAD'); assert.deepEqual((await s.check()).bad, []);
  s.edit(ZB, (z) => { const m = z.zones.find((x) => x.zone.startsWith('magazine')) || z.zones[0]; m.hp *= 10; m.armorMm = 400; }); await s.write(); let r = await s.check(); r = await s.check({ body: signed(r) }); assert.match(r.bad.join('\n'), /沉沒驗收是舊的/); s.edit(M, (m) => { m.sinkCheck = null; }); assert.match((await s.check({ body: signed(r) })).bad.join('\n'), /合併前有登記，不能拿掉/); await log(hashOf(await build())); assert.deepEqual((await s.check({ body: signed(r) })).bad, []);
});
test('先 write 再檢查（用快取）：規則一樣抓得到壞模型', async (t) => { const s = await sand(t); s.edit(A, (p) => { p.joints[0].id = 'spinner'; delete p.points.blast_magazine; }); await s.write(); for (let i = 0; i < 2; i++) { const r = await s.check({ only }); assert.equal(r.rows[0].cached, true); assert.match(r.bad.join('\n'), /不認得的節點 spinner/); assert.match(r.bad.join('\n'), /沒有 blast_ 點/); } });
test('規則的程式改了，快取就失效', async () => { const { DATA_CODE } = await import('../../models/lib/key.mjs'); assert.ok(DATA_CODE.includes('rules.mjs')); });
test('第 4 級寫同代號的零件：取代第 3 級那個，不疊在一起；遠距層不變', async (t) => {
  const s = await sand(t); const tris = async () => { const R = s.repo(); return (await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out })).meta.tris; }; const a = await tris(); s.edit(SA, (p) => { p.level = 4; p.targetLevel = 4; }); writeJson(s.at('models/sea/fake-ship-a/detail/4.json'), [locker('locker-1')]); const b = await tris(); assert.equal(b.LOD0, a.LOD0); assert.equal(b.LOD1, a.LOD1); writeJson(s.at('models/sea/fake-ship-a/detail/4.json'), [locker('locker-9')]); assert.ok((await tris()).LOD0 > a.LOD0);
});
test('差分自己的細節和母檔同一層同代號：不猜，擋下', async (t) => { const s = await sand(t); fs.mkdirSync(s.at(`${LATE}/detail`), { recursive: true }); writeJson(s.at(`${LATE}/detail/3.json`), [locker('locker-1')]); assert.match((await s.check({ only: new Set(['_fake.fake-ship-a-late']), base: null })).bad.join(), /locker-1 和已經有的零件同代號/); });
for (const [name, item, want] of [
  ['細節零件沒寫依據', { id: 'x1', part: 'fake-locker', at: [0, 'deck', 0] }, /add\[x1\] 少了 why[^]*少了 src[^]*少了 conf/],
  ['欄位拼錯', locker('x1', { yaww: 1 }), /add\[x1\] 有不認得的欄位 yaww/],
  ['加到不認得的地方', { ...locker('x1'), to: 'roof' }, /to 要是 detail、mounts、turrets 其中一個/],
  ['砲座欄位拼錯', { to: 'mounts', id: 'gun-9', part: 'fake-gun', at: [0, 'deck', 0], zoen: 'bow' }, /add\[gun-9\] 有不認得的欄位 zoen/],
]) test(`差分的 add：${name}`, async (t) => { const s = await sand(t); s.edit(`${LATE}/variant.json`, (v) => { v.add.push(item); }); assert.match((await s.check({ only: new Set(['_fake.fake-ship-a-late']), base: null })).bad.join('\n'), want); });
test('差分的 params 把骨架改成不合格的值：抓到', async (t) => { const s = await sand(t); s.edit(`${LATE}/variant.json`, (v) => { v.params = { 'dims.length': '很長' }; }); assert.match((await s.check({ only: new Set(['_fake.fake-ship-a-late']), base: null })).bad.join('\n'), /套完差分之後的骨架\.dims\.length/); });
test('5 級：第 5 級的零件只進近景，平常版與接點、模擬資料不變；沒有第 5 級細節會提醒', async (t) => {
  const s = await sand(t); const R0 = s.repo(); const old = await buildAny(R0, R0.models.get('_fake.fake-ship-a'), { out: s.out }); s.edit(SA, (p) => { p.level = 5; p.targetLevel = 5; }); let r = await s.check({ only, base: null }); assert.match(r.warn.join('\n'), /是 5 級，沒有 detail\/5\.json/); fs.mkdirSync(s.at('models/sea/fake-ship-a/detail'), { recursive: true });
  writeJson(s.at('models/sea/fake-ship-a/detail/5.json'), [locker('locker-9'), locker('locker-1', { at: [2.6, 'deck', -13], why: '換成更細的' })]); const R = s.repo(); const now = await buildAny(R, R.models.get('_fake.fake-ship-a'), { out: s.out }); assert.equal(now.index.layers.close.length, 1); assert.ok(now.index.layers.close[0].tris > now.index.layers.near.tris); assert.equal(now.meta.tris.LOD0, old.meta.tris.LOD0); assert.deepEqual(now.meta.joints, old.meta.joints); assert.deepEqual(now.units.map((u) => u.hull), old.units.map((u) => u.hull)); assert.deepEqual(now.rules.bad, []);
  const close = await read(fs.readFileSync(`${s.out}/assets/${now.index.layers.close[0].file}`)); const x = find(close, 'CLOSE').getExtras().placed['fake-locker']; assert.equal(x.length, 3); assert.ok(x.some((p) => p[2] === -13) && !x.some((p) => p[2] === -14 && p[0] > 0), '同代號的要換掉'); await s.write(); r = await s.check(); assert.deepEqual(r.bad, []); assert.equal(r.rows[0].kind, 'look');
});
test('經典版修補清單的步驟欄位拼錯：抓到', async () => { const { validate } = await import('../../models/lib/format.mjs'); const p = readJson(new URL('./classic/yamato.patch.json', import.meta.url).pathname); assert.deepEqual(validate('patch', p), []); p.steps[1].rat = 1; assert.match(validate('patch', p).join(), /第 2 步（joint） 有不認得的欄位 rat/); });

// ---- 第 2 輪審核自己做的壞樣本 ----
const copy = (from, to, id) => { fs.renameSync(from, to); const f = `${to}/unit.json`; writeJson(f, { ...readJson(f), id }); };
const swapName = (s, a, b) => { for (const c of ['one', 'two']) { const f = s.at(`campaigns/fake-${c}.json`); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll(`"${a}"`, `"${b}"`)); } };
test('兵器資料改名、模型不動，用改名前留下的快取：不會當掉，產生的檔是新代號', async (t) => {
  const s = await sand(t); const kept = `${s.dir}/kept`; fs.cpSync(s.out, kept, { recursive: true }); copy(s.at('units/fake-ship-b'), s.at('units/ship-bee'), 'ship-bee'); s.edit('pack.json', (p) => { p.moved = { '_fake.fake-ship-b': '_fake.ship-bee' }; }); s.edit('units/ship-bee/unit.json', (u) => { u.model = 'fake-ship-b'; }); swapName(s, 'fake-ship-b', 'ship-bee');
  await s.write(); assert.equal(readJson(s.at('units/ship-bee/hull.json')).id, '_fake.ship-bee'); assert.deepEqual((await s.check()).bad, []); fs.rmSync(s.out, { recursive: true }); fs.renameSync(kept, s.out); assert.deepEqual((await s.check()).bad, [], '換回主線留下的快取');
});
test('只把兵器搬到別的包、模型不動，用搬之前的快取：不會當掉', async (t) => {
  const s = await sand(t); const kept = `${s.dir}/kept`; fs.cpSync(s.out, kept, { recursive: true }); const to = `${s.dir}/packs/_next`; fs.mkdirSync(`${to}/units`, { recursive: true }); writeJson(`${to}/pack.json`, { id: '_next', schema: 1, note: '搬家測試' }); fs.renameSync(s.at('units/fake-ship-b'), `${to}/units/fake-ship-b`); const f = `${to}/units/fake-ship-b/unit.json`; writeJson(f, { ...readJson(f), model: '_fake.fake-ship-b' });
  s.edit('pack.json', (p) => { p.moved = { '_fake.fake-ship-b': '_next.fake-ship-b' }; }); await s.write(); fs.rmSync(s.out, { recursive: true }); fs.renameSync(kept, s.out); assert.deepEqual((await s.check()).bad, []);
});
test('差分船沒寫沉沒資料：用母檔的；母檔一改，差分的也跟著變；自己有寫就整份用自己的', async (t) => {
  const s = await sand(t); const U = 'units/fake-ship-a-late'; fs.mkdirSync(s.at(U), { recursive: true }); writeJson(s.at(`${U}/unit.json`), { id: 'fake-ship-a-late', class: 'ship', schema: 1, model: 'fake-ship-a-late', seats: [] }); fs.copyFileSync(s.at(Z), s.at(`${U}/zones.src.json`)); await s.write(); const sink = (u) => { const { id, from, generated, ...x } = readJson(s.at(`${u}/sink.json`)); return x; }; assert.deepEqual((await s.check()).bad, []); assert.deepEqual(sink(U).compartments, sink('units/fake-ship-a').compartments);
  s.commit(); const { git } = await import('./helper.mjs'); git(s.dir, 'branch', '-f', 'main', 'HEAD'); s.edit(K, (k) => { k.massT += 100; }); assert.match((await s.check()).bad.join('\n'), /fake-ship-a-late\/sink\.json 和重建出來的不同/); await s.write(); assert.match((await s.check()).bad.join('\n'), /_fake\.fake-ship-a-late 是約定變更[^]*massT/);
  const own = readJson(s.at(K)); own.massT = 777; writeJson(s.at(`${U}/sink.src.json`), own); await s.write(); assert.equal(sink(U).massT, 777); fs.rmSync(s.at(`${U}/sink.src.json`)); fs.rmSync(s.at(K)); assert.match((await s.check()).bad.join('\n'), /fake-ship-a-late 是船，要有 sink\.src\.json（自己和母檔都沒有）/);
});
test('兵器表把 model 拿掉，分區資料沒有人比：抓到', async (t) => { const s = await sand(t); s.edit('units/fake-ship-a/unit.json', (u) => { delete u.model; }); assert.match((await s.check()).bad.join('\n'), /兵器 _fake\.fake-ship-a 有分區資料，unit\.json 沒寫 model/); });
test('匯入的船當差分的母檔、借它的船形、匯入的船自己寫 extends：還做不到，停下來講清楚由誰補，不可以默默做錯', async (t) => {
  const s = await sand(t); const put = (id, spec, extra) => { const d = s.at(`models/sea/${id}`); fs.mkdirSync(d, { recursive: true }); writeJson(`${d}/spec.json`, { id, schema: 1, level: 3, origin: 'own', template: null, flags: {}, ...spec }); writeJson(`${d}/refs.json`, { source: { author: 'x', license: '自己做的' } }); for (const [f, v] of Object.entries(extra)) writeJson(`${d}/${f}`, v); };
  const patch = { schema: 1, from: { file: 'x', commit: '0'.repeat(40) }, type: 'ship', steps: [{ do: 'include', model: 'fake-ship-a', nodes: ['hull'], why: 'x' }] }; put('from-classic', { origin: 'classic' }, { 'patch.json': patch }); put('late', { extends: 'from-classic' }, { 'variant.json': { schema: 1, remove: ['aa1'] } }); put('mixed', { origin: 'classic', extends: 'fake-ship-a' }, { 'patch.json': patch }); put('borrow', { hullFrom: 'from-classic' }, { 'params.json': { schema: 1, type: 'ship' } });
  for (const [id, want] of [['late', /late 的母檔 _fake\.from-classic 是從經典版匯入的.*(還沒做到，由 1-4a 補|還沒有 source\.glb)/], ['mixed', /mixed 有 patch\.json.*又在 spec\.json 寫 extends/], ['borrow', /borrow 的借船形的對象 _fake\.from-classic 是從經典版匯入的/]]) assert.match((await s.check({ only: new Set([`_fake.${id}`]) })).bad.join('\n'), want);
});
