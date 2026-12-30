// 不必裝套件就能跑的部分：格式、三種變更的判定、鑰匙、引用索引，和 repo 裡真的材質、漆色表。
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const ROOT = path.resolve(__dirname, '../../..');
const FIX = path.join(__dirname, 'fixtures');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const lib = (n) => import(`../../models/lib/${n}.mjs`);
const src = (f) => read(path.join(FIX, 'packs/_fake', f));
const bad = async (kind, v, fn) => { const { validate } = await lib('format'); const x = structuredClone(v); fn(x); return validate(kind, x, 'x').join('\n'); };

test('repo 裡的共用材質與漆色表都合格式；每一種漆都有依據', async () => {
  const { validate } = await lib('format');
  const dir = path.join(ROOT, 'packs/common/materials');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 14);
  for (const f of files) { const m = read(path.join(dir, f)); assert.deepEqual(validate('material', m, f), []); assert.equal(`${m.id}.json`, f); }
  const p = read(path.join(ROOT, 'packs/pacific/liveries/palette.json'));
  assert.deepEqual(validate('palette', p), []);
  for (const x of p.paints) assert.ok(x.src.length && x.basis.length > 4, x.id);
});
test('假船的來源檔合格式；改壞一格就說得出哪一格', async () => {
  const { validate } = await lib('format');
  const P = src('models/sea/fake-ship-a/params.json'); const S = src('models/sea/fake-ship-a/spec.json');
  const Z = src('units/fake-ship-a/zones.src.json'); const K = src('units/fake-ship-a/sink.src.json');
  for (const [k, v] of [['params', P], ['spec', S], ['zonesSrc', Z], ['sinkSrc', K]]) assert.deepEqual(validate(k, v), []);
  assert.match(await bad('params', P, (p) => { p.blocks[0].mat = 'steel'; }), /材質/);
  assert.match(await bad('params', P, (p) => { p.colour = 1; }), /不認得的欄位 colour/);
  assert.match(await bad('params', P, (p) => { p.stations.reverse(); }), /由艦艏往艦艉排/);
  assert.match(await bad('params', P, (p) => { p.points.boom = { at: [0, 0, 0] }; }), /fire_、smoke_、blast_、leak_/);
  assert.match(await bad('params', P, (p) => { p.zones.push(p.zones[0]); }), /分區 bow 重複/);
  assert.match(await bad('spec', S, (p) => { p.id = 'Fake Ship'; }), /小寫代號/);
  assert.match(await bad('spec', S, (p) => { p.level = 6; }), /1–5/);
  assert.match(await bad('spec', S, (p) => { p.level = 4; p.targetLevel = 3; }), /targetLevel 比 level 小/);
  assert.match(await bad('spec', S, (p) => { p.extends = 'a'; p.hullFrom = 'b'; }), /不可以同時寫/);
  assert.match(await bad('sinkSrc', K, (p) => { p.compartments[0].to = ['ZZ']; }), /相鄰 ZZ，沒有這個艙/);
  assert.match(await bad('sinkSrc', K, (p) => { p.compartments[0].z1 = p.compartments[0].z0 - 1; }), /顛倒/);
  assert.match(await bad('sinkSrc', K, (p) => { delete p.clockScale; }), /少了 clockScale/);
});
test('分區：種類、後果的字、分面裝甲、連環引爆', async () => {
  const Z = src('units/fake-ship-a/zones.src.json');
  assert.match(await bad('zonesSrc', Z, (z) => { delete z.zones[0].kind; }), /少了 kind/);
  assert.match(await bad('zonesSrc', Z, (z) => { z.zones[0].kind = 'boat'; }), /分區種類/);
  assert.match(await bad('zonesSrc', Z, (z) => { z.zones[0].effects = ['steer']; }), /後果/);
  assert.equal(await bad('zonesSrc', Z, (z) => { z.zones[0].effects = [{ speed: 0.5 }]; z.zones[0].armorMm = { front: 1, side: 2, rear: 3, top: 4 }; }), '');
  assert.match(await bad('zonesSrc', Z, (z) => { z.zones[0].armorMm = { front: 1 }; }), /毫米/);
  const chain = (...l) => (z) => l.forEach(([a, b]) => { z.zones[a].whenState = [{ if: { hangar: 'armed' }, chain: [b] }]; });
  assert.equal(await bad('zonesSrc', Z, chain([0, 'mid'])), '');
  assert.match(await bad('zonesSrc', Z, chain([0, 'nowhere'])), /引爆 nowhere，沒有這一區/);
  assert.match(await bad('zonesSrc', Z, chain([0, 'mid'], [1, 'bow'])), /繞一圈/);
  assert.match(await bad('zonesSrc', Z, (z) => { z.zones[0].whenState = [{ if: { weather: 1 } }]; }), /只准 hangar/);
});
test('會暫時失效、能不能搶修：可以寫 null（不會、不能），不可以寫負數', async () => {
  const Z = src('units/fake-ship-a/zones.src.json');
  assert.equal(await bad('zonesSrc', Z, (z) => { z.zones[0].suppress = null; z.zones[0].repairSec = null; }), '');
  assert.match(await bad('zonesSrc', Z, (z) => { z.zones[0].suppress = -1; }), /suppress 要是0 以上/);
  assert.match(await bad('zonesSrc', Z, (z) => { z.zones[0].recoverSec = null; }), /recoverSec/);
});
test('朝向另有容許值：10 公尺長的砲座轉 5 度是約定變更，訊息寫度', async () => {
  const { classify } = await lib('classify'); const h = (yaw) => ({ hull: { zones: [], mounts: [{ id: 'g', at: [0, 0, 0], yaw }] }, meta: { joints: { 'mount:g': { at: [0, 0, 0], lenM: 10 } }, size: { x: 1, y: 1, z: 1 }, materials: [] } });
  const c = classify(h(0), h(0.09)); assert.equal(c.kind, 'contract'); assert.match(c.items[0].text, /朝向差 5\.2 度（容許 1\.1 度）/);
  assert.equal(classify(h(0), h(0.01)).kind, 'minor'); assert.equal(classify(h(-Math.PI), h(Math.PI)).kind, 'look');
});
test('找舊名：打船身的部位 mid 只提醒，放分區名的格子才擋', async () => {
  const { dangling } = await lib('classify'); const run = (data, items) => dangling({ unitsOf: () => [{ ref: 'p.x', unit: null }], affected: () => ['campaign:p.c'], campaigns: [{ ref: 'p.c', data }] }, {}, items);
  const zone = [{ gone: 'zone_mid', to: 'zone_waist', what: '接點' }, { gone: 'mid', what: '分區' }];
  assert.deepEqual(run({ order: { part: 'mid' } }, zone).map((x) => x.maybe), [true]);
  assert.deepEqual(run({ name: 'mid', outM: { mid: 1000 } }, zone), []);
  const hit = run({ steps: [{ zone: 'mid' }], initial: { zones: { mid: 'destroyed' } } }, zone); assert.equal(hit.length, 1); assert.equal(hit[0].to, 'waist'); assert.deepEqual(hit[0].at, ['.steps.0.zone', '.initial.zones.mid']);
  assert.equal(run({ roles: { captain: 'x' } }, [{ gone: 'eye_captain', what: '接點' }]).length, 0);
  assert.deepEqual(run({ lights: [{ on: 'fire_bow' }] }, [{ gone: 'fire_bow', what: '起火冒煙點' }])[0].at, ['.lights.0.on']);
});
test('壓縮與貼圖的套件換版本，程式雜湊跟著變（要升版）', async () => {
  const { codeHash, toolVersions } = await lib('key'); assert.ok(toolVersions().every((x) => /@\d/.test(x)), toolVersions().join());
  assert.notEqual(codeHash(undefined, null, ['sharp@1.0.0']), codeHash(undefined, null, ['sharp@1.0.1']));
});
test('授權：沒寫作者或授權要報錯；漆色引用沒有的來源要報錯', async () => {
  assert.match(await bad('source', { author: '本專案', license: '自己做的' }, (s) => { s.license = ' '; }), /license/);
  assert.match(await bad('palette', read(path.join(ROOT, 'packs/pacific/liveries/palette.json')), (p) => { p.paints[0].src = ['nobody']; }), /引用沒有的來源 nobody/);
});
test('三種變更：外觀、小改、約定；代碼只跟改動內容有關', async () => {
  const { classify, tolerance } = await lib('classify');
  const hull = (o = {}) => ({ zones: [{ zone: 'bow', at: [0, 0, -10], size: [4, 4, 4], hp: 50, ...o }], mounts: [] });
  const meta = (at) => ({ joints: { zone_bow: { at, lenM: 20 } }, size: { x: 4, y: 4, z: 40 }, materials: ['hull'] });
  assert.equal(tolerance(5), 0.05); assert.equal(tolerance(100), 0.1);
  assert.equal(classify({ hull: hull() }, { hull: hull() }).kind, 'look');
  assert.equal(classify({ hull: hull(), meta: meta([0, 0, -10]) }, { hull: hull({ at: [0, 0, -10.05] }), meta: meta([0, 0, -10.05]) }).kind, 'minor');
  const c = classify({ hull: hull() }, { hull: hull({ hp: 51 }) }); assert.equal(c.kind, 'contract'); assert.match(c.code, /^C-[0-9a-f]{8}$/);
  assert.equal(c.code, classify({ hull: hull() }, { hull: hull({ hp: 51 }) }).code); assert.notEqual(c.code, classify({ hull: hull() }, { hull: hull({ hp: 52 }) }).code);
  assert.equal(classify({ meta: { ...meta([0, 0, 0]), materials: ['hull', 'glass'] } }, { meta: meta([0, 0, 0]) }).kind, 'contract');
});
test('沒沉過的船換了分艙來源：只有雜湊不同不算改，專屬換通用才算', async () => {
  const { classify } = await lib('classify'); const s = (kind, hash) => ({ from: { kind, hash }, compartments: [], turrets: [], stations: [], levels: [], lengthM: 40 });
  assert.equal(classify({ sink: s('own', 'a') }, { sink: s('own', 'b') }).kind, 'look'); assert.equal(classify({ sink: s('own', 'a') }, { sink: s('generic', 'a') }).sink, true);
});
test('改零件，只有用到它的模型鑰匙變；改材質，模型鑰匙不變', async (t) => {
  const { Repo } = await lib('repo'); const { keys } = await lib('key');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'models-logic-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(path.join(FIX, 'packs'), path.join(dir, 'packs'), { recursive: true }); fs.cpSync(path.join(ROOT, 'packs/common/materials'), path.join(dir, 'packs/common/materials'), { recursive: true });
  const all = () => { const R = new Repo(dir); const of = keys(R, '9.9.9'); return Object.fromEntries([...R.models.keys()].map((k) => [k, of('model', k)])); };
  const edit = (f, fn) => { const p = path.join(dir, 'packs', f); const v = read(p); fn(v); fs.writeFileSync(p, JSON.stringify(v)); };
  const a = all(); edit('_fake/models/parts/fake-locker/params.json', (p) => { p.shapes[0].size[0] += 0.1; }); const b = all();
  assert.deepEqual(Object.keys(a).filter((k) => a[k] !== b[k]).sort(), ['_fake.fake-ship-a', '_fake.fake-ship-a-late']);
  edit('common/materials/steel-hull.json', (m) => { m.tileM = 9; }); assert.deepEqual(all(), b);
  const R = new Repo(dir); const hit = R.affected('part:_fake.fake-locker'); assert.ok(hit.includes('campaign:_fake.fake-two') && !hit.includes('model:_fake.fake-ship-b'));
  assert.doesNotMatch(hit.map((x) => R.label(x)).join(), /fake-two/, '鎖住的場只寫雜湊');
});
test('材質微調 look：欄位和引擎的 LookNotes 一樣；畫不下的、寫反的會說；改了算小改，不讓沉沒驗收過期', async () => {
  const Z = src('units/fake-ship-a/zones.src.json'); const { validate } = await lib('format'); const { classify } = await lib('classify'); const { sinkHash } = await lib('hull'); const K = read(path.join(ROOT, 'packs/pacific/units/kagero-1945/zones.src.json')).look;
  const names = fs.readFileSync(path.join(ROOT, 'engine/base/look/body.js'), 'utf8').match(/@typedef \{\{ (grime.*) \}\} LookNotes/)[1].replace(/\{[^}]*\}/g, '').match(/(\w+)\?:/g).map((x) => x.slice(0, -2)); assert.ok(names.length >= 10);
  for (const n of names) assert.doesNotMatch(await bad('zonesSrc', Z, (z) => { z.look = { [n]: 'x' }; }), /不認得/, n); assert.deepEqual(validate('zonesSrc', { ...Z, look: K }), []); const no = (look, re) => assert.match(validate('zonesSrc', { ...Z, look }).join(), re);
  no({ rust: 1 }, /不認得的欄位 rust/); no({ grime: 2 }, /0 到 1.5/); no({ deck: 'grass' }, /其中一個/); no({ deckTint: [1, 1] }, /三個/); no({ windows: Array(5).fill([1, 2, -4, -3]) }, /最多 4 段/); no({ windows: [[2, 1, -4, -3]] }, /第 1 段/); no({ windowPitch: [0.1, 0.05] }, /窗框/); no({ ports: Array(4).fill(K.ports[0]) }, /最多 3 排/); no({ ports: [{ z: [1, 9], y: 1, every: 0.3, r: 0.2 }] }, /比間隔還大/);
  const h = read(path.join(ROOT, 'packs/pacific/units/kagero-1945/hull.json')); const s = read(path.join(ROOT, 'packs/pacific/units/kagero-1945/sink.json')); assert.deepEqual(h.look, K); const was = { ...h, look: undefined }; const c = classify({ hull: was, sink: s }, { hull: h, sink: s }); assert.deepEqual(c.items.map((x) => [x.kind, x.what]), [['minor', '材質微調']]); assert.equal(sinkHash(was, s), sinkHash(h, s));
});
