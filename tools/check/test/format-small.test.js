// 幾件小的：命令的對象不收接點、語言檔少一整個檔、飛機兩格換角度、開場表不帶只給畫面看的格子。寫錯的樣本在 packs/_fake/bad/。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { open, checkOne } = require('../format/pack.js');
const { draft } = require('../draft.js');
const { WHY } = require('../../../engine/schema/tables/lang.js');
const ROOT = path.join(__dirname, '../../..');
const FILE = 'packs/_fake/campaigns/alpha-1944.json';
const clone = (v) => JSON.parse(JSON.stringify(v));
const blocked = (over, f) => checkOne(open(ROOT, { over }), f).report.list.filter((x) => x.level === 'bad' || x.level === 'full');

test('命令的每一個對象寫接點都擋；對地點下的命令、條件照收', () => {
  const plain = open(ROOT).read(FILE);
  const put = (order, more) => { const j = clone(plain); const s = j.segments.find((x) => x.id === 'single-run'); s.groups.find((g) => g.id === 'dd3').order = order; more?.(s); return blocked({ [FILE]: j }, FILE); };
  const at = '@area_cap';
  for (const [order, spot] of [
    ...['follow', 'escort', 'attack', 'intercept', 'ram', 'lure'].map((d) => [{ do: d, target: at }, 'target']),
    [{ do: 'hold', with: [at] }, 'with.0'], [{ do: 'retreat', from: at }, 'from'], [{ do: 'hold', releaseWith: at }, 'releaseWith'], [{ do: 'hold', spotter: at }, 'spotter'], [{ do: 'launch', group: at }, 'group'],
    [{ do: 'launch', group: 'cap1', then: { do: 'escort', target: at } }, 'then.target'],
  ]) assert.ok(put(order).some((x) => x.path === `segments.single-run.groups.dd3.order.${spot}`), JSON.stringify(order));
  for (const order of [{ do: 'goto', at }, { do: 'patrol', area: at }, { do: 'attack-area', area: at }, { do: 'hold', at }, { do: 'escort', target: ['bb1', 'ca2'] }]) assert.deepEqual(put(order), [], JSON.stringify(order));
});
test('有第二種語言的包，中文有的檔那種語言也要有；共用的原因寫在某個兵器的文字檔不算', () => {
  const zh = 'packs/_fake/lang/zh-TW/mixed-sea.json';
  assert.deepEqual(blocked({}, zh), []);
  assert.deepEqual(blocked({ 'packs/_fake/lang/en/mixed-sea.json': null }, zh).map((x) => x.say), ['en 少了這一整個檔：packs/_fake/lang/en/mixed-sea.json']);
  // 把一句共用的原因從共用語言檔搬到一個兵器自己的文字檔
  const w = open(ROOT);
  const f = 'packs/common/lang/zh-TW/seats.json';
  const j = clone(w.read(f));
  const id = Object.keys(j).find((k) => WHY.some((x) => k === `why.${x}`));
  const own = { [id]: j[id] };
  delete j[id];
  assert.ok(blocked({ [f]: j, 'packs/common/units/any/text.zh-TW.json': own }, f).some((x) => x.path === id), id);
});
test('飛機的最大攻角、襟翼升力：選填，角度換成弧度、格名改成 Rad；寫太離譜的擋', () => {
  const unit = open(ROOT).read('packs/_fake/units/dash/unit.json');
  const at = (more) => { const j = clone(unit); Object.assign(j.move[0].params, more); return j; };
  const now = S.ready('unit', at({ alphaMaxDeg: 45, flapLift: 0.9 })).move[0].params;
  assert.deepEqual([now.alphaMaxRad, now.alphaMaxDeg, now.flapLift], [Math.PI / 4, undefined, 0.9]);
  assert.ok(!('alphaMaxRad' in S.ready('unit', at({})).move[0].params));
  const f = 'packs/_fake/units/dash/unit.json';
  assert.ok(blocked({ [f]: at({ alphaMaxDeg: 0.49 }) }, f).some((x) => x.path === 'move.0.params.alphaMaxDeg'));
});
test('開場表不帶船體的破口、會掉的零件：那是畫面的事', () => {
  const B = S.openCampaign((f) => open(ROOT).read(f.replace(/^modes\//, 'packs/_fake/modes/')), '_fake.alpha-1944', ['common']);
  for (const f of Object.keys(B.files).filter((x) => x.endsWith('/hull.json'))) Object.assign(B.files[f], { breaches: {}, drops: {}, look: {} });
  const run = { schema: 1, campaign: B.id, scene: '1甲', chain: 'air-modern', arms: 'breakthrough', rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path: [{ kind: 'seg', step: 'single-run', seg: 'single-run', role: 'pilot', loadout: null, assists: [], seed: 1, slots: { attackers: { air: 6, ship: 4, fixed: 8, vehicle: 4 } }, restarts: 0, result: null }] };
  const hulls = Object.values(S.buildSetup(run, B, { chainState: () => ({}) }).tables.hulls);
  assert.ok(hulls.length);
  for (const h of hulls) assert.deepEqual(['breaches', 'drops', 'look'].filter((k) => k in h), []);
});

// —— 寫壞的檔：說得出是哪一格、哪一筆，不當掉 ——
const ISLE = 'packs/_fake/campaigns/small-island.json';
const read = (over) => { const w = open(ROOT, { over }); return (f) => w.read(f); };
const isle = (make) => { const j = clone(open(ROOT).read(ISLE)); j.segments.find((s) => s.id === 'road').roles.driver.start.at = '@spawn_sea'; make(j); return j; };
const player = (id, patch) => ({ id, by: 'player', text: 'bar.hits', patch });
const bad = (j) => draft(ROOT, ISLE, { over: { [ISLE]: j } }).report.list.filter((x) => x.level === 'bad').map((x) => `${x.path} ${x.say}`);
const pack = (j, over = {}) => S.openCampaign(read({ ...over, [ISLE]: j }), '_fake.small-island', ['common']);

test('代用、規則包寫成別的型別：草稿說得出是哪一格，打包不當掉', () => {
  for (const [k, v, say] of [['substitutes', [null], /^substitutes\.0 /], ['substitutes', {}, /^substitutes 要寫清單/], ['substitutes', 7, /^substitutes 要寫清單/], ['rules', {}, /^rules 要寫清單/], ['rules', 7, /^rules 要寫清單/]]) {
    const j = isle((x) => { x[k] = v; });
    assert.ok(bad(j).some((x) => say.test(x)), `${k} ${JSON.stringify(v)}：${bad(j)}`);
    assert.ok(pack(j).files);
  }
});
test('補丁把鏈、鏈的步驟或兵器拿掉、寫壞：說得出是哪一筆，不是當掉', () => {
  const fine = { set: 'segments.road.world.radiusKm', to: 11 };
  for (const patch of [{ remove: 'chains' }, { set: 'chains', to: null }, { set: 'chains', to: [] }, { remove: 'chains.drive' }, { set: 'chains.drive', to: null }, { remove: 'chains.drive.steps' }, { set: 'chains.drive.steps', to: 7 }, { remove: 'chains.drive.arms' }]) {
    const a = bad(isle((j) => { j.variants = [player('v', [fine, patch])]; }));
    assert.deepEqual(a.length && a.filter((x) => !/^variants\.v\.patch\.1 .*走不下去/.test(x)), [], `${JSON.stringify(patch)}：${a}`);
    const b = bad(isle((j) => { j.challenges = [{ id: 'c', text: 'bar.hits', patch: [patch] }]; }));
    assert.deepEqual(b.length && b.filter((x) => !/^challenges\.c\.patch\.0 .*走不下去/.test(x)), [], `${JSON.stringify(patch)}：${b}`);
  }
});
test('前一個變化寫壞了，後一個變化帶的新兵器照樣收進包', () => {
  const item = { id: 'new', side: 'blue', unit: '_fake.peace-boat', at: '@spawn_sea', hdg: 0, order: { do: 'hold' } };
  const B = pack(isle((j) => { j.variants = [player('broken', [null]), player('v', [{ add: 'segments.road.groups', item }])]; }));
  assert.ok('packs/_fake/units/peace-boat/unit.json' in B.files);
});
test('換到沒有那個潮位的場景：只退那一格，不是整層退掉；檢查只提醒', () => {
  const at = 'packs/_fake/terrain/odd-dot/terrain.json';
  const over = { [at]: { ...open(ROOT).read(at), tides: { high: 1.2 } } };
  const j = isle((x) => {
    x.variants = [player('v', [{ set: 'segments.road.world.terrain', to: 'odd-dot' }])];
    x.challenges = [{ id: 'c', text: 'bar.hits', patch: [{ set: 'segments.road.world.tideM', to: '@tide_low' }, { set: 'segments.road.world.radiusKm', to: 11 }] }];
  });
  const { list } = checkOne(open(ROOT, { over: { ...over, [ISLE]: j } }), ISLE).report;
  assert.deepEqual(list.filter((x) => x.level === 'bad' || x.level === 'full'), []);
  assert.ok(list.some((x) => x.level === 'warn' && x.path === 'challenges.c.patch.0' && /tide_low.*略過/.test(x.say)));
  const B = pack(j, over);
  const run = { schema: 1, campaign: B.id, scene: '98乙', chain: 'drive', arms: 'breakthrough', rampage: 0, difficulty: 'normal', challenges: ['c'], variants: ['v'], pickedOrder: null, path: [{ kind: 'seg', step: 'road', seg: 'road', role: 'driver', loadout: null, assists: [], seed: 1, slots: { attackers: { air: 6, ship: 4, fixed: 8, vehicle: 4 } }, restarts: 0, result: null }] };
  const s = S.buildSetup(run, B, { chainState: () => ({}), howMany: (c) => c.table[0][1] });
  assert.deepEqual([s.world.radiusKm, s.skipped.length], [11, 1]);
  assert.match(s.skipped[0], /^challenges\.c\.patch\.0/);
});
