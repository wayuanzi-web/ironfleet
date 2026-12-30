// 補丁帶進來、戰役檔原文別處沒寫過的東西，開場的包都要收到：兵器、武器、場景、玩法零件 × 無雙 2 倍、3 倍、變化、挑戰卡、難度。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { open, checkOne } = require('../format/pack.js');
const { draft } = require('../draft.js');
const ROOT = path.join(__dirname, '../../..');
const json = (f) => (fs.existsSync(path.join(ROOT, f)) ? JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')) : undefined);
const FILE = 'packs/_fake/campaigns/small-island.json';
const MODE = 'modes/strike/mode.json';
const over = (j) => ({ [FILE]: j, [MODE]: json('packs/_fake/modes/strike/mode.json') });
const bundle = (j) => S.openCampaign((f) => over(j)[f] ?? json(f), '_fake.small-island', ['common']);
const blocked = (j) => checkOne(open(ROOT, { over: over(j) }), FILE).report.list.filter((x) => x.level === 'bad' || x.level === 'full').map((x) => `${x.path} ${x.say}`);
const core = { chainState: () => ({}), howMany: (c) => c.table[0][1] };
const ATTACKERS = { air: 6, ship: 4, fixed: 8, vehicle: 4 };
const setup = (B, more) => S.buildSetup({
  schema: 1, campaign: B.id, scene: '98乙', chain: 'drive', arms: 'breakthrough', rampage: 0, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, ...more,
  path: [{ kind: 'seg', step: 'road', seg: 'road', role: 'driver', loadout: null, assists: [], seed: 1, slots: { attackers: ATTACKERS }, restarts: 0, result: null }],
}, B, core);
/** 底子：玩家從兩個場景都有的點出發 */
const base = () => { const j = json(FILE); j.segments.find((s) => s.id === 'road').roles.driver.start.at = '@spawn_sea'; return j; };

/** 每一種東西：補丁（從那一段算起）、要收到的檔、這一場的表裡有沒有它 */
const THINGS = {
  兵器: { patch: { add: 'groups', item: { id: 'new', side: 'blue', unit: '_fake.peace-boat', at: '@spawn_sea', hdg: 0, order: { do: 'hold' } } }, files: ['packs/_fake/units/peace-boat/unit.json'], used: (s) => Boolean(s.tables.units['_fake.peace-boat']) },
  武器: { patch: { set: 'roles.driver.bar', to: { text: 'bar.hits', show: { hit: { group: 'cars', by: 'player', weapon: '_fake.odd-shell', atLeast: 1 } } } }, files: ['packs/_fake/units/odd-shell/weapon.json'], used: (s) => JSON.stringify(s.bar).includes('_fake.odd-shell') },
  場景: { patch: { set: 'world.terrain', to: 'odd-dot' }, files: ['terrain', 'anchors'].map((f) => `packs/_fake/terrain/odd-dot/${f}.json`), used: (s) => Boolean(s.tables.terrain['odd-dot']) },
  玩法零件: { patch: { set: 'play', to: 'strike' }, files: [MODE], used: (s) => Boolean(s.tables.mode.strike) },
};
/** 任務裡的一格：難度准改的只有這種 */
const HOPELESS = { set: 'roles.driver.goal.common.hopeless', to: { hit: { group: 'player', weapon: '_fake.odd-shell', atLeast: 9 } } };
const seg = (x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, ['set', 'add', 'remove'].includes(k) ? `segments.road.${v}` : v]));
/** 每一層：寫進去；開場時怎麼選到它 */
const LAYERS = {
  '無雙 2 倍': { put: (j, x) => { j.segments.find((s) => s.id === 'road').rampage.patch = [x]; }, pick: { rampage: 2 } },
  '無雙 3 倍': { put: (j, x) => { j.segments.find((s) => s.id === 'road').rampage.patch = [x]; }, pick: { rampage: 3 } },
  變化: { put: (j, x) => { j.variants = [{ id: 'v', by: 'player', text: 'bar.hits', patch: [seg(x)] }]; }, pick: { variants: ['v'] } },
  挑戰卡: { put: (j, x) => { j.challenges = [{ id: 'c', text: 'bar.hits', patch: [seg(x)] }]; }, pick: { challenges: ['c'] } },
  難度: { put: (j, x) => { j.byDifficulty = { hard: { patch: [seg(x)] } }; }, pick: { difficulty: 'hard' } },
};
for (const [thing, T] of Object.entries(THINGS)) for (const [layer, L] of Object.entries(LAYERS)) test(`${layer}帶進來的${thing}：收進包、檢查不誤擋、開場用得到；沒選到那一層，開場表就不帶`, () => {
  const hard = layer === '難度';
  const x = hard && thing === '武器' ? HOPELESS : T.patch;
  const plain = bundle(base());
  for (const f of T.files) assert.ok(!(f in plain.files), `${f} 本來就有，這條測不到東西`);
  const j = base();
  L.put(j, x);
  const B = bundle(j);
  for (const f of T.files) assert.ok(f in B.files, `少了 ${f}`);
  // 難度只准動任務的門檻與 hopeless，其他的檢查照規矩擋；不可以說成找不到
  const said = blocked(j);
  if (hard && thing !== '武器') assert.ok(said.length && said.every((l) => /難度只准動/.test(l)), said.join('\n'));
  else assert.deepEqual(said, []);
  const s = setup(B, L.pick);
  assert.equal(s.skipped, undefined);
  // hopeless 給兩段之間問的，只有一段的開場表不帶，收進包就好
  if (x !== HOPELESS) assert.ok(T.used(s), '這一場沒有它');
  assert.ok(!T.used(setup(B)), '沒選到那一層也帶了');
});
test('兵器自己再帶的也跟著收：新兵器的武器、載的飛機、船體、沉沒檔；少一個檔都算漏', () => {
  const j = base();
  LAYERS.變化.put(j, { add: 'groups', item: { id: 'new', side: 'blue', unit: '_fake.flat-top', at: '@spawn_sea', hdg: 0, order: { do: 'hold' } } });
  const [plain, B] = [bundle(base()), bundle(j)];
  const more = Object.keys(B.files).filter((f) => !(f in plain.files));
  const flat = json('packs/_fake/units/flat-top/unit.json');
  const unit = (id) => `packs/_fake/units/${id.split('.')[1]}`;
  assert.ok(flat.carries.length);
  for (const c of flat.carries) assert.ok(`${unit(c.what)}/unit.json` in B.files, c.what);
  for (const f of more.filter((x) => x.endsWith('/unit.json'))) for (const l of Object.values(B.files[f].loadouts ?? {})) for (const s of Array.isArray(l) ? l : l.stores) assert.ok(`${unit(s.store)}/weapon.json` in B.files, `${f} 的 ${s.store}`);
  for (const k of ['hull', 'sink']) if (json(`${unit('_fake.flat-top')}/${k}.json`)) assert.ok(`${unit('_fake.flat-top')}/${k}.json` in B.files, k);
  assert.equal(setup(B, { variants: ['v'] }).skipped, undefined);
});
test('場景放在別的包也收得到：和資料室同一個找法，先找到的那一個', () => {
  const far = 'packs/zone/terrain/far-dot';
  const j = base();
  LAYERS.變化.put(j, { set: 'world.terrain', to: 'far-dot' });
  const read = (f) => (f.startsWith(far) ? json(f.replace(far, 'packs/_fake/terrain/odd-dot')) : over(j)[f] ?? json(f));
  const B = S.openCampaign(read, '_fake.small-island', ['common', 'zone']);
  assert.ok(`${far}/terrain.json` in B.files && `${far}/anchors.json` in B.files);
  assert.ok(setup(B, { variants: ['v'] }).tables.terrain['far-dot']);
});
test('四份假戰役檔的包，收的檔和以前一樣多：沒有新東西就不變大', () => {
  const count = (n) => Object.keys(S.openCampaign((f) => json(f) ?? json(f.replace(/^modes\//, 'packs/_fake/modes/')), `_fake.${n}`, ['common']).files).length;
  assert.deepEqual(['alpha-1944', 'full-fields', 'mixed-sea', 'small-island'].map(count), [30, 35, 33, 26]);
});
test('外圈超過 60 公里的場景：檢查說可以的範圍，開場也照套，不會悄悄退掉', () => {
  const at = 'packs/_fake/terrain/dot/terrain.json';
  const wide = (j) => ({ ...over(j), [at]: { ...json(at), outer: { ...json(at).outer, radiusM: 100000 } } });
  const go = (km) => {
    const j = base();
    LAYERS.變化.put(j, { set: 'world.radiusKm', to: km });
    const said = checkOne(open(ROOT, { over: wide(j) }), FILE).report.list.filter((x) => x.level === 'bad' && /radiusKm|公里/.test(x.path + x.say)).map((x) => x.say);
    return { said, s: setup(S.openCampaign((f) => wide(j)[f] ?? json(f), '_fake.small-island', ['common']), { variants: ['v'] }) };
  };
  const ok = go(80);
  assert.deepEqual([ok.said, ok.s.skipped, ok.s.world.radiusKm], [[], undefined, 80]);
  const over100 = go(120);
  assert.match(over100.said.join(), /只到 100 公里/);
  assert.equal(over100.s.world.radiusKm, 10); // 真的超過外圈的照樣退回
});
test('少了必填格：草稿說得出缺哪一格，收檔不當掉；補丁把段弄壞的，沒選到它照樣開得了', () => {
  const LACK = {
    chains: (j) => { delete j.chains; }, segments: (j) => { delete j.segments; },
    'chains.drive.arms': (j) => { delete j.chains.find((c) => c.id === 'drive').arms; },
    'chains.drive.steps': (j) => { delete j.chains.find((c) => c.id === 'drive').steps; },
    'segments.road.roles': (j) => { delete j.segments.find((s) => s.id === 'road').roles; },
  };
  for (const [at, cut] of Object.entries(LACK)) {
    const j = base();
    cut(j);
    const r = draft(ROOT, FILE, { over: over(j) });
    assert.ok(!r.ok && r.report.list.some((x) => x.level === 'bad' && x.path === at && /必填/.test(x.say)), `${at}\n${r.text}`);
    assert.ok(bundle(j).files);
  }
  for (const patch of [[{ set: 'segments', to: [] }], [{ remove: 'segments' }], [{ set: 'segments.road', to: null }], [{ add: 'segments', item: null }], [null]]) {
    const j = base();
    j.variants = [{ id: 'v', by: 'player', text: 'bar.hits', patch }];
    assert.equal(setup(bundle(j)).skipped, undefined);
    draft(ROOT, FILE, { over: over(j) });
  }
});
