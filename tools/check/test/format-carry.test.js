// 前段帶進後段的數量與彈藥：無雙乘過的不再乘、也不漏帶；用數量換算的先換回沒開無雙時的數量；彈剩幾成照那一架自己掛的算。
// 樣本是 two-legs/（兩段）改出來的。前段的結果用手寫：進場表的核心還沒進主線，這裡只看組出來的開場。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../../../engine/schema/index.js');
const C = require('../../../engine/core/index.js');
const { SLOTS } = require('../../../engine/core/test/fakes.js');
const ROOT = path.join(__dirname, '../../..');
const FILE = 'packs/_fake/campaigns/two-legs.json';
const HERE = { [FILE]: 'campaign', 'packs/_fake/lang/zh-TW/two-legs.json': 'zh-TW', 'packs/_fake/lang/en/two-legs.json': 'en' };
const json = (f) => (HERE[f] ? JSON.parse(fs.readFileSync(path.join(__dirname, 'two-legs', `${HERE[f]}.json`), 'utf8')) : fs.existsSync(path.join(ROOT, f)) ? JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')) : undefined);
const copy = (v) => JSON.parse(JSON.stringify(v));
const open = (change) => {
  const j = json(FILE);
  change?.(j);
  return S.openCampaign((x) => (x === FILE ? j : json(x.replace(/^modes\//, 'packs/_fake/modes/'))), '_fake.two-legs', ['common']);
};
const core = { carryIn: C.carryIn, applyCarry: C.applyCarry, howMany: C.howMany, ...C.makeRoute(S.routeParts()) };
const seg = (step, role, result = null, loadout = null) => ({ kind: 'seg', step, seg: step, role, loadout, assists: [], seed: 7, slots: SLOTS, restarts: 0, result });
const wait = { kind: 'choice', step: 'between', choice: 'next', picked: 'wait' };
const runOf = (B, rampage, path, more = {}) => ({ schema: 1, campaign: B.id, scene: B.chains[0].scene, chain: B.chains[0].id, arms: 'historic', rampage, difficulty: 'normal', challenges: [], variants: [], pickedOrder: null, path, ...more });
const FATE = {
  fine: { life: 'ok', left: null, cleared: false },
  gone: { life: 'gone', rest: 'sunk', left: null, cleared: true },
  waiting: { life: 'ok', left: 'not-entered', cleared: false },
};
let n = 0;
const unit = (group, type, fate = 'fine', more = {}) => ({ id: ++n, group, unit: type, rest: null, cause: null, by: null, credit: null, pos: [0, 0, 0], hdg: 0, speed: 0, zones: { hull: { state: fate === 'gone' ? 'destroyed' : 'ok', hp: 1 } }, flood: null, heel: 0, fires: [], ammo: {}, fuel: 1, hangar: null, sinkClass: null, also: [], same: `0:${n}`, ...FATE[fate], ...more });
const result = (units) => ({ outcome: 'done', chain: 'next', ended: 'over', step: 6000, waited: 0, tally: {}, units, stars: null, partialStars: 0, livesLeft: null, starCap: 3, worldState: {} });
const pilot = (more) => unit('pilot', '_fake.old-swan', 'fine', { ammo: { '_fake.eel': 1 }, ...more });
const captain = () => unit('captain', '_fake.dart');
/** 第一段打成 fates 這樣（pair 一艘一個），第二段的開場 */
const second = (B, rampage, fates, more) => S.buildSetup(runOf(B, rampage, [seg('first', 'captain', result([...fates.map((f) => unit('pair', '_fake.dart', f)), pilot(), captain()])), wait, seg('second', 'captain')], more), B, core);
const of = (s, id) => s.groups.find((g) => g.id === id);
const line = (s, id = 'pair') => s.scale.find((x) => x.groups.includes(id));
/** 第二段用前段的數量換算：帶 state 這種結局的有幾艘 */
const counting = (state, table) => (j) => {
  const S2 = j.segments[1];
  S2.carry.find((c) => c.as === 'stung').count = { group: 'pair', state };
  S2.groups.find((g) => g.id === 'late').count.table = table;
};
const EACH = [[0, 1], [1, 2], [2, 3]];   // 0 艘 → 1、1 艘 → 2、2 艘 → 3
const fleet = (size, gone) => [...Array(size)].map((_, i) => (i < gone ? 'gone' : 'fine'));

for (const [x, size] of [[0, 2], [2, 4], [3, 6]]) for (const [how, gone] of [['一艘都沒清', 0], ['清掉一半', size / 2], ['全滅', size]]) {
  test(`${x ? `無雙 ${x} 倍` : '沒開無雙'}、前段${how}：總數還是 ${size}，一艘不多、一艘不少`, () => {
    for (const arms of ['historic', 'breakthrough']) {
      const s = second(open(), x, fleet(size, gone), { arms });
      const { carried } = of(s, 'pair').more;
      assert.deepEqual([of(s, 'pair').count, carried.length, carried.filter((u) => u.life === 'gone').length], [2, size, gone]);
      if (x) assert.deepEqual([line(s).total, line(s).base, line(s).groups], [size, 2, ['pair']]);
      else assert.deepEqual(s.scale, []);
    }
  });
  test(`${x ? `無雙 ${x} 倍` : '沒開無雙'}、前段${how}：用數量換算的，照沒開無雙的時候算`, () => {
    const want = { cleared: 1 + (2 * gone) / size, alive: 3 - (2 * gone) / size };
    for (const state of ['cleared', 'alive']) assert.equal(of(second(open(counting(state, EACH)), x, fleet(size, gone)), 'late').count, want[state], state);
  });
}
test('還沒進場的照樣算進總數，帶過來還是沒進場的', () => {
  const s = second(open(), 2, ['gone', 'fine', 'waiting', 'waiting']);
  assert.equal(line(s).total, 4);
  assert.deepEqual(of(s, 'pair').more.carried.map((u) => [u.life, u.left]), [['gone', null], ['ok', null], ['ok', null], ['ok', null]]);
});
test('換算不到一艘的：還活著的進位、清掉的捨去，不會說成全滅', () => {
  // 3 倍、6 艘剩 1 艘：原來的三分之一艘
  const left = fleet(6, 5);
  assert.equal(of(second(open(counting('alive', EACH)), 3, left), 'late').count, 2);
  assert.equal(of(second(open(counting('cleared', EACH)), 3, left), 'late').count, 2);
});
test('後段才開始倍增的照乘；用 fresh 從新的開始的也照乘', () => {
  const late = open((j) => { j.segments[0].rampage.scale = []; });
  assert.deepEqual([line(second(late, 3, fleet(2, 1))).total, of(second(late, 3, fleet(2, 1)), 'pair').more.carried.length], [6, 2]);
  const fresh = open((j) => { const S2 = j.segments[1]; S2.carry = S2.carry.filter((c) => c.group !== 'pair'); S2.fresh = ['pair']; });
  const s = second(fresh, 3, fleet(6, 6));
  assert.deepEqual([line(s).total, of(s, 'pair').count, of(s, 'pair').more.carried], [6, 2, undefined]);
});
test('兩段寫的底數、依序是誰不一樣：照前段的，第幾個是誰才對得上', () => {
  const s = second(open((j) => { Object.assign(j.segments[0].rampage.scale[0], { base: 3, queue: [{ unit: '_fake.dart' }] }); j.segments[1].rampage.scale[0].base = 5; }), 2, fleet(6, 2));
  assert.deepEqual([line(s).total, line(s).base, line(s).queue, of(s, 'pair').count], [6, 3, [{ unit: '_fake.dart' }], 2]);
});
test('三段連著帶：第三段還是前面那幾艘，數量也照原來的換算', () => {
  const B = open((j) => {
    const third = copy(j.segments[1]);
    third.id = 'third';
    for (const c of third.carry) c.from = 'second';
    third.carry.find((c) => c.as === 'stung').count = { group: 'pair', state: 'alive' };
    third.groups.find((g) => g.id === 'late').count.table = EACH;
    third.fresh = ['late', 'tug'];
    j.segments.push(third);
    j.chains[0].steps.push({ seg: 'third', roles: ['captain', 'pilot'] });
  });
  const units = (gone) => result([...fleet(6, gone).map((f) => unit('pair', '_fake.dart', f)), pilot(), captain()]);
  const s = S.buildSetup(runOf(B, 3, [seg('first', 'captain', units(0)), wait, seg('second', 'captain', units(3)), seg('third', 'captain')]), B, core);
  assert.deepEqual([line(s).total, line(s).base, of(s, 'pair').count, of(s, 'late').count], [6, 2, 2, 2]);
});

/** 拖船的數量＝彈剩的幾成（十分之幾），看 who 那一隊 */
const stock = (who) => (j) => {
  const table = [...Array(11)].map((_, i) => [i / 10, i + 1]);
  const S2 = j.segments[1];
  S2.carry.find((c) => c.as === 'stock').count = { ammo: who };
  S2.groups.find((g) => g.id === 'tug').count.table = table;
  for (const X of j.segments) X.groups.push({ id: 'wing', side: 'blue', unit: '_fake.old-swan', count: 2, loadout: 'one-medium-two-light', at: [500, -7000], hdg: 0, alt: 600, order: { do: 'attack', target: 'pair' } });
  S2.fresh = ['wing'];
};
const left = (who, ammo, { role = 'pilot', loadout = null } = {}) => {
  const B = open(stock(who));
  const units = [unit('pair', '_fake.dart'), unit('pair', '_fake.dart'), pilot(who === 'pilot' ? { ammo } : {}), captain(), unit('wing', '_fake.old-swan'), unit('wing', '_fake.old-swan', 'fine', { ammo: who === 'wing' ? ammo : {} })];
  return (of(S.buildSetup(runOf(B, 0, [seg('first', role, result(units), loadout), wait, seg('second', 'captain')]), B, core), 'tug').count - 1) / 10;
};
test('彈剩幾成照那一架自己掛的算：僚機和玩家同一型、掛別的，一發沒射就是全滿', () => {
  assert.equal(left('wing', { '_fake.egg': 3 }), 1);
  assert.equal(left('wing', { '_fake.egg': 0 }), 0);
  assert.equal(left('wing', { '_fake.egg': 3 }, { loadout: 'one-heavy' }), 1);
  assert.equal(left('pilot', { '_fake.eel': 1 }), 1);
});
test('彈剩幾成：玩家自己選的掛載照選的算，電腦開的角色照推薦的算', () => {
  assert.equal(left('pilot', { '_fake.egg': 3 }, { loadout: 'one-medium-two-light' }), 1);
  assert.equal(left('pilot', { '_fake.egg': 0 }, { loadout: 'one-medium-two-light' }), 0);
  assert.equal(left('pilot', { '_fake.eel': 1 }, { role: 'captain' }), 1);
});
