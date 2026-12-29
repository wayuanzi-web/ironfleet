// 幾件小的：命令的對象不收接點、語言檔少一整個檔、飛機兩格換角度、開場表不帶只給畫面看的格子。寫錯的樣本在 packs/_fake/bad/。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const { open, checkOne } = require('../format/pack.js');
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
